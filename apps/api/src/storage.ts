import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { BaseEnv } from './config';

export interface Head {
  size: number;
  /** lower-cased Content-Type the object was stored with */
  type: string;
}

/** Object-storage seam: S3Storage (MinIO/S3) in production, MemoryStorage in tests and local dev. */
export interface Storage {
  /** PUT url bound to Content-Type AND Content-Length: S3/MinIO reject any upload that differs. */
  presignPut(key: string, type: string, size: number, ttlSec: number): Promise<{ url: string; headers: Record<string, string> }>;
  presignGet(key: string, ttlSec: number): Promise<string>;
  /** null when the object does not exist */
  head(key: string): Promise<Head | null>;
}

export class S3Storage implements Storage {
  private pub: S3Client;
  private priv: S3Client;
  constructor(
    private bucket: string,
    cfg: { endpoint: string; internalEndpoint?: string; region: string; accessKey: string; secretKey: string },
  ) {
    const base = {
      region: cfg.region,
      forcePathStyle: true, // MinIO / files.vizo.qa/<bucket>/<key>
      credentials: { accessKeyId: cfg.accessKey, secretAccessKey: cfg.secretKey },
      // SDK >= 3.729 otherwise hoists a CRC32 of the (empty) body into presigned PUT URLs and uploads fail
      requestChecksumCalculation: 'WHEN_REQUIRED' as const,
      responseChecksumValidation: 'WHEN_REQUIRED' as const,
    };
    this.pub = new S3Client({ ...base, endpoint: cfg.endpoint });
    this.priv = new S3Client({ ...base, endpoint: cfg.internalEndpoint ?? cfg.endpoint });
  }

  async presignPut(key: string, type: string, size: number, ttlSec: number) {
    const url = await getSignedUrl(
      this.pub,
      new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: type, ContentLength: size }),
      { expiresIn: ttlSec, signableHeaders: new Set(['content-type', 'content-length']) },
    );
    return { url, headers: { 'Content-Type': type } };
  }

  presignGet(key: string, ttlSec: number) {
    return getSignedUrl(this.pub, new GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn: ttlSec });
  }

  async head(key: string): Promise<Head | null> {
    try {
      const r = await this.priv.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return { size: r.ContentLength ?? -1, type: (r.ContentType ?? '').toLowerCase() };
    } catch (e) {
      const x = e as { name?: string; $metadata?: { httpStatusCode?: number } };
      if (x.name === 'NotFound' || x.name === 'NoSuchKey' || x.$metadata?.httpStatusCode === 404) return null;
      throw e;
    }
  }
}

/** Fake bucket: `put()` simulates the client's direct upload. Presigned URLs point at a non-routable host. */
export class MemoryStorage implements Storage {
  objects = new Map<string, Head>();
  put(key: string, size: number, type: string) {
    this.objects.set(key, { size, type: type.toLowerCase() });
  }
  async presignPut(key: string, type: string, size: number, ttlSec: number) {
    return { url: `http://storage.invalid/${key}?put&type=${encodeURIComponent(type)}&size=${size}&ttl=${ttlSec}`, headers: { 'Content-Type': type } };
  }
  async presignGet(key: string, ttlSec: number) {
    return `http://storage.invalid/${key}?get&ttl=${ttlSec}`;
  }
  async head(key: string) {
    return this.objects.get(key) ?? null;
  }
}

export function createStorage(env: BaseEnv, warn: (m: string) => void): Storage {
  if (env.S3_ENDPOINT && env.S3_ACCESS_KEY && env.S3_SECRET_KEY) {
    return new S3Storage(env.S3_BUCKET, {
      endpoint: env.S3_ENDPOINT,
      internalEndpoint: env.S3_INTERNAL_ENDPOINT,
      region: env.S3_REGION,
      accessKey: env.S3_ACCESS_KEY,
      secretKey: env.S3_SECRET_KEY,
    });
  }
  if (env.NODE_ENV === 'production') throw new Error('S3_ENDPOINT, S3_ACCESS_KEY and S3_SECRET_KEY are required in production');
  warn('S3 not configured - using an in-memory fake bucket; uploads will not persist');
  return new MemoryStorage();
}
