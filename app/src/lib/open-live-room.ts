import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";

const COOKIE_PREFIX = "directo_abierto_";

type GuestAccess = {
  roomId: string;
  guestId: string;
  name: string;
  exp: number;
};

function accessSecret() {
  const secret = process.env.DAILY_API_KEY;
  if (!secret) throw new Error("Missing DAILY_API_KEY");
  return secret;
}

const encode = (value: string) => Buffer.from(value).toString("base64url");
const decode = (value: string) => Buffer.from(value, "base64url").toString("utf8");

export function guestRoomCookieName(slug: string) {
  return `${COOKIE_PREFIX}${slug}`;
}

export function hashRoomPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const digest = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${digest}`;
}

export function matchesRoomPassword(password: string, stored: string) {
  const [algorithm, salt, expected] = stored.split(":");
  if (algorithm !== "scrypt" || !salt || !expected) return false;
  const actual = scryptSync(password, salt, 64).toString("hex");
  return actual.length === expected.length && timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
}

export function createGuestAccess(roomId: string, name: string, expiresAt: Date) {
  const payload: GuestAccess = {
    roomId,
    guestId: `invitado-${randomBytes(12).toString("hex")}`,
    name: name.trim().slice(0, 60),
    exp: Math.floor(expiresAt.getTime() / 1000),
  };
  const body = encode(JSON.stringify(payload));
  const signature = createHmac("sha256", accessSecret()).update(body).digest("base64url");
  return `${body}.${signature}`;
}

export function readGuestAccess(token: string | undefined): GuestAccess | null {
  if (!token) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  const expected = createHmac("sha256", accessSecret()).update(body).digest("base64url");
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try {
    const payload = JSON.parse(decode(body)) as GuestAccess;
    if (!payload.roomId || !payload.guestId || !payload.name || !Number.isFinite(payload.exp) || payload.exp * 1000 < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function roomSlug(title: string) {
  const base = title
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 42) || "sala";
  return `${base}-${randomBytes(4).toString("hex")}`;
}
