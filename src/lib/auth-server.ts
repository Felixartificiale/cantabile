import {
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb, getStorageMode, isLocalMode } from "@/db";
import { appUsers, type AppUser, type SafeAppUser } from "@/db/schema";
import type { AppRole, SessionUser } from "./auth";
import {
  hashPassword,
  normalizeUsername,
  passwordValidationMessage,
  usernameValidationMessage,
} from "./password";

const COOKIE_NAME = "cer_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7;

type SessionPayload = {
  sub: string;
  exp: number;
};

function getSessionSecret() {
  const configured = process.env.CER_SESSION_SECRET;
  if (configured && configured.length >= 32) return configured;
  if (process.env.NODE_ENV !== "production") {
    return "sviluppo-locale-cer-riparto-tip-non-usare-in-produzione";
  }
  throw new Error(
    "CER_SESSION_SECRET non configurato o troppo corto. Usa almeno 32 caratteri.",
  );
}

function sign(payload: string) {
  return createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
}

function signaturesMatch(actual: string, expected: string) {
  const actualBuffer = Buffer.from(actual);
  const expectedBuffer = Buffer.from(expected);
  return (
    actualBuffer.length === expectedBuffer.length &&
    timingSafeEqual(actualBuffer, expectedBuffer)
  );
}

export function createSessionToken(userId: string) {
  const payload: SessionPayload = {
    sub: userId,
    exp: Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${sign(encoded)}`;
}

function readSessionToken(request: Request) {
  const cookieHeader = request.headers.get("cookie") || "";
  for (const part of cookieHeader.split(";")) {
    const [name, ...valueParts] = part.trim().split("=");
    if (name === COOKIE_NAME) return valueParts.join("=");
  }
  return "";
}

function verifySessionToken(token: string): SessionPayload | null {
  const [encoded, actualSignature] = token.split(".");
  if (!encoded || !actualSignature) return null;
  const expectedSignature = sign(encoded);
  if (!signaturesMatch(actualSignature, expectedSignature)) return null;
  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as SessionPayload;
    if (
      typeof payload.sub !== "string" ||
      typeof payload.exp !== "number" ||
      payload.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function sessionCookie(userId: string) {
  const secure =
    process.env.NODE_ENV === "production" && !isLocalMode()
      ? "; Secure"
      : "";
  return `${COOKIE_NAME}=${createSessionToken(userId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DURATION_SECONDS}${secure}`;
}

export function clearSessionCookie() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function toSafeUser(user: AppUser): SafeAppUser {
  const { passwordHash: _passwordHash, ...safeUser } = user;
  return safeUser;
}

export function toSessionUser(user: AppUser): SessionUser {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role as AppRole,
  };
}

export async function ensureInitialAdmin() {
  const username = normalizeUsername(process.env.CER_ADMIN_USERNAME || "");
  const password = process.env.CER_ADMIN_PASSWORD || "";
  if (!username && !password) return;
  if (!username || !password) {
    throw new Error(
      "Per creare l’amministratore iniziale configura sia CER_ADMIN_USERNAME sia CER_ADMIN_PASSWORD.",
    );
  }
  const usernameError = usernameValidationMessage(username);
  const passwordError = passwordValidationMessage(password);
  if (usernameError || passwordError) {
    throw new Error(
      `Amministratore iniziale non valido: ${usernameError || passwordError}`,
    );
  }
  const database = await getDb();
  const existing = await database
    .select({ id: appUsers.id })
    .from(appUsers)
    .limit(1);
  if (existing.length > 0) return;
  await database.insert(appUsers).values({
    username,
    displayName: process.env.CER_ADMIN_NAME?.trim() || "Amministratore CER",
    passwordHash: hashPassword(password),
    role: "admin",
    active: true,
  });
}

export async function needsSetup() {
  const database = await getDb();
  const users = await database
    .select({ id: appUsers.id })
    .from(appUsers)
    .limit(1);
  return users.length === 0;
}

export function isWebSetupAllowed() {
  return (
    isLocalMode() ||
    process.env.CER_ALLOW_WEB_SETUP === "true" ||
    process.env.NODE_ENV !== "production"
  );
}

export async function getSessionUser(
  request: Request,
): Promise<SessionUser | null> {
  const token = readSessionToken(request);
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;
  const database = await getDb();
  const [user] = await database
    .select()
    .from(appUsers)
    .where(eq(appUsers.id, payload.sub))
    .limit(1);
  if (!user || !user.active) return null;
  return toSessionUser(user);
}

export async function authenticate(
  request: Request,
  options: { admin?: boolean } = {},
): Promise<SessionUser | Response> {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return Response.json(
        { error: "Accesso richiesto. Effettua il login." },
        { status: 401 },
      );
    }
    if (options.admin && user.role !== "admin") {
      return Response.json(
        { error: "Questa operazione è riservata agli amministratori." },
        { status: 403 },
      );
    }
    return user;
  } catch (error) {
    console.error("Authentication error", error);
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Impossibile verificare l’accesso.",
      },
      { status: 500 },
    );
  }
}

export async function findUserByUsername(username: string) {
  const database = await getDb();
  const [user] = await database
    .select()
    .from(appUsers)
    .where(eq(appUsers.username, normalizeUsername(username)))
    .limit(1);
  return user ?? null;
}

export async function findUserById(id: string) {
  const database = await getDb();
  const [user] = await database
    .select()
    .from(appUsers)
    .where(eq(appUsers.id, id))
    .limit(1);
  return user ?? null;
}

export function storageInfo() {
  return {
    storageMode: getStorageMode(),
    localMode: isLocalMode(),
  };
}

export function newSessionNonce() {
  return randomBytes(16).toString("hex");
}