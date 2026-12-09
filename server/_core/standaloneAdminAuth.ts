import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { parse as parseCookieHeader } from "cookie";
import type { Express, Request, Response } from "express";
import type { User } from "../../drizzle/schema";
import { ENV } from "./env";

export const STANDALONE_ADMIN_COOKIE = "finz_admin_session";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const SCRYPT_KEY_LENGTH = 64;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_LIMIT = 10;
const attempts = new Map<string, number[]>();

type PasswordHash = {
  salt: Buffer;
  key: Buffer;
  cost: number;
  blockSize: number;
  parallelization: number;
};

function configured(): boolean {
  return Boolean(
    ENV.standaloneAdminEmail &&
      ENV.standaloneAdminPasswordHash &&
      ENV.standaloneAdminSessionSecret
  );
}

function parsePasswordHash(value: string): PasswordHash | null {
  const [algorithm, cost, blockSize, parallelization, salt, key] =
    value.split("$");
  if (
    algorithm !== "scrypt" ||
    !cost ||
    !blockSize ||
    !parallelization ||
    !salt ||
    !key
  )
    return null;
  const parsed = {
    salt: Buffer.from(salt, "base64url"),
    key: Buffer.from(key, "base64url"),
    cost: Number(cost),
    blockSize: Number(blockSize),
    parallelization: Number(parallelization),
  };
  if (
    !parsed.salt.length ||
    parsed.key.length !== SCRYPT_KEY_LENGTH ||
    !Number.isInteger(parsed.cost) ||
    !Number.isInteger(parsed.blockSize) ||
    !Number.isInteger(parsed.parallelization) ||
    parsed.cost < 16_384 ||
    parsed.cost > 131_072 ||
    parsed.blockSize < 1 ||
    parsed.blockSize > 32 ||
    parsed.parallelization < 1 ||
    parsed.parallelization > 8
  )
    return null;
  return parsed;
}

function verifyPassword(password: string): boolean {
  const parsed = parsePasswordHash(ENV.standaloneAdminPasswordHash);
  if (!parsed) return false;
  const derived = scryptSync(password, parsed.salt, SCRYPT_KEY_LENGTH, {
    N: parsed.cost,
    r: parsed.blockSize,
    p: parsed.parallelization,
  });
  return timingSafeEqual(parsed.key, derived);
}

function sessionSignature(payload: string): string {
  return createHmac("sha256", ENV.standaloneAdminSessionSecret)
    .update(payload)
    .digest("base64url");
}

function createSession(email: string): string {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload = `${email}|${expiresAt}`;
  return `${payload}|${sessionSignature(payload)}`;
}

function sessionEmail(token: string | undefined): string | null {
  if (!token) return null;
  const [email, expiresAtText, signature] = token.split("|");
  if (!email || !expiresAtText || !signature) return null;
  const payload = `${email}|${expiresAtText}`;
  const expected = sessionSignature(payload);
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    actualBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(actualBuffer, expectedBuffer) ||
    Number(expiresAtText) < Date.now()
  )
    return null;
  return email;
}

function adminUser(email: string): User {
  const now = new Date();
  return {
    id: 0,
    openId: "standalone-admin",
    name: "Administrator",
    email,
    loginMethod: "standalone",
    role: "admin",
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
  };
}

function clientKey(req: Request): string {
  return (req.ip || req.socket.remoteAddress || "unknown").slice(0, 128);
}

function allowAttempt(req: Request): boolean {
  const now = Date.now();
  const key = clientKey(req);
  const recent = (attempts.get(key) ?? []).filter(
    timestamp => now - timestamp < LOGIN_WINDOW_MS
  );
  if (recent.length >= LOGIN_LIMIT) return false;
  recent.push(now);
  attempts.set(key, recent);
  return true;
}

function cookieOptions(req: Request) {
  return {
    httpOnly: true,
    maxAge: SESSION_TTL_MS,
    path: "/",
    sameSite: "lax" as const,
    secure: req.secure,
  };
}

export function authenticateStandaloneAdminRequest(req: Request): User | null {
  if (!configured()) return null;
  const token = parseCookieHeader(req.headers.cookie ?? "")[
    STANDALONE_ADMIN_COOKIE
  ];
  const email = sessionEmail(token);
  return email === ENV.standaloneAdminEmail ? adminUser(email) : null;
}

export function registerStandaloneAdminRoutes(app: Express) {
  app.post("/api/admin/login", (req: Request, res: Response) => {
    if (!configured()) {
      res
        .status(503)
        .json({ error: "Standalone admin login is not configured." });
      return;
    }
    if (!allowAttempt(req)) {
      res
        .status(429)
        .json({ error: "Too many login attempts. Try again later." });
      return;
    }
    const email =
      typeof req.body?.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const password =
      typeof req.body?.password === "string" ? req.body.password : "";
    const valid =
      email === ENV.standaloneAdminEmail && verifyPassword(password);
    if (!valid) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }
    res.cookie(
      STANDALONE_ADMIN_COOKIE,
      createSession(email),
      cookieOptions(req)
    );
    res.json({ ok: true });
  });

  app.post("/api/admin/logout", (req: Request, res: Response) => {
    res.clearCookie(STANDALONE_ADMIN_COOKIE, cookieOptions(req));
    res.json({ ok: true });
  });
}

export function createPasswordHash(password: string): string {
  const salt = randomBytes(16);
  const cost = 16_384;
  const blockSize = 8;
  const parallelization = 1;
  const key = scryptSync(password, salt, SCRYPT_KEY_LENGTH, {
    N: cost,
    r: blockSize,
    p: parallelization,
  });
  return [
    "scrypt",
    cost,
    blockSize,
    parallelization,
    salt.toString("base64url"),
    key.toString("base64url"),
  ].join("$");
}
