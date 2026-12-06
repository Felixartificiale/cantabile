"use client";

import { CheckCircle2, LoaderCircle, Upload } from "lucide-react";
import { useState, type FormEvent } from "react";
import { apiFetch } from "@/lib/client-api";

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";

export function ImportDataCard({
  onNotify,
}: {
  onNotify: (message: string, type?: "success" | "error") => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setResult("");
    if (!file) {
      setError("Seleziona il file .cerdati ricevuto.");
      return;
    }
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("password", password);
      const response = await apiFetch("/api/import", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Importazione non riuscita.");
      }
      setResult(
        `Importati ${data.membersAdded} nuovi soci (${data.membersMatched} già presenti), ${data.distributionsAdded} nuovi riparti (${data.distributionsSkipped} già presenti) e ${data.allocationsAdded} quote.`,
      );
      setPassword("");
      onNotify("Dati importati correttamente.");
      window.setTimeout(() => window.location.reload(), 2500);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Importazione non riuscita.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.035)]">
      <div className="flex items-center gap-3">
        <span className="rounded-xl bg-emerald-50 p-2 text-emerald-700">
          <Upload size={19} />
        </span>
        <div>
          <h2 className="font-semibold text-slate-950">Importa dati ricevuti</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Aggiunge soci e riparti mancanti senza cancellare quelli esistenti.
          </p>
        </div>
      </div>
      <form onSubmit={handleSubmit} className="mt-5 space-y-3">
        <input
          type="file"
          accept=".cerdati,application/json"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-200"
        />
        <input
          type="password"
          autoComplete="off"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className={inputClass}
          placeholder="Password ricevuta dal mittente"
        />
        {error ? (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        ) : null}
        {result ? (
          <p className="flex items-start gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            <CheckCircle2 className="mt-0.5 shrink-0" size={16} />
            {result} La pagina si aggiornerà tra poco.
          </p>
        ) : null}
        <button
          type="submit"
          disabled={busy}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
        >
          {busy ? <LoaderCircle className="animate-spin" size={17} /> : null}
          {busy ? "Importazione…" : "Importa file"}
        </button>
      </form>
    </section>
  );
}
