import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getCACertificates, setDefaultCACertificates } from 'node:tls';
import { startMinio } from '../support/minio.ts';

const HOST = '127.0.0.1';
/** Photos on https must come from a domain; browsers take this one for this computer. */
const PUBLIC_HOST = 'storage.localhost';

/** A key and certificate for this run only, for this computer only; nothing is kept. */
const makeCertificate = () => {
  const folder = mkdtempSync(join(tmpdir(), 'uplink-e2e-tls-'));
  const key = join(folder, 'key.pem');
  const cert = join(folder, 'cert.pem');
  try {
    execFileSync(
      'openssl',
      [
        ...['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2'],
        ...['-keyout', key, '-out', cert, '-subj', '/CN=uplink-e2e'],
        ...['-addext', `subjectAltName=IP:${HOST},DNS:${PUBLIC_HOST}`],
      ],
      { stdio: 'ignore' },
    );
    return { key: readFileSync(key, 'utf8'), cert: readFileSync(cert, 'utf8') };
  } finally {
    rmSync(folder, { recursive: true });
  }
};

/**
 * MinIO behind https on a port known beforehand. The dashboard runs as in production, where media
 * addresses must be https, and it reads them from its environment before the container has a port.
 * Requests pass through as they are, the Host header too, as the links are signed for it.
 */
export const startStorage = async (port: number) => {
  const minio = await startMinio();
  const { key, cert } = makeCertificate();
  setDefaultCACertificates([...getCACertificates(), cert]);
  const target = new URL(minio.settings.endpoint);
  const server = createServer({ key, cert }, (incoming, answer) => {
    const { method, url, headers } = incoming;
    const forwarded = request(
      { hostname: target.hostname, port: target.port, method, path: url, headers },
      (response) => {
        answer.writeHead(response.statusCode ?? 502, response.headers);
        response.pipe(answer);
      },
    );
    forwarded.on('error', () => {
      answer.destroy();
    });
    incoming.pipe(forwarded);
  });
  await new Promise<void>((resolve) => server.listen(port, HOST, resolve));
  const origin = `https://${HOST}:${String(port)}`;
  return {
    env: { ...minio.env, S3_ENDPOINT: origin },
    publicOrigin: `https://${PUBLIC_HOST}:${String(port)}/${minio.settings.publicBucket}`,
    stop: async () => {
      server.closeAllConnections();
      server.close();
      await minio.stop();
    },
  };
};
