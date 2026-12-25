import { scrypt, randomBytes, timingSafeEqual, createHash } from "crypto";
import { promisify } from "util";
import { cookies } from "next/headers";
import { db } from "@/db";
import { adminSessions, appSettings } from "@/db/schema";
import { eq, lt, ne } from "drizzle-orm";

const scryptAsync = promisify(scrypt);
const COOKIE_NAME = "neva_admin";
const SESSION_DAYS = 7;
const INITIAL_PASSWORD = "Abbas.14";

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const [salt, hash] = stored.split(":");
    if (!salt || !hash) return false;
    const derived = (await scryptAsync(password, salt, 64)) as Buffer;
    const hashBuf = Buffer.from(hash, "hex");
    if (derived.length !== hashBuf.length) return false;
    return timingSafeEqual(derived, hashBuf);
  } catch {
    return false;
  }
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function getSetting(key: string): Promise<string | null> {
  const rows = await db.select().from(appSettings).where(eq(appSettings.key, key));
  return rows[0]?.value ?? null;
}

async function setSetting(key: string, value: string): Promise<void> {
  await db
    .insert(appSettings)
    .values({ key, value })
    .onConflictDoUpdate({ target: appSettings.key, set: { value } });
}

export async function getPasswordHash(): Promise<string> {
  let hash = await getSetting("admin_password_hash");
  if (!hash) {
    hash = await hashPassword(INITIAL_PASSWORD);
    await setSetting("admin_password_hash", hash);
  }
  return hash;
}

export async function setPasswordHash(newPassword: string): Promise<void> {
  const hash = await hashPassword(newPassword);
  await setSetting("admin_password_hash", hash);
}

export async function createSession(): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 3600 * 1000);
  await db.delete(adminSessions).where(lt(adminSessions.expiresAt, new Date()));
  await db.insert(adminSessions).values({ tokenHash, expiresAt });
  const jar = await cookies();
  jar.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 3600,
  });
  return token;
}

export async function destroySession(everywhere = false): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (everywhere) await db.delete(adminSessions);
  else if (token) await db.delete(adminSessions).where(eq(adminSessions.tokenHash, hashToken(token)));
  jar.delete(COOKIE_NAME);
}

/** After a password change, only the device that changed it stays signed in. */
export async function endOtherSessions(): Promise<void> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (token) await db.delete(adminSessions).where(ne(adminSessions.tokenHash, hashToken(token)));
}

export async function isAdminAuthenticated(): Promise<boolean> {
  try {
    const jar = await cookies();
    const token = jar.get(COOKIE_NAME)?.value;
    if (!token) return false;
    const tokenHash = hashToken(token);
    const rows = await db
      .select()
      .from(adminSessions)
      .where(eq(adminSessions.tokenHash, tokenHash));
    const s = rows[0];
    if (!s) return false;
    if (new Date(s.expiresAt).getTime() < Date.now()) {
      await db.delete(adminSessions).where(eq(adminSessions.tokenHash, tokenHash));
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
