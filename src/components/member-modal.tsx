"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { apiFetch } from "@/lib/client-api";
import type { Member, MemberRole } from "@/lib/cer";
import { Modal } from "./modal";

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";

export function MemberModal({
  open,
  member,
  onClose,
  onSaved,
}: {
  open: boolean;
  member: Member | null;
  onClose: () => void;
  onSaved: (member: Member) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pod, setPod] = useState("");
  const [isConsumer, setIsConsumer] = useState(true);
  const [isProducer, setIsProducer] = useState(false);
  const [energy, setEnergy] = useState("0");
  const [active, setActive] = useState(true);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(member?.name ?? "");
    setEmail(member?.email ?? "");
    setPod(member?.pod ?? "");
    setIsConsumer(
      member?.role === "consumer" || member?.role === "prosumer" || !member,
    );
    setIsProducer(
      member?.role === "producer" || member?.role === "prosumer",
    );
    setEnergy(member?.sharedEnergyKwh ?? "0");
    setActive(member?.active ?? true);
    setNotes(member?.notes ?? "");
    setError("");
  }, [member, open]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!isConsumer && !isProducer) {
      setError(
        "Seleziona almeno una casella: consumatore oppure produttore.",
      );
      return;
    }
    const role: MemberRole =
      isConsumer && isProducer
        ? "prosumer"
        : isConsumer
          ? "consumer"
          : "producer";
    setSaving(true);
    setError("");
    try {
      const response = await apiFetch(
        member ? `/api/members/${member.id}` : "/api/members",
        {
          method: member ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            email,
            pod,
            role,
            sharedEnergyKwh: energy,
            active,
            notes,
          }),
        },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Salvataggio non riuscito.");
      onSaved(data);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Salvataggio non riuscito.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={member ? "Modifica socio" : "Aggiungi un socio"}
      description="Le caselle consumatore/produttore determinano i gruppi del criterio 60 e 40. L’energia abituale sarà usata nei riparti proporzionali."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">
              Nome e cognome / ragione sociale *
            </span>
            <input
              required
              minLength={2}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={inputClass}
              placeholder="Es. Giulia Bianchi"
            />
          </label>
          <label>
            <span className="mb-1.5 block text-sm font-medium text-slate-700">
              Email
            </span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={inputClass}
              placeholder="giulia@example.it"
            />
          </label>
          <fieldset>
            <legend className="mb-1.5 block text-sm font-medium text-slate-700">
              Tipologia socio *
            </legend>
            <div className="grid grid-cols-2 gap-2">
              <label
                className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 transition ${
                  isConsumer
                    ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                }`}
              >
                <input
                  type="checkbox"
                  checked={isConsumer}
                  onChange={(event) => setIsConsumer(event.target.checked)}
                  className="h-4 w-4 shrink-0 rounded border-slate-300 accent-emerald-700"
                />
                <span className="text-sm font-medium">Consumatore</span>
              </label>
              <label
                className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 transition ${
                  isProducer
                    ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                }`}
              >
                <input
                  type="checkbox"
                  checked={isProducer}
                  onChange={(event) => setIsProducer(event.target.checked)}
                  className="h-4 w-4 shrink-0 rounded border-slate-300 accent-emerald-700"
                />
                <span className="text-sm font-medium">Produttore</span>
              </label>
            </div>
            <span className="mt-1.5 block text-xs leading-5 text-slate-400">
              Seleziona entrambe le caselle per un prosumer.
            </span>
          </fieldset>
          <label>
            <span className="mb-1.5 block text-sm font-medium text-slate-700">
              Codice POD
            </span>
            <input
              value={pod}
              onChange={(event) => setPod(event.target.value)}
              className={inputClass}
              placeholder="IT001E00000000"
            />
          </label>
          <label>
            <span className="mb-1.5 block text-sm font-medium text-slate-700">
              Energia condivisa abituale (kWh)
            </span>
            <input
              inputMode="decimal"
              value={energy}
              onChange={(event) => setEnergy(event.target.value)}
              className={inputClass}
              placeholder="0,000"
            />
          </label>
          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">
              Note interne
            </span>
            <textarea
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className={`${inputClass} resize-none`}
              placeholder="Eventuali annotazioni sul socio o sul punto di connessione"
            />
          </label>
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-emerald-700"
          />
          <span>
            <span className="block text-sm font-medium text-slate-800">
              Socio attivo
            </span>
            <span className="mt-0.5 block text-xs leading-5 text-slate-500">
              I soci attivi vengono preselezionati nei nuovi riparti.
            </span>
          </span>
        </label>

        {error ? (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-5 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100"
          >
            Annulla
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? <LoaderCircle className="animate-spin" size={17} /> : null}
            {saving ? "Salvataggio…" : member ? "Salva modifiche" : "Aggiungi socio"}
          </button>
        </div>
      </form>
    </Modal>
  );
}