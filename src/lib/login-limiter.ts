// Blocco temporaneo dopo troppi tentativi di accesso sbagliati.
// Vale per ogni coppia indirizzo-nome utente. Su Vercel la memoria è per istanza:
// è una protezione di base, non sostituisce password robuste.
const FINESTRA_MS = 15 * 60 * 1000;
const MAX_TENTATIVI = 5;
const BLOCCO_MS = 15 * 60 * 1000;

type Voce = { tentativi: number; inizio: number; bloccatoFinoA: number };
const memoria = new Map<string, Voce>();

export function chiaveAccesso(request: Request, nomeUtente: string) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    request.headers.get("x-real-ip") ||
    "locale";
  return ip + "|" + nomeUtente.trim().toLowerCase();
}

// Restituisce i secondi di blocco residui, oppure 0 se l'accesso è consentito.
export function secondiDiBlocco(chiave: string) {
  const voce = memoria.get(chiave);
  if (!voce) return 0;
  const residuo = voce.bloccatoFinoA - Date.now();
  return residuo > 0 ? Math.ceil(residuo / 1000) : 0;
}

export function registraErrore(chiave: string) {
  if (memoria.size > 5000) memoria.clear();
  const ora = Date.now();
  let voce = memoria.get(chiave);
  if (!voce || ora - voce.inizio > FINESTRA_MS) {
    voce = { tentativi: 0, inizio: ora, bloccatoFinoA: 0 };
  }
  voce.tentativi += 1;
  if (voce.tentativi >= MAX_TENTATIVI) {
    voce.bloccatoFinoA = ora + BLOCCO_MS;
    voce.tentativi = 0;
    voce.inizio = ora;
  }
  memoria.set(chiave, voce);
}

export function registraSuccesso(chiave: string) {
  memoria.delete(chiave);
}
