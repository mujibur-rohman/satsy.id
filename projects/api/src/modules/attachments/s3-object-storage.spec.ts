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

    const upload = await storage.signedPutUrl('tmp-uploads/user/file', 'application/pdf', 1024, 900);
    const url = new URL(upload.url);

    expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain('x-amz-server-side-encryption');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain('content-length');
    expect(upload.headers).toEqual({
      'Content-Type': 'application/pdf',
      'x-amz-server-side-encryption': 'AES256',
    });
  });
});
