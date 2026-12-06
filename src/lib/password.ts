import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";

const HASH_PREFIX = "scrypt";
const KEY_LENGTH = 64;

export function passwordValidationMessage(password: string) {
  if (password.length < 10) {
    return "La password deve contenere almeno 10 caratteri.";
  }
  if (password.length > 128) {
    return "La password non può superare 128 caratteri.";
  }
  if (!/[A-Za-zÀ-ÿ]/.test(password) || !/\d/.test(password)) {
    return "Usa almeno una lettera e un numero nella password.";
  }
  return "";
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, KEY_LENGTH).toString("hex");
  return `${HASH_PREFIX}$${salt}$${hash}`;
}

export function verifyPassword(password: string, storedHash: string) {
  try {
    const [prefix, salt, expectedHex] = storedHash.split("$");
    if (prefix !== HASH_PREFIX || !salt || !expectedHex) return false;
    const expected = Buffer.from(expectedHex, "hex");
    const actual = scryptSync(password, salt, expected.length);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function normalizeUsername(value: string) {
  return value.trim().toLowerCase();
}

export function usernameValidationMessage(username: string) {
  if (!/^[a-z0-9._@-]{3,64}$/.test(username)) {
    return "Il nome utente deve avere 3-64 caratteri e può contenere lettere, numeri, punto, trattino, underscore o @.";
  }
  return "";
}