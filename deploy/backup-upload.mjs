import { S3Client, PutObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { createReadStream, statSync } from 'node:fs';
const file = process.env.BACKUP_FILE;
if (!/^recovery-[0-9-]+\.tar\.gz\.enc$/.test(file ?? '')) throw new Error('Invalid backup filename');
const client = new S3Client({
  region: process.env.S3_REGION,
  endpoint: process.env.S3_ENDPOINT || undefined,
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
  },
});
const params = { Bucket: process.env.S3_BUCKET, Key: `satsy-backups/${file}` };
const size = statSync(`/backups/${file}`).size;
await client.send(new PutObjectCommand({ ...params, Body: createReadStream(`/backups/${file}`), ContentLength: size, ContentType: 'application/octet-stream' }));
const result = await client.send(new HeadObjectCommand(params));
if (result.ContentLength !== size) throw new Error('Backup upload size mismatch');
console.log(`Offsite backup verified: ${params.Key} (${size} bytes)`);
