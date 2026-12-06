"use client";

import {
  ArrowRight,
  Cloud,
  Eye,
  EyeOff,
  HardDrive,
  LoaderCircle,
  LockKeyhole,
  ShieldCheck,
  SunMedium,
  UserRound,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { AuthStatus, SessionUser } from "@/lib/auth";

type AuthGateProps = {
  children: (user: SessionUser) => React.ReactNode;
};

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";

export function AuthGate({ children }: AuthGateProps) {
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await fetch("/api/auth/status", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Impossibile verificare l’accesso.");
      }
      setStatus(data);
      if (data.authenticated) {
        setUsername("");
        setPassword("");
        setPasswordConfirmation("");
      }
    } catch (caught) {
      setLoadError(
        caught instanceof Error
          ? caught.message
          : "Impossibile verificare l’accesso.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    const onExpired = () => {
      setStatus((current) =>
        current
          ? { ...current, authenticated: false, user: null }
          : current,
      );
    };
    window.addEventListener("cer-auth-expired", onExpired);
    return () => window.removeEventListener("cer-auth-expired", onExpired);
  }, []);

  const setupMode = Boolean(status?.needsSetup && status.setupAllowed);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    if (setupMode && password !== passwordConfirmation) {
      setFormError("Le due password non coincidono.");
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch(
        setupMode ? "/api/auth/setup" : "/api/auth/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            setupMode
              ? { username, displayName, password }
              : { username, password },
          ),
        },
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Operazione non riuscita.");
      }
      await loadStatus();
    } catch (caught) {
      setFormError(
        caught instanceof Error ? caught.message : "Operazione non riuscita.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setStatus((current) =>
      current ? { ...current, authenticated: false, user: null } : current,
    );
    setPassword("");
  }

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f5f7f4]">
        <div className="text-center">
          <LoaderCircle
            className="mx-auto animate-spin text-emerald-700"
            size={30}
          />
          <p className="mt-4 text-sm text-slate-500">
            Apertura dell’area riservata…
          </p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f5f7f4] px-5">
        <div className="w-full max-w-lg rounded-3xl border border-red-100 bg-white p-8 text-center shadow-sm">
          <LockKeyhole className="mx-auto text-red-500" size={30} />
          <h1 className="mt-4 text-lg font-semibold text-slate-950">
            Area riservata non disponibile
          </h1>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-500">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => void loadStatus()}
            className="mt-5 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900"
          >
            Riprova
          </button>
        </div>
      </div>
    );
  }

  if (status?.authenticated && status.user) {
    return <>{children(status.user)}</>;
  }

  if (status?.needsSetup && !status.setupAllowed) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f5f7f4] px-5 py-10">
        <div className="w-full max-w-xl rounded-3xl border border-amber-100 bg-white p-8 shadow-sm">
          <ShieldCheck className="text-amber-600" size={30} />
          <h1 className="mt-4 text-2xl font-semibold text-slate-950">
            Configura il primo amministratore
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-500">
            Per sicurezza, su un’installazione online la configurazione web è
            disattivata. Imposta su Vercel le variabili d’ambiente{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
              CER_ADMIN_USERNAME
            </code>{" "}
            e{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
              CER_ADMIN_PASSWORD
            </code>
            , quindi ridistribuisci. In alternativa imposta{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
              CER_ALLOW_WEB_SETUP=true
            </code>
            .
          </p>
          <button
            type="button"
            onClick={() => void loadStatus()}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900"
          >
            Ho aggiornato la configurazione <ArrowRight size={16} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <main className="grid min-h-screen bg-[#f5f7f4] lg:grid-cols-[minmax(0,1.05fr)_minmax(440px,0.95fr)]">
      <section className="relative hidden overflow-hidden bg-[#153f35] px-12 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-16">
        <div className="pointer-events-none absolute -right-28 -top-36 h-[520px] w-[520px] rounded-full border-[70px] border-white/[0.035]" />
        <div className="pointer-events-none absolute -bottom-48 left-24 h-96 w-96 rounded-full bg-lime-300/[0.06] blur-3xl" />
        <div className="relative flex items-center gap-3">
          <span className="relative grid h-11 w-11 place-items-center rounded-2xl bg-white/10 text-lime-200">
            <SunMedium size={24} strokeWidth={1.7} />
            <span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full bg-lime-300 text-emerald-950 ring-2 ring-[#153f35]">
              <Zap size={9} fill="currentColor" />
            </span>
          </span>
          <span>
            <span className="block font-semibold">CER · Riparto TIP</span>
            <span className="mt-0.5 block text-[10px] font-medium uppercase tracking-[0.16em] text-emerald-50/45">
              Gestione comunitaria
            </span>
          </span>
        </div>

        <div className="relative max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lime-200">
            Area riservata dell’associazione
          </p>
          <h1 className="mt-5 text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">
            I dati della CER,
            <br /> al sicuro e sotto controllo.
          </h1>
          <p className="mt-5 max-w-lg text-[15px] leading-7 text-emerald-50/65">
            Accedi per gestire soci, riparti e backup. Ogni persona può avere un
            proprio account e gli amministratori possono disattivare gli accessi
            quando cambiano i componenti dell’associazione.
          </p>
          <div className="mt-9 grid max-w-lg grid-cols-2 gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
              <HardDrive className="text-lime-200" size={20} />
              <p className="mt-3 text-sm font-medium">Modalità PC offline</p>
              <p className="mt-1 text-xs leading-5 text-emerald-50/50">
                Database locale nella cartella dell’applicazione.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
              <Cloud className="text-lime-200" size={20} />
              <p className="mt-3 text-sm font-medium">Modalità online</p>
              <p className="text-xs leading-5 text-emerald-50/50">
                PostgreSQL su Vercel, con backup scaricabili.
              </p>
            </div>
          </div>
        </div>
        <p className="relative text-xs text-emerald-50/35">
          Le password sono salvate solo come hash, mai in chiaro.
        </p>
      </section>

      <section className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-800 text-white">
              <SunMedium size={22} />
            </span>
            <span className="font-semibold text-slate-950">CER · Riparto TIP</span>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-[0_18px_60px_rgba(15,23,42,0.07)] sm:p-9">
            <span className="inline-flex rounded-2xl bg-emerald-50 p-3 text-emerald-700">
              {setupMode ? <ShieldCheck size={23} /> : <LockKeyhole size={23} />}
            </span>
            <h2 className="mt-5 text-2xl font-semibold tracking-tight text-slate-950">
              {setupMode ? "Crea il primo accesso" : "Bentornato"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {setupMode
                ? "Questo account sarà l’amministratore iniziale dell’associazione."
                : "Inserisci le credenziali del tuo account per continuare."}
            </p>

            <form onSubmit={handleSubmit} className="mt-7 space-y-4">
              {setupMode ? (
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">
                    Nome e cognome
                  </span>
                  <span className="relative block">
                    <UserRound
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                      size={17}
                    />
                    <input
                      required
                      minLength={2}
                      autoComplete="name"
                      value={displayName}
                      onChange={(event) => setDisplayName(event.target.value)}
                      className={inputClass}
                      placeholder="Es. Giulia Bianchi"
                    />
                  </span>
                </label>
              ) : null}

              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
                  Nome utente
                </span>
                <span className="relative block">
                  <UserRound
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    size={17}
                  />
                  <input
                    required
                    autoComplete="username"
                    autoCapitalize="none"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    className={inputClass}
                    placeholder="Es. giulia.bianchi"
                  />
                </span>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
                  Password
                </span>
                <span className="relative block">
                  <LockKeyhole
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    size={17}
                  />
                  <input
                    required
                    type={showPassword ? "text" : "password"}
                    autoComplete={setupMode ? "new-password" : "current-password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className={`${inputClass} pr-11`}
                    placeholder={setupMode ? "Minimo 10 caratteri" : "La tua password"}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? "Nascondi password" : "Mostra password"}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </span>
              </label>

              {setupMode ? (
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">
                    Conferma password
                  </span>
                  <span className="relative block">
                    <LockKeyhole
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                      size={17}
                    />
                    <input
                      required
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={passwordConfirmation}
                      onChange={(event) =>
                        setPasswordConfirmation(event.target.value)
                      }
                      className={inputClass}
                      placeholder="Ripeti la password"
                    />
                  </span>
                </label>
              ) : null}

              {formError ? (
                <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                  {formError}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <LoaderCircle className="animate-spin" size={18} />
                ) : null}
                {submitting
                  ? "Attendere…"
                  : setupMode
                    ? "Crea amministratore e accedi"
                    : "Accedi"}
                {!submitting ? <ArrowRight size={17} /> : null}
              </button>
            </form>

            {setupMode ? (
              <p className="mt-5 text-xs leading-5 text-slate-400">
                Usa almeno 10 caratteri, con una lettera e un numero. Conserva
                queste credenziali: potrai poi creare altri account dalla sezione
                Impostazioni.
              </p>
            ) : null}
          </div>

          {status?.localMode ? (
            <p className="mt-5 flex items-center justify-center gap-2 text-xs text-slate-400">
              <HardDrive size={14} /> Modalità PC offline · i dati restano su
              questo computer
            </p>
          ) : (
            <p className="mt-5 flex items-center justify-center gap-2 text-xs text-slate-400">
              <ShieldCheck size={14} /> Connessione protetta da password
            </p>
          )}
        </div>
      </section>
    </main>
  );
}

export { AuthGate as default };