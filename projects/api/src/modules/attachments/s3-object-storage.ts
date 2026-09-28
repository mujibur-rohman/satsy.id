import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CopyObjectCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListPartsCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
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

  async signedPutUrl(
    key: string,
    contentType: string,
    sizeBytes: number,
    ttlSeconds: number,
  ): Promise<{
    url: string;
    headers: Record<string, string>;
  }> {
    const url = await getSignedUrl(
      this.require(),
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
        ContentLength: sizeBytes,
        ...(this.serverSideEncryption && { ServerSideEncryption: 'AES256' }),
      }),
      { expiresIn: ttlSeconds },
    );
    return {
      url,
      headers: {
        'Content-Type': contentType,
        ...(this.serverSideEncryption && {
          'x-amz-server-side-encryption': 'AES256',
        }),
      },
    };
  }

  async createMultipart(key: string, contentType: string): Promise<string> {
    const result = await this.require().send(
      new CreateMultipartUploadCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
        ...(this.serverSideEncryption && { ServerSideEncryption: 'AES256' }),
      }),
    );
    if (!result.UploadId)
      throw new ServiceUnavailableException('Could not start upload');
    return result.UploadId;
  }

  signedPartUrl(
    key: string,
    uploadId: string,
    partNumber: number,
    ttlSeconds: number,
  ): Promise<string> {
    return getSignedUrl(
      this.require(),
      new UploadPartCommand({
        Bucket: this.bucket,
        Key: key,
        UploadId: uploadId,
        PartNumber: partNumber,
      }),
      { expiresIn: ttlSeconds },
    );
  }

  async completeMultipart(key: string, uploadId: string): Promise<void> {
    const parts: { ETag: string; PartNumber: number }[] = [];
    let marker: string | undefined;
    do {
      const result = await this.require().send(
        new ListPartsCommand({
          Bucket: this.bucket,
          Key: key,
          UploadId: uploadId,
          PartNumberMarker: marker,
        }),
      );
      for (const part of result.Parts ?? []) {
        if (part.ETag && part.PartNumber)
          parts.push({ ETag: part.ETag, PartNumber: part.PartNumber });
      }
      marker = result.IsTruncated ? result.NextPartNumberMarker : undefined;
    } while (marker !== undefined);
    if (!parts.length)
      throw new ServiceUnavailableException('No uploaded parts found');
    await this.require().send(
      new CompleteMultipartUploadCommand({
        Bucket: this.bucket,
        Key: key,
        UploadId: uploadId,
        MultipartUpload: { Parts: parts },
      }),
    );
  }

  async abortMultipart(key: string, uploadId: string): Promise<void> {
    await this.require().send(
      new AbortMultipartUploadCommand({
        Bucket: this.bucket,
        Key: key,
        UploadId: uploadId,
      }),
    );
  }

  async stat(
    key: string,
  ): Promise<{ sizeBytes: number; contentType: string | null } | null> {
    try {
      const result = await this.require().send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );
      return {
        sizeBytes: result.ContentLength ?? 0,
        contentType: result.ContentType ?? null,
      };
    } catch (error) {
      const failure = error as {
        name?: string;
        $metadata?: { httpStatusCode?: number };
      };
      if (
        failure.name === 'NotFound' ||
        failure.name === 'NoSuchKey' ||
        failure.$metadata?.httpStatusCode === 404
      )
        return null;
      throw error;
    }
  }

  async copy(sourceKey: string, destinationKey: string): Promise<void> {
    await this.require().send(
      new CopyObjectCommand({
        Bucket: this.bucket,
        CopySource: `${this.bucket}/${sourceKey}`,
        Key: destinationKey,
        ...(this.serverSideEncryption && { ServerSideEncryption: 'AES256' }),
      }),
    );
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
