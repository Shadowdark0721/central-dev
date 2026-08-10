import { randomUUID } from "node:crypto";
import { apiConfig } from "../env.js";

const BUCKET = "guild-assets";

export class AssetsError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "AssetsError";
  }
}

function requireCredentials(): { url: string; key: string } {
  if (!apiConfig.supabaseUrl || !apiConfig.supabaseServiceRoleKey) {
    throw new AssetsError(
      "Storage de assets no configurado (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)",
      503,
    );
  }
  return {
    url: apiConfig.supabaseUrl.replace(/\/$/, ""),
    key: apiConfig.supabaseServiceRoleKey,
  };
}

async function ensureBucket(): Promise<string> {
  const { url, key } = requireCredentials();
  const res = await fetch(`${url}/storage/v1/bucket/${BUCKET}`, {
    headers: {
      Authorization: `Bearer ${key}`,
      apikey: key,
    },
  });
  if (res.ok) {
    return url;
  }
  if (res.status === 404) {
    const created = await fetch(`${url}/storage/v1/bucket`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        apikey: key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        id: BUCKET,
        name: BUCKET,
        public: true,
      }),
    });
    if (!created.ok) {
      throw new AssetsError(
        `No se pudo crear el bucket ${BUCKET} (${created.status})`,
        500,
      );
    }
    return url;
  }
  throw new AssetsError(
    `No se pudo consultar el bucket ${BUCKET} (${res.status})`,
    500,
  );
}

export async function uploadGuildAsset(
  guildId: string,
  mime: string,
  data: Buffer,
): Promise<{ url: string }> {
  const baseUrl = await ensureBucket();
  const { key } = requireCredentials();
  const ext = extensionForMime(mime);
  const objectPath = `guilds/${guildId}/${randomUUID()}${ext}`;
  const upload = await fetch(
    `${baseUrl}/storage/v1/object/${BUCKET}/${objectPath}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        apikey: key,
        "Content-Type": mime,
        "x-upsert": "false",
      },
      body: new Uint8Array(data),
    },
  );
  if (!upload.ok) {
    throw new AssetsError(`Subida fallida (${upload.status})`, 500);
  }
  return {
    url: `${baseUrl}/storage/v1/object/public/${BUCKET}/${objectPath}`,
  };
}

const IMAGE_MIME_EXT: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

export function extensionForMime(mime: string): string {
  return IMAGE_MIME_EXT[mime] ?? ".png";
}

export function isAllowedImageMime(mime: string): boolean {
  return mime in IMAGE_MIME_EXT;
}