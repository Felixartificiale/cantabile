"use client";

import { Download, FileText, LoaderCircle, LockKeyhole } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { apiFetch } from "@/lib/client-api";
import { Modal } from "./modal";

type Scope = "members" | "distributions" | "all";
type Format = "txt" | "encrypted";

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";

const scopeOptions: Array<{ value: Scope; title: string }> = [
  { value: "members", title: "Solo soci" },
  { value: "distributions", title: "Solo riparti" },
  { value: "all", title: "Soci e riparti" },
];

export function ExportDialog({
  open,
  onClose,
  defaultScope,
  onNotify,
}: {
  open: boolean;
  onClose: () => void;
  defaultScope: Scope;
  onNotify?: (message: string, type?: "success" | "error") => void;
}) {
  const [scope, setScope] = useState<Scope>(defaultScope);
  const [format, setFormat] = useState<Format>("txt");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setScope(defaultScope);
    setFormat("txt");
    setPassword("");
    setConfirmation("");
    setError("");
  }, [open, defaultScope]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (format === "encrypted") {
      if (password.length < 8) {
        setError("La password del file deve avere almeno 8 caratteri.");
        return;
      }
      if (password !== confirmation) {
        setError("Le due password non coincidono.");
        return;
      }
    }

    setBusy(true);
    try {
      const response = await apiFetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope, format, password }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Esportazione non riuscita.");
      }
      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="([^"]+)"/);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = match?.[1] ?? "esportazione-cer";
      anchor.click();
      URL.revokeObjectURL(url);
      onNotify?.(
        format === "txt"
          ? "File di testo scaricato."
          : "File cifrato scaricato. Invia la password con un messaggio separato.",
      );
      onClose();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Esportazione non riuscita.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Esporta dati"
      description="Scegli cosa scaricare. Il file può essere inviato per WhatsApp o email."
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700">
            Cosa esportare
          </legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {scopeOptions.map((option) => (
              <label
                key={option.value}
                className={`cursor-pointer rounded-xl border px-4 py-3 text-sm font-medium transition ${
                  scope === option.value
                    ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                }`}
              >
                <input
                  type="radio"
                  name="export-scope"
                  value={option.value}
                  checked={scope === option.value}
                  onChange={() => setScope(option.value)}
                  className="sr-only"
                />
                {option.title}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700">
            Formato del file
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <label
              className={`cursor-pointer rounded-2xl border p-4 transition ${
                format === "txt"
                  ? "border-emerald-600 bg-emerald-50/70"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <input
                type="radio"
                name="export-format"
                value="txt"
                checked={format === "txt"}
                onChange={() => setFormat("txt")}
                className="sr-only"
              />
              <FileText className="text-emerald-700" size={20} />
              <span className="mt-2 block text-sm font-semibold text-slate-900">
                Testo leggibile (.txt)
              </span>
              <span className="mt-1 block text-xs leading-5 text-slate-500">
                Si apre con il Blocco note. Chiunque lo riceva può leggerlo:
                usalo per riepiloghi e stampe.
              </span>
            </label>
            <label
              className={`cursor-pointer rounded-2xl border p-4 transition ${
                format === "encrypted"
                  ? "border-emerald-600 bg-emerald-50/70"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <input
                type="radio"
                name="export-format"
                value="encrypted"
                checked={format === "encrypted"}
                onChange={() => setFormat("encrypted")}
                className="sr-only"
              />
              <LockKeyhole className="text-emerald-700" size={20} />
              <span className="mt-2 block text-sm font-semibold text-slate-900">
                File cifrato (.cerdati)
              </span>
              <span className="mt-1 block text-xs leading-5 text-slate-500">
                Non si legge senza questo programma e la password che scegli.
                Adatto a WhatsApp e per unire i dati su un altro PC.
              </span>
            </label>
          </div>
        </fieldset>

        {format === "encrypted" ? (
          <div className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
            <label>
              <span className="mb-1.5 block text-sm font-medium text-slate-700">
                Password del file *
              </span>
              <input
                required
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={inputClass}
                placeholder="Minimo 8 caratteri"
              />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-medium text-slate-700">
                Ripeti la password *
              </span>
              <input
                required
                type="password"
                autoComplete="new-password"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                className={inputClass}
              />
            </label>
            <p className="text-xs leading-5 text-slate-500 sm:col-span-2">
              Invia la password con un mezzo diverso dal file, ad esempio a
              voce o in un messaggio separato. Chi ha il file ma non la
              password non può leggerlo.
            </p>
          </div>
        ) : null}

        {error ? (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-5 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Annulla
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
          >
            {busy ? (
              <LoaderCircle className="animate-spin" size={17} />
            ) : (
              <Download size={17} />
            )}
            {busy ? "Preparazione…" : "Scarica file"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
