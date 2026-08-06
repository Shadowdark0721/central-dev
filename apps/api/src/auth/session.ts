import { SignJWT, jwtVerify } from "jose";
import type { ManageableGuildDTO, SessionUserDTO } from "@central-dev/shared";
import { apiConfig } from "../env.js";

const encoder = new TextEncoder();
let secretKey: Uint8Array | null = null;

function key(): Uint8Array {
  if (!secretKey) {
    secretKey = encoder.encode(apiConfig.sessionSecret);
  }
  return secretKey;
}

export async function signSession(
  payload: SessionUserDTO,
): Promise<string> {
  return new SignJWT({
    username: payload.username,
    avatar: payload.avatar,
    guilds: payload.guilds,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key());
}

export async function verifySession(
  token: string,
): Promise<SessionUserDTO | null> {
  try {
    const { payload } = await jwtVerify(token, key());
    const guilds = (payload.guilds ?? []) as unknown as ManageableGuildDTO[];
    return {
      sub: payload.sub ?? "",
      username: (payload.username as string) ?? "",
      avatar: (payload.avatar as string | null) ?? null,
      guilds,
    };
  } catch {
    return null;
  }
}
