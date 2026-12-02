import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Injectable, Logger, ServiceUnavailableException, type OnApplicationShutdown } from '@nestjs/common';
import type { Readable } from 'node:stream';

@Injectable()
export class AttachmentStorage implements OnApplicationShutdown {
  private readonly bucket = process.env.S3_BUCKET?.trim();
  private readonly client?: S3Client;
  private readonly logger = new Logger(AttachmentStorage.name);

  constructor() {
    if (!this.bucket) return;
    const region = process.env.AWS_REGION?.trim();
    if (!region) throw new Error('AWS_REGION is required when S3_BUCKET is set');
    const endpoint = process.env.S3_ENDPOINT?.trim() || undefined;
    this.client = new S3Client({
      region,
      endpoint,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }

  get enabled() {
    return Boolean(this.client);
  }

  async put(key: string, mime: string, content: Buffer) {
    try {
      if (!this.client) throw new Error('S3 is not configured');
      await this.client.send(new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: mime,
        Body: content,
        ContentLength: content.length,
      }), { abortSignal: AbortSignal.timeout(30_000) });
    } catch (error) {
      throw this.unavailable('upload', error);
    }
  }

  async get(key: string) {
    try {
      const object = await this.client?.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
        abortSignal: AbortSignal.timeout(30_000),
      });
      if (!object?.Body) throw new Error('Missing object body');
      return { stream: object.Body as Readable, length: object.ContentLength };
    } catch (error) {
      throw this.unavailable('download', error);
    }
  }

  async delete(key: string) {
    try {
      if (!this.client) throw new Error('S3 is not configured');
      await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }), {
        abortSignal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      throw this.unavailable('delete', error);
    }
  }

  private unavailable(operation: string, error: unknown) {
    this.logger.error(`S3 ${operation} failed (${error instanceof Error ? error.name : 'Unknown error'})`);
    return new ServiceUnavailableException('Хранилище вложений временно недоступно.');
  }

  onApplicationShutdown() {
    this.client?.destroy();
  }
}
