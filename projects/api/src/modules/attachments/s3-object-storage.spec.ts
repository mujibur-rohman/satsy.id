import { describe, expect, it } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import { S3ObjectStorage } from './s3-object-storage.js';

describe('presigned browser upload', () => {
  it('returns every signed request header for AWS S3', async () => {
    const storage = new S3ObjectStorage({
      getOrThrow: () => ({
        bucket: 'test-bucket',
        region: 'us-east-1',
        accessKeyId: 'test',
        secretAccessKey: 'test',
      }),
    } as unknown as ConfigService);

    const upload = await storage.signedPutUrl(
      'tmp-uploads/user/file',
      'application/pdf',
      1024,
      900,
    );
    const url = new URL(upload.url);

    expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain(
      'x-amz-server-side-encryption',
    );
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain(
      'content-length',
    );
    expect(upload.headers).toEqual({
      'Content-Type': 'application/pdf',
      'x-amz-server-side-encryption': 'AES256',
    });
  });

  it('signs a specific multipart part without sending file bytes through the API', async () => {
    const storage = new S3ObjectStorage({
      getOrThrow: () => ({
        bucket: 'test-bucket',
        region: 'us-east-1',
        accessKeyId: 'test',
        secretAccessKey: 'test',
      }),
    } as unknown as ConfigService);
    const url = new URL(
      await storage.signedPartUrl(
        'attachments/user/web/file',
        'upload-1',
        2,
        900,
      ),
    );
    expect(url.searchParams.get('partNumber')).toBe('2');
    expect(url.searchParams.get('uploadId')).toBe('upload-1');
  });
});
