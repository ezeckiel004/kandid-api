import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash, createHmac, randomBytes } from "crypto";

function hmacSha256(key: Buffer | string, value: string): Buffer {
  return createHmac("sha256", key).update(value).digest();
}

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(private readonly config: ConfigService) {}

  private settings() {
    return {
      accountId: (this.config.get<string>("R2_ACCOUNT_ID") ?? "").trim(),
      accessKeyId: (this.config.get<string>("R2_ACCESS_KEY_ID") ?? "").trim(),
      secretAccessKey: (this.config.get<string>("R2_SECRET_ACCESS_KEY") ?? "").trim(),
      bucket: (this.config.get<string>("R2_BUCKET") ?? "").trim(),
      publicUrl: (this.config.get<string>("R2_PUBLIC_URL") ?? "").trim().replace(/\/+$/, ""),
      endpointOverride: (this.config.get<string>("R2_ENDPOINT") ?? "").trim().replace(/\/+$/, ""),
    };
  }

  isConfigured(): boolean {
    const s = this.settings();
    return Boolean(s.accountId && s.accessKeyId && s.secretAccessKey && s.bucket);
  }

  /**
   * Envoie une image sur Cloudflare R2 (PUT S3 signé AWS v4).
   * Renvoie l'URL publique si le stockage et l'URL publique sont configurés, sinon null.
   */
  async uploadImage(
    buffer: Buffer,
    mimeType: string,
    userId: string,
  ): Promise<{ url: string; key: string } | null> {
    const s = this.settings();
    if (!s.accountId || !s.accessKeyId || !s.secretAccessKey || !s.bucket) {
      this.logger.warn("R2 n'est pas configuré : image non stockée.");
      return null;
    }

    const ext = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
    const key = `chat-images/${userId}/${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;
    const endpoint = s.endpointOverride || `https://${s.accountId}.r2.cloudflarestorage.com`;
    const host = new URL(endpoint).host;
    const encodedKey = key.split("/").map(encodeURIComponent).join("/");
    const canonicalUri = `/${encodeURIComponent(s.bucket)}/${encodedKey}`;
    const requestUrl = `${endpoint}${canonicalUri}`;

    const payloadHash = createHash("sha256").update(buffer).digest("hex");
    const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const region = "auto";
    const service = "s3";

    const canonicalHeaders = [
      `content-type:${mimeType}`,
      `host:${host}`,
      `x-amz-content-sha256:${payloadHash}`,
      `x-amz-date:${amzDate}`,
      "",
    ].join("\n");
    const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";
    const canonicalRequest = [
      "PUT",
      canonicalUri,
      "",
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join("\n");

    const scope = `${dateStamp}/${region}/${service}/aws4_request`;
    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      scope,
      createHash("sha256").update(canonicalRequest).digest("hex"),
    ].join("\n");

    const signingKey = hmacSha256(
      hmacSha256(hmacSha256(hmacSha256(`AWS4${s.secretAccessKey}`, dateStamp), region), service),
      "aws4_request",
    );
    const signature = createHmac("sha256", signingKey).update(stringToSign).digest("hex");
    const authorization = `AWS4-HMAC-SHA256 Credential=${s.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    try {
      const response = await fetch(requestUrl, {
        method: "PUT",
        headers: {
          "Content-Type": mimeType,
          "x-amz-content-sha256": payloadHash,
          "x-amz-date": amzDate,
          Authorization: authorization,
        },
        body: new Uint8Array(buffer),
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) {
        const body = await response.text().catch(() => "");
        this.logger.error(`R2 a refusé l'image (${response.status}) : ${body.slice(0, 200)}`);
        return null;
      }
    } catch (error) {
      this.logger.error(
        `R2 injoignable : ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }

    if (!s.publicUrl) {
      this.logger.warn(
        "R2_PUBLIC_URL est manquant : l'image est stockée mais aucune URL publique n'est disponible.",
      );
      return null;
    }

    return { url: `${s.publicUrl}/${encodedKey}`, key };
  }
}
