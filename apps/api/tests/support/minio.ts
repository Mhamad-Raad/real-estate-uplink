import { CreateBucketCommand, PutBucketPolicyCommand, type S3Client } from '@aws-sdk/client-s3';
import { GenericContainer, Wait } from 'testcontainers';
import {
  createS3Client,
  type S3Settings,
} from '../../src/modules/media/infrastructure/s3-media-storage.ts';

/** The image of `infra/docker/compose.local.yml`; a test keeps the two in step. */
export const MINIO_IMAGE =
  'cgr.dev/chainguard/minio:latest@sha256:bfa661bc333439608b9b8c84e97db9c9129345c03f200de971f75ab80f97f01b';

const USER = 'uplink';
const PASSWORD = 'uplink-local';

const publicRead = (bucket: string) =>
  JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { AWS: ['*'] },
        Action: ['s3:GetObject'],
        Resource: [`arn:aws:s3:::${bucket}/*`],
      },
    ],
  });

const createBuckets = async (client: S3Client, settings: S3Settings) => {
  for (const bucket of [settings.publicBucket, settings.privateBucket]) {
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
  }
  await client.send(
    new PutBucketPolicyCommand({
      Bucket: settings.publicBucket,
      Policy: publicRead(settings.publicBucket),
    }),
  );
};

/**
 * A throwaway MinIO in Docker with the two media buckets, set up as `pnpm db:up` sets them up:
 * the public one readable by exact key, the private one not at all.
 */
export const startMinio = async () => {
  const container = await new GenericContainer(MINIO_IMAGE)
    .withCommand(['server', '/data'])
    .withEnvironment({ MINIO_ROOT_USER: USER, MINIO_ROOT_PASSWORD: PASSWORD })
    .withExposedPorts(9000)
    .withWaitStrategy(Wait.forHttp('/minio/health/live', 9000))
    .start();
  const endpoint = `http://${container.getHost()}:${String(container.getMappedPort(9000))}`;
  const settings: S3Settings = {
    endpoint,
    region: 'us-east-1',
    accessKeyId: USER,
    secretAccessKey: PASSWORD,
    publicBucket: 'uplink-media-public',
    privateBucket: 'uplink-media-private',
  };
  const client = createS3Client(settings);
  await createBuckets(client, settings);
  return {
    settings,
    /** The same settings as the API reads them from its environment. */
    env: {
      S3_ENDPOINT: settings.endpoint,
      S3_REGION: settings.region,
      S3_ACCESS_KEY_ID: settings.accessKeyId,
      S3_SECRET_ACCESS_KEY: settings.secretAccessKey,
      MEDIA_PUBLIC_BUCKET: settings.publicBucket,
      MEDIA_PRIVATE_BUCKET: settings.privateBucket,
    },
    client,
    publicOrigin: `${endpoint}/${settings.publicBucket}`,
    stop: async () => {
      client.destroy();
      await container.stop();
    },
  };
};

export type Minio = Awaited<ReturnType<typeof startMinio>>;
