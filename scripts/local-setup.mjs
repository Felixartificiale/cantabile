import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDirectory = path.join(root, "data");
const secretFile = path.join(dataDirectory, ".session-secret");

const major = Number(process.versions.node.split(".")[0]);
if (major < 20) {
  console.error("Serve Node.js 20 o successivo. Versione attuale:", process.version);
  process.exit(1);
}
if (!existsSync(path.join(root, "node_modules"))) {
  console.error("Dipendenze non trovate. Esegui npm install dalla cartella del progetto.");
  process.exit(1);
}

await mkdir(dataDirectory, { recursive: true });
if (!existsSync(secretFile)) {
  await writeFile(secretFile, randomBytes(48).toString("hex"), {
    encoding: "utf8",
    mode: 0o600,
  });
} else {
  const existing = (await readFile(secretFile, "utf8")).trim();
  if (existing.length < 32) {
    await writeFile(secretFile, randomBytes(48).toString("hex"), "utf8");
  }
}

console.log("Compilazione dell’applicazione per l’uso sul PC…");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
// Su Windows npm è un file .cmd: serve shell:true, altrimenti Node rifiuta l'avvio.
const result = spawnSync(npm, ["run", "build"], {
  cwd: root,
  env: {
    ...process.env,
    CER_DB_DRIVER: "pglite",
    CER_LOCAL_MODE: "true",
  },
  stdio: "inherit",
  shell: process.platform === "win32",
});

if (result.status !== 0) {
  console.error("Compilazione non riuscita. Controlla i messaggi sopra.");
  process.exit(result.status ?? 1);
}

console.log("\nPreparazione completata.");
console.log("Per avviare l’applicazione usa AVVIA-CER.bat.");
console.log("I dati saranno salvati nella cartella data del progetto.\n");