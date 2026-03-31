import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl as getAwsSignedUrl } from "@aws-sdk/s3-request-presigner";

import { getConfig } from "./config";
import { AppError } from "./errors";

export interface UploadObjectInput {
  folder: "uploads" | "previews";
  buffer: Buffer;
  contentType: string;
  extension: string;
}

export interface StoredObject {
  key: string;
  url: string;
  signedUrl: string;
  size: number;
  contentType: string;
}

export interface ObjectStorageService {
  uploadObject(input: UploadObjectInput): Promise<StoredObject>;
  getSignedUrl(key: string, expiresInSeconds?: number): Promise<string>;
  deleteObject(key: string): Promise<void>;
  extractStorageKeyFromUrl(url?: string | null): string | null;
  isManagedUrl(url?: string | null): boolean;
}

class LocalObjectStorageService implements ObjectStorageService {
  private readonly config = getConfig();

  private normalizeStorageKey(key: string) {
    return key.replace(/\\/g, "/").replace(/^\/+/, "");
  }

  private resolveStoragePath(key: string) {
    const normalizedKey = this.normalizeStorageKey(key);
    const storageRoot = path.resolve(this.config.storageLocalDir);
    const resolvedPath = path.resolve(storageRoot, normalizedKey);
    const expectedPrefix = `${storageRoot}${path.sep}`;

    if (resolvedPath !== storageRoot && !resolvedPath.startsWith(expectedPrefix)) {
      throw new AppError(400, "invalid_storage_key", "Storage key is invalid.");
    }

    return {
      key: normalizedKey,
      filePath: resolvedPath,
    };
  }

  private parseLocalStorageUrl(url: string) {
    const parsed = new URL(url);
    const prefix = `${this.config.storagePublicPrefix}/`;

    if (parsed.origin !== new URL(this.config.publicBaseUrl).origin || !parsed.pathname.startsWith(prefix)) {
      return null;
    }

    const key = decodeURIComponent(parsed.pathname.slice(prefix.length));
    return key ? this.normalizeStorageKey(key) : null;
  }

  private toUrl(key: string) {
    return `${this.config.publicBaseUrl}${this.config.storagePublicPrefix}/${key.replace(/\\/g, "/")}`;
  }

  async uploadObject(input: UploadObjectInput): Promise<StoredObject> {
    const datePrefix = new Date().toISOString().slice(0, 10);
    const key = path.posix.join(input.folder, datePrefix, `${randomUUID()}.${input.extension}`);
    const { filePath } = this.resolveStoragePath(key);

    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, input.buffer);

    const url = this.toUrl(key);

    return {
      key,
      url,
      signedUrl: url,
      size: input.buffer.byteLength,
      contentType: input.contentType,
    };
  }

  async getSignedUrl(key: string) {
    return this.toUrl(key);
  }

  async deleteObject(key: string) {
    if (!key) {
      return;
    }

    const { filePath } = this.resolveStoragePath(key);
    await fs.rm(filePath, { force: true });
  }

  extractStorageKeyFromUrl(url?: string | null) {
    if (!url) {
      return null;
    }

    try {
      return this.parseLocalStorageUrl(url);
    } catch {
      return null;
    }
  }

  isManagedUrl(url?: string | null) {
    return Boolean(this.extractStorageKeyFromUrl(url));
  }
}

class S3ObjectStorageService implements ObjectStorageService {
  private readonly config = getConfig();
  private readonly client: S3Client;

  constructor() {
    if (!this.config.s3Bucket || !this.config.s3AccessKeyId || !this.config.s3SecretAccessKey) {
      throw new Error("S3 storage requires S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY.");
    }

    this.client = new S3Client({
      region: this.config.s3Region,
      endpoint: this.config.s3Endpoint,
      forcePathStyle: Boolean(this.config.s3Endpoint),
      credentials: {
        accessKeyId: this.config.s3AccessKeyId,
        secretAccessKey: this.config.s3SecretAccessKey,
      },
    });
  }

  private getBucketHosts() {
    if (!this.config.s3Bucket) {
      return [];
    }

    return [
      `${this.config.s3Bucket}.s3.${this.config.s3Region}.amazonaws.com`,
      `${this.config.s3Bucket}.s3.amazonaws.com`,
      `s3.${this.config.s3Region}.amazonaws.com`,
      "s3.amazonaws.com",
    ];
  }

  private extractKeyFromUrl(url: string) {
    if (!this.config.s3Bucket) {
      return null;
    }

    const parsed = new URL(url);
    const segments = parsed.pathname.split("/").filter(Boolean).map(decodeURIComponent);

    if (this.config.s3Endpoint) {
      const endpoint = new URL(this.config.s3Endpoint);
      if (parsed.origin !== endpoint.origin || segments[0] !== this.config.s3Bucket || segments.length < 2) {
        return null;
      }

      return segments.slice(1).join("/");
    }

    if (!this.getBucketHosts().includes(parsed.host)) {
      return null;
    }

    if (parsed.host.startsWith(`${this.config.s3Bucket}.`)) {
      return segments.length > 0 ? segments.join("/") : null;
    }

    if (segments[0] !== this.config.s3Bucket || segments.length < 2) {
      return null;
    }

    return segments.slice(1).join("/");
  }

  async uploadObject(input: UploadObjectInput): Promise<StoredObject> {
    const key = `${input.folder}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${input.extension}`;

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.config.s3Bucket,
        Key: key,
        Body: input.buffer,
        ContentType: input.contentType,
      }),
    );

    const signedUrl = await this.getSignedUrl(key);

    return {
      key,
      url: signedUrl,
      signedUrl,
      size: input.buffer.byteLength,
      contentType: input.contentType,
    };
  }

  async getSignedUrl(key: string, expiresInSeconds = 3600) {
    return getAwsSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.config.s3Bucket,
        Key: key,
      }),
      { expiresIn: expiresInSeconds },
    );
  }

  async deleteObject(key: string) {
    if (!key) {
      return;
    }

    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.config.s3Bucket,
        Key: key,
      }),
    );
  }

  extractStorageKeyFromUrl(url?: string | null) {
    if (!url) {
      return null;
    }

    try {
      return this.extractKeyFromUrl(url);
    } catch {
      return null;
    }
  }

  isManagedUrl(url?: string | null) {
    return Boolean(this.extractStorageKeyFromUrl(url));
  }
}

let storageService: ObjectStorageService | null = null;

export function getObjectStorageService() {
  if (!storageService) {
    storageService = getConfig().storageProvider === "s3" ? new S3ObjectStorageService() : new LocalObjectStorageService();
  }

  return storageService;
}
