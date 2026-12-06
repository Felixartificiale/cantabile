import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from "node:crypto";

export const PACKAGE_FORMAT = "cer-riparto-tip-dati-cifrati";
const PACKAGE_VERSION = 1;

export function encryptPackage(payload: unknown, password: string) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = scryptSync(password, salt, 32);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(Buffer.from(JSON.stringify(payload), "utf8")),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return JSON.stringify(
    {
      format: PACKAGE_FORMAT,
      version: PACKAGE_VERSION,
      note: "File cifrato di CER · Riparto TIP. Si apre solo con il programma e con la password condivisa.",
      cipher: "aes-256-gcm",
      kdf: "scrypt",
      salt: salt.toString("base64"),
      iv: iv.toString("base64"),
      tag: tag.toString("base64"),
      data: encrypted.toString("base64"),
    },
    null,
    2,
  );
}

export function decryptPackage(fileText: string, password: string): unknown {
  let envelope: Record<string, unknown>;
  try {
    envelope = JSON.parse(fileText) as Record<string, unknown>;
  } catch {
    throw new Error("Il file selezionato non è un pacchetto CER valido.");
  }
  if (
    envelope.format !== PACKAGE_FORMAT ||
    envelope.version !== PACKAGE_VERSION
  ) {
    throw new Error(
      "Il file non è un pacchetto cifrato compatibile con questa versione del programma.",
    );
  }

  const salt = Buffer.from(String(envelope.salt ?? ""), "base64");
  const iv = Buffer.from(String(envelope.iv ?? ""), "base64");
  const tag = Buffer.from(String(envelope.tag ?? ""), "base64");
  const data = Buffer.from(String(envelope.data ?? ""), "base64");
  if (salt.length !== 16 || iv.length !== 12 || tag.length !== 16 || data.length === 0) {
    throw new Error("Il pacchetto è incompleto o danneggiato.");
  }

  const key = scryptSync(password, salt, 32);
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(data), decipher.final()]);
    return JSON.parse(plain.toString("utf8")) as unknown;
  } catch {
    throw new Error("Password errata oppure file modificato.");
  }
}
