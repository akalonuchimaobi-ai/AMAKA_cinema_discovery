import { getRequestHeader, useSession } from "@tanstack/react-start/server";

type AdminSession = { admin?: boolean; at?: number };

function sessionConfig() {
  const password = process.env["SESSION_SECRET"];
  if (!password || password.length < 32) throw new Error("SESSION_SECRET is not configured.");
  return {
    password,
    name: "amaka-admin",
    maxAge: 60 * 60 * 12,
    cookie: { httpOnly: true, secure: true, sameSite: "none" as const, partitioned: true, path: "/" },
  };
}

export const getAdminSession = () => useSession<AdminSession>(sessionConfig());

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

async function hmac(data: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(process.env["SESSION_SECRET"] ?? ""), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

/** Signed bearer token — works even when the browser blocks cookies (e.g. inside the editor preview frame). */
export async function issueAdminToken() {
  const exp = String(Date.now() + TOKEN_TTL_MS);
  return `${exp}.${await hmac(`amaka-admin:${exp}`)}`;
}

async function tokenValid(token: string | undefined) {
  if (!token) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEqual(sig, await hmac(`amaka-admin:${exp}`));
}

export async function isAdmin(): Promise<boolean> {
  if (await tokenValid(getRequestHeader("x-amaka-admin") ?? undefined)) return true;
  try {
    const s = await getAdminSession();
    return s.data.admin === true;
  } catch {
    return false;
  }
}

export async function requireAdmin() {
  if (!(await isAdmin())) throw new Error("Admin authorization required.");
}

const enc = new TextEncoder();
const toHex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

export async function hashPasscode(passcode: string, saltHex?: string) {
  const salt = saltHex ?? toHex(crypto.getRandomValues(new Uint8Array(16)).buffer as ArrayBuffer);
  const key = await crypto.subtle.importKey("raw", enc.encode(passcode), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100_000 }, key, 256);
  return { hash: toHex(bits), salt };
}

export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
