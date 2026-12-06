import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDirectory = path.join(root, "data");
const secretFile = path.join(dataDirectory, ".session-secret");

async function ensureLocalSecret() {
  await mkdir(dataDirectory, { recursive: true });
  if (!existsSync(secretFile)) {
    await writeFile(secretFile, randomBytes(48).toString("hex"), {
      encoding: "utf8",
      mode: 0o600,
    });
  }
  return (await readFile(secretFile, "utf8")).trim();
}

function openBrowser(url) {
  const apri = (comando, argomenti) => {
    try {
      const processo = spawn(comando, argomenti, { detached: true, stdio: "ignore" });
      processo.on("error", () => console.log("Apri manualmente " + url));
      processo.unref();
    } catch {
      console.log("Apri manualmente " + url);
    }
  };
  if (process.platform === "win32") apri("cmd", ["/c", "start", "", url]);
  else if (process.platform === "darwin") apri("open", [url]);
  else apri("xdg-open", [url]);
}

const port0 = process.env.CER_LOCAL_PORT || "3187";
const giaAttivo = await fetch("http://127.0.0.1:" + port0 + "/api/health", { cache: "no-store" })
  .then((r) => r.ok).catch(() => false);
if (giaAttivo) {
  console.log("CER · Riparto TIP è già in esecuzione su http://127.0.0.1:" + port0);
  console.log("Chiudi la finestra precedente se vuoi riavviarla.");
  openBrowser("http://127.0.0.1:" + port0);
  process.exit(0);
}

const secret = await ensureLocalSecret();
const port = process.env.CER_LOCAL_PORT || "3187";
const url = `http://127.0.0.1:${port}`;
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");

if (!existsSync(nextBin)) {
  console.error("Dipendenze non trovate. Esegui prima PREPARA-CER.bat.");
  process.exit(1);
}
if (!existsSync(path.join(root, ".next"))) {
  console.error("Applicazione non compilata. Esegui prima PREPARA-CER.bat.");
  process.exit(1);
}

const child = spawn(
  process.execPath,
  [nextBin, "start", "-H", "127.0.0.1", "-p", port],
  {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: "production",
      CER_DB_DRIVER: "pglite",
      CER_PGLITE_DATA_DIR: path.join(dataDirectory, "pglite"),
      CER_LOCAL_MODE: "true",
      CER_SESSION_SECRET: secret,
      PORT: port,
      HOSTNAME: "127.0.0.1",
    },
    stdio: "inherit",
  },
);

let opened = false;
const startedAt = Date.now();
const poll = setInterval(async () => {
  if (opened || Date.now() - startedAt > 90_000) {
    if (!opened) {
      console.log(`Se il browser non si apre, visita ${url}`);
      opened = true;
    }
    clearInterval(poll);
    return;
  }
  try {
    const response = await fetch(`${url}/api/health`, { cache: "no-store" });
    if (response.ok) {
      opened = true;
      clearInterval(poll);
      console.log(`\nCER · Riparto TIP è pronta su ${url}`);
      console.log("Lascia aperta questa finestra. Per chiudere: Ctrl+C.\n");
      openBrowser(url);
    }
  } catch {
    // Il server sta ancora avviando il database locale.
  }
}, 1000);

function stop() {
  clearInterval(poll);
  if (!child.killed) child.kill();
}

process.on("SIGINT", () => {
  stop();
  process.exit(0);
});
process.on("SIGTERM", () => {
  stop();
  process.exit(0);
});
child.on("exit", (code) => {
  clearInterval(poll);
  process.exit(code ?? 0);
});