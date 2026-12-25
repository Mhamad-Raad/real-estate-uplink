import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  ListPartsCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
  UploadPartCommand,
  type Part,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createHash } from 'node:crypto';
import type { MediaFiles, UploadedPart, UploadStorage } from '../application/ports.ts';
import { MediaRejection } from '../domain/media-errors.ts';

export type S3Settings = {
  readonly endpoint: string;
  readonly region: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  readonly publicBucket: string;
  readonly privateBucket: string;
};

/** Public files never change under their content-hashed key, so every cache may keep them. */
const IMMUTABLE = 'public, max-age=31536000, immutable';
const DELETE_BATCH = 1000;

// Some calls run while a use case holds its house lock, so none may hang: a part list or a join
// of 10,000 parts answers well within this on R2.
const CONNECT_TIMEOUT_MS = 5000;
const REQUEST_TIMEOUT_MS = 60_000;

/**
 * One client for R2 or MinIO. Path-style addressing works on both. Checksums only where the API
 * requires them: a browser sending a part through a signed link cannot add the SDK's own
 * checksum header.
 */
export const createS3Client = (settings: S3Settings) =>
  new S3Client({
    endpoint: settings.endpoint,
    region: settings.region,
    forcePathStyle: true,
    credentials: { accessKeyId: settings.accessKeyId, secretAccessKey: settings.secretAccessKey },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    requestHandler: {
      connectionTimeout: CONNECT_TIMEOUT_MS,
      requestTimeout: REQUEST_TIMEOUT_MS,
      throwOnRequestTimeout: true,
    },
  });

const isMissing = (error: unknown) =>
  error instanceof S3ServiceException &&
  ['NoSuchKey', 'NoSuchUpload', 'NotFound'].includes(error.name);

const allParts = async (client: S3Client, bucket: string, key: string, uploadId: string) => {
  const parts: Part[] = [];
  let marker: string | undefined;
  do {
    const page = await client.send(
      new ListPartsCommand({
        Bucket: bucket,
        Key: key,
        UploadId: uploadId,
        ...(marker === undefined ? {} : { PartNumberMarker: marker }),
      }),
    );
    parts.push(...(page.Parts ?? []));
    marker = page.IsTruncated === true ? page.NextPartNumberMarker : undefined;
  } while (marker !== undefined);
  return parts;
};

type UploadRef = { readonly Bucket: string; readonly Key: string; readonly UploadId: string };

/** The size goes into the signature, so the storage refuses a part of any other size. */
const signParts = (
  client: S3Client,
  upload: UploadRef,
  sizes: readonly number[],
  expiresIn: number,
) =>
  Promise.all(
    sizes.map(async (size, index) => ({
      number: index + 1,
      url: await getSignedUrl(
        client,
        new UploadPartCommand({ ...upload, PartNumber: index + 1, ContentLength: size }),
        { expiresIn },
      ),
    })),
  );

/** Joins the parts with the storage's own tags: the browser never names a part it did not send. */
const complete = async (client: S3Client, bucket: string, key: string, uploadId: string) => {
  const parts = await allParts(client, bucket, key, uploadId);
  await client.send(
    new CompleteMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      UploadId: uploadId,
      MultipartUpload: {
        Parts: parts
          .map(({ PartNumber, ETag }) => ({ PartNumber, ETag }))
          .sort((a, b) => (a.PartNumber ?? 0) - (b.PartNumber ?? 0)),
      },
    }),
  );
};

const joinedSize = async (client: S3Client, bucket: string, key: string) => {
  try {
    const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return head.ContentLength ?? null;
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
};

/** Multipart uploads into the private bucket, signed for the browser. */
export const createS3UploadStorage = (client: S3Client, settings: S3Settings): UploadStorage => {
  const bucket = settings.privateBucket;
  return {
    start: async (key, contentType) => {
      const { UploadId } = await client.send(
        new CreateMultipartUploadCommand({ Bucket: bucket, Key: key, ContentType: contentType }),
      );
      if (UploadId === undefined) throw new Error('The storage gave no upload id');
      return UploadId;
    },
    signParts: (key, uploadId, sizes, expiresInSeconds) =>
      signParts(client, { Bucket: bucket, Key: key, UploadId: uploadId }, sizes, expiresInSeconds),
    listParts: async (key, uploadId): Promise<UploadedPart[]> => {
      try {
        const parts = await allParts(client, bucket, key, uploadId);
        return parts.map((part) => ({ number: part.PartNumber ?? 0, size: part.Size ?? 0 }));
      } catch (error) {
        // An upload that is gone has no parts; the completion then refuses it.
        if (isMissing(error)) return [];
        throw error;
      }
    },
    joinedSize: (key) => joinedSize(client, bucket, key),
    complete: (key, uploadId) => complete(client, bucket, key, uploadId),
    abort: async (key, uploadId) => {
      try {
        await client.send(
          new AbortMultipartUploadCommand({ Bucket: bucket, Key: key, UploadId: uploadId }),
        );
      } catch (error) {
        if (!isMissing(error)) throw error;
      }
    },
  };
};

const removeKeys = async (client: S3Client, bucket: string, keys: readonly string[]) => {
  for (let start = 0; start < keys.length; start += DELETE_BATCH) {
    const batch = keys.slice(start, start + DELETE_BATCH);
    const { Errors } = await client.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
      }),
    );
    if (Errors !== undefined && Errors.length > 0) {
      throw new Error(`The storage kept ${String(Errors.length)} files it was asked to remove`);
    }
  }
};

const readRaw = async (client: S3Client, bucket: string, key: string, maxBytes: number) => {
  try {
    const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    if ((head.ContentLength ?? 0) > maxBytes) throw new MediaRejection('upload_incomplete');
    const { Body } = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (Body === undefined) throw new Error('The storage sent no body');
    const bytes = await Body.transformToByteArray();
    if (bytes.byteLength > maxBytes) throw new MediaRejection('upload_incomplete');
    return { bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
  } catch (error) {
    // The upload is gone (removed by hand, or a lost completion): nothing to process.
    if (isMissing(error)) throw new MediaRejection('upload_incomplete');
    throw error;
  }
};

const removePrefix = async (client: S3Client, bucket: string, prefix: string) => {
  let token: string | undefined;
  do {
    const page = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix,
        ...(token === undefined ? {} : { ContinuationToken: token }),
      }),
    );
    const keys = (page.Contents ?? []).flatMap(({ Key }) => (Key === undefined ? [] : [Key]));
    await removeKeys(client, bucket, keys);
    token = page.IsTruncated === true ? page.NextContinuationToken : undefined;
  } while (token !== undefined);
};

/** The stored files: uploads and documents in the private bucket, photos and rooms in public. */
export const createS3MediaFiles = (client: S3Client, settings: S3Settings): MediaFiles => ({
  readRaw: (key, maxBytes) => readRaw(client, settings.privateBucket, key, maxBytes),
  writePublic: async (key, body, contentType) => {
    await client.send(
      new PutObjectCommand({
        Bucket: settings.publicBucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: IMMUTABLE,
      }),
    );
  },
  writePrivate: async (key, body, contentType) => {
    await client.send(
      new PutObjectCommand({
        Bucket: settings.privateBucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: 'private, no-store',
      }),
    );
  },
  removePrivate: (keys) => removeKeys(client, settings.privateBucket, keys),
  removePrivatePrefix: (prefix) => removePrefix(client, settings.privateBucket, prefix),
  removePublicPrefix: (prefix) => removePrefix(client, settings.publicBucket, prefix),
  signPrivateDownload: (key, fileName, expiresInSeconds) =>
    getSignedUrl(
      client,
      new GetObjectCommand({
        Bucket: settings.privateBucket,
        Key: key,
        ResponseContentDisposition: `attachment; filename="${fileName}"`,
        ResponseCacheControl: 'private, no-store',
      }),
      { expiresIn: expiresInSeconds },
    ),
});
