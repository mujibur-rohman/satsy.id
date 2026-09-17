import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { StorageConfig } from '../../config/configuration.js';
import { ObjectStorage } from './object-storage.js';

/**
 * AWS S3, or anything that speaks it — `S3_ENDPOINT` points the same client at
 * Cloudflare R2 or a laptop's MinIO, so production does not need a second code
 * path.
 *
 * 06-privasi-keamanan-pdp.md promises files are encrypted at rest. On AWS that
 * is set on every object rather than left to a bucket policy, because a promise
 * that depends on a setting nobody can see from here is not one. R2 encrypts
 * every object itself and answers `NotImplemented` to the SSE header, so the
 * header is only sent when there is no custom endpoint.
 */
@Injectable()
export class S3ObjectStorage extends ObjectStorage {
  private readonly logger = new Logger(S3ObjectStorage.name);
  private readonly client: S3Client | null;
  private readonly bucket: string | undefined;
  private readonly serverSideEncryption: boolean;

  constructor(config: ConfigService) {
    super();

    const storage = config.getOrThrow<StorageConfig>('storage');
    this.bucket = storage.bucket;
    this.serverSideEncryption = !storage.endpoint;
    this.client = storage.bucket
      ? new S3Client({
          region: storage.region,
          ...(storage.endpoint && { endpoint: storage.endpoint }),
          ...(storage.forcePathStyle && { forcePathStyle: true }),
          // Absent on EC2/ECS, where the instance role supplies them.
          ...(storage.accessKeyId &&
            storage.secretAccessKey && {
              credentials: {
                accessKeyId: storage.accessKeyId,
                secretAccessKey: storage.secretAccessKey,
              },
            }),
        })
      : null;

    if (!this.client) {
      this.logger.warn('S3_BUCKET is not set — media cannot be stored');
    }
  }

  get isConfigured(): boolean {
    return this.client !== null;
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    const client = this.require();

    await client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        ...(this.serverSideEncryption && { ServerSideEncryption: 'AES256' }),
      }),
    );
  }

  async get(key: string): Promise<Buffer> {
    const client = this.require();
    const response = await client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );

    return Buffer.from(await response.Body!.transformToByteArray());
  }

  signedUrl(
    key: string,
    ttlSeconds: number,
    downloadName?: string,
  ): Promise<string> {
    return getSignedUrl(
      this.require(),
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ...(downloadName && {
          ResponseContentDisposition: `attachment; filename*=UTF-8''${rfc5987(downloadName)}`,
        }),
      }),
      { expiresIn: ttlSeconds },
    );
  }

  async remove(key: string): Promise<void> {
    const client = this.require();

    await client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }

  private require(): S3Client {
    if (!this.client) {
      throw new ServiceUnavailableException('Object storage is not configured');
    }

    return this.client;
  }
}

function rfc5987(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}
