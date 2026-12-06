"use client";

import {
  Calculator,
  ChartPie,
  Check,
  Download,
  Equal,
  LoaderCircle,
  Save,
  SlidersHorizontal,
  TrendingUp,
  Users,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { apiFetch } from "@/lib/client-api";
import {
  calculatePreview,
  downloadCsv,
  formatCurrency,
  formatNumber,
  METHOD_LABELS,
  parseLocalizedNumber,
  safeFilename,
  type Distribution,
  type DistributionMethod,
  type Member,
} from "@/lib/cer";
import { RoleBadge } from "./modal";

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";

type RecipientState = Record<
  string,
  { selected: boolean; energy: string; weight: string }
>;

const methodOptions: Array<{
  value: DistributionMethod;
  title: string;
  description: string;
  icon: LucideIcon;
}> = [
  {
    value: "equal",
    title: "Quote uguali",
    description: "Lo stesso importo per ogni socio selezionato.",
    icon: Equal,
  },
  {
    value: "energy",
    title: "Energia condivisa",
    description: "In proporzione ai kWh attribuiti a ciascun socio.",
    icon: TrendingUp,
  },
  {
    value: "custom",
    title: "Quote personalizzate",
    description: "Pesi liberi, normalizzati sul totale dei soci.",
    icon: SlidersHorizontal,
  },
  {
    value: "split_60_40",
    title: "60 e 40",
    description:
      "60% ai produttori e 40% ai consumatori, in parti uguali nei due gruppi.",
    icon: ChartPie,
  },
];

export function NewDistribution({
  members,
  onSaved,
  onNotify,
}: {
  members: Member[];
  onSaved: (distribution: Distribution) => void;
  onNotify: (message: string, type?: "success" | "error") => void;
}) {
  const activeMembers = members.filter((member) => member.active);
  const [title, setTitle] = useState("");
  const [referencePeriod, setReferencePeriod] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const [grossAmount, setGrossAmount] = useState("");
  const [reservePercent, setReservePercent] = useState("0");
  const [method, setMethod] = useState<DistributionMethod>("equal");
  const [notes, setNotes] = useState("");
  const [recipientState, setRecipientState] = useState<RecipientState>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const activeIds = activeMembers.map((member) => member.id).join("|");

  useEffect(() => {
    setRecipientState((current) => {
      const next: RecipientState = {};
      for (const member of activeMembers) {
        next[member.id] = current[member.id] ?? {
          selected: true,
          energy: member.sharedEnergyKwh,
          weight: "1",
        };
      }
      return next;
    });
    // activeIds rappresenta in modo stabile l'elenco dei soci attivi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIds]);

  const selectedRecipients = activeMembers
    .filter((member) => recipientState[member.id]?.selected)
    .map((member) => ({
      memberId: member.id,
      name: member.name,
      role: member.role,
      energyKwh: parseLocalizedNumber(recipientState[member.id]?.energy ?? 0),
      customWeight: parseLocalizedNumber(
        recipientState[member.id]?.weight ?? 0,
      ),
    }));

  const preview = calculatePreview(
    parseLocalizedNumber(grossAmount),
    parseLocalizedNumber(reservePercent),
    method,
    selectedRecipients,
  );

  function updateRecipient(
    memberId: string,
    patch: Partial<RecipientState[string]>,
  ) {
    setRecipientState((current) => ({
      ...current,
      [memberId]: { ...current[memberId], ...patch },
    }));
  }

  function toggleAll() {
    const shouldSelect = selectedRecipients.length !== activeMembers.length;
    setRecipientState((current) => {
      const next = { ...current };
      for (const member of activeMembers) {
        next[member.id] = { ...next[member.id], selected: shouldSelect };
      }
      return next;
    });
  }

  function validate() {
    if (!title.trim() || !referencePeriod.trim()) {
      return "Inserisci il titolo e il periodo di competenza.";
    }
    if (parseLocalizedNumber(grossAmount) <= 0) {
      return "Inserisci l’importo erogato dal GSE.";
    }
    if (selectedRecipients.length === 0) {
      return "Seleziona almeno un socio beneficiario.";
    }
    if (
      method === "split_60_40" &&
      (!preview.hasProducer || !preview.hasConsumer)
    ) {
      return "Per il criterio 60 e 40 seleziona almeno un produttore e un consumatore. Un prosumer vale per entrambi i gruppi.";
    }
    if (
      (method === "energy" || method === "custom") &&
      preview.totalWeight <= 0
    ) {
      return method === "energy"
        ? "Inserisci l’energia condivisa per almeno un socio."
        : "Inserisci almeno un peso maggiore di zero.";
    }
    return "";
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const response = await apiFetch("/api/distributions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          referencePeriod,
          paymentDate: paymentDate || null,
          grossAmount: parseLocalizedNumber(grossAmount),
          reservePercent: parseLocalizedNumber(reservePercent),
          method,
          notes,
          recipients: selectedRecipients,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Salvataggio non riuscito.");
      onNotify("Riparto salvato correttamente.");
      onSaved(data);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Salvataggio non riuscito.",
      );
    } finally {
      setSaving(false);
    }
  }

  function exportPreview() {
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    const memberMap = new Map(members.map((member) => [member.id, member]));
    downloadCsv(
      `${safeFilename(title || "riparto-tip")}.csv`,
      preview.allocations.map((allocation) => {
        const member = memberMap.get(allocation.memberId);
        return {
          Socio: allocation.name,
          Email: member?.email ?? "",
          POD: member?.pod ?? "",
          Periodo: referencePeriod,
          Criterio: METHOD_LABELS[method],
          "Energia condivisa (kWh)": allocation.energyKwh
            .toFixed(3)
            .replace(".", ","),
          "Quota (%)": allocation.percentage.toFixed(4).replace(".", ","),
          "Importo (EUR)": allocation.amount.toFixed(2).replace(".", ","),
        };
      }),
    );
  }

  const allSelected =
    activeMembers.length > 0 &&
    selectedRecipients.length === activeMembers.length;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <p className="text-sm font-medium text-emerald-700">Area operativa</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">
          Nuovo riparto TIP
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
          Inserisci l’importo effettivamente erogato dal GSE, scegli il criterio
          previsto dalla CER e verifica l’anteprima prima di salvare.
        </p>
      </div>

      {error ? (
        <div role="alert" className="rounded-2xl bg-red-50 px-5 py-4 text-sm text-red-700 ring-1 ring-red-100">
          {error}
        </div>
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_370px]">
        <div className="space-y-6">
          <SectionCard
            step="01"
            title="Dati dell’erogazione"
            description="L’importo lordo e l’eventuale quota trattenuta dalla CER."
          >
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="sm:col-span-2">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
                  Titolo del riparto *
                </span>
                <input
                  required
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className={inputClass}
                  placeholder="Es. Riparto TIP · 1° trimestre 2026"
                />
              </label>
              <label>
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
                  Periodo di competenza *
                </span>
                <input
                  required
                  value={referencePeriod}
                  onChange={(event) => setReferencePeriod(event.target.value)}
                  className={inputClass}
                  placeholder="Es. Gennaio–Marzo 2026"
                />
              </label>
              <label>
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
                  Data di erogazione
                </span>
                <input
                  type="date"
                  value={paymentDate}
                  onChange={(event) => setPaymentDate(event.target.value)}
                  className={inputClass}
                />
              </label>
              <label>
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
                  Importo erogato dal GSE *
                </span>
                <span className="relative block">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                    €
                  </span>
                  <input
                    required
                    inputMode="decimal"
                    value={grossAmount}
                    onChange={(event) => setGrossAmount(event.target.value)}
                    className={`${inputClass} pl-8`}
                    placeholder="0,00"
                  />
                </span>
              </label>
              <label>
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
                  Accantonamento CER
                </span>
                <span className="relative block">
                  <input
                    inputMode="decimal"
                    value={reservePercent}
                    onChange={(event) => setReservePercent(event.target.value)}
                    className={`${inputClass} pr-9`}
                    placeholder="0"
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                    %
                  </span>
                </span>
                <span className="mt-1.5 block text-xs text-slate-400">
                  Trattenuta per spese o finalità associative, se prevista.
                </span>
              </label>
              <label className="sm:col-span-2">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
                  Note del riparto
                </span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  className={`${inputClass} resize-none`}
                  placeholder="Riferimenti alla delibera, al bonifico GSE o al verbale assembleare"
                />
              </label>
            </div>
          </SectionCard>

          <SectionCard
            step="02"
            title="Criterio di riparto"
            description="Il criterio deve essere coerente con statuto e regolamento della CER."
          >
            <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
              {methodOptions.map((option) => {
                const Icon = option.icon;
                const selected = method === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setMethod(option.value)}
                    className={`relative rounded-2xl border p-4 text-left transition ${
                      selected
                        ? "border-emerald-700 bg-emerald-50/70 ring-2 ring-emerald-700/10"
                        : "border-slate-200 bg-white hover:border-emerald-300 hover:bg-slate-50"
                    }`}
                  >
                    <span
                      className={`mb-3 inline-flex rounded-xl p-2 ${
                        selected
                          ? "bg-emerald-700 text-white"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      <Icon size={19} />
                    </span>
                    <span className="block text-sm font-semibold text-slate-900">
                      {option.title}
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-slate-500">
                      {option.description}
                    </span>
                    {selected ? (
                      <Check
                        size={17}
                        className="absolute right-3 top-3 text-emerald-700"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
            {method === "split_60_40" ? (
              <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-xs leading-5 text-emerald-900">
                Il <strong>60% del netto</strong> è diviso in parti uguali tra i
                produttori; il <strong>40%</strong> tra i consumatori. I
                prosumer partecipano a entrambe le quote.
              </p>
            ) : null}
          </SectionCard>

          <SectionCard
            step="03"
            title="Soci beneficiari"
            description="Seleziona i destinatari e, se necessario, aggiorna i valori del periodo."
            action={
              activeMembers.length > 0 ? (
                <button
                  type="button"
                  onClick={toggleAll}
                  className="text-sm font-medium text-emerald-700 hover:text-emerald-900"
                >
                  {allSelected ? "Deseleziona tutti" : "Seleziona tutti"}
                </button>
              ) : null
            }
          >
            {activeMembers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center">
                <Users className="mx-auto text-slate-400" size={28} />
                <p className="mt-3 text-sm font-medium text-slate-700">
                  Nessun socio attivo disponibile
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Aggiungi i soci dalla sezione “Soci della CER”.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                      <th className="w-10 pb-3">
                        <span className="sr-only">Seleziona</span>
                      </th>
                      <th className="pb-3 font-medium">Socio</th>
                      <th className="pb-3 font-medium">Ruolo</th>
                      {method === "energy" ? (
                        <th className="w-40 pb-3 text-right font-medium">
                          Energia (kWh)
                        </th>
                      ) : null}
                      {method === "custom" ? (
                        <th className="w-32 pb-3 text-right font-medium">
                          Peso / quota
                        </th>
                      ) : null}
                      <th className="w-28 pb-3 text-right font-medium">
                        Importo
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeMembers.map((member) => {
                      const state = recipientState[member.id];
                      const selected = state?.selected ?? false;
                      const allocation = preview.allocations.find(
                        (item) => item.memberId === member.id,
                      );
                      return (
                        <tr
                          key={member.id}
                          className={selected ? "" : "opacity-45"}
                        >
                          <td className="py-3.5">
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={(event) =>
                                updateRecipient(member.id, {
                                  selected: event.target.checked,
                                })
                              }
                              className="h-4 w-4 rounded border-slate-300 accent-emerald-700"
                              aria-label={`Seleziona ${member.name}`}
                            />
                          </td>
                          <td className="py-3.5 pr-3">
                            <span className="block text-sm font-medium text-slate-800">
                              {member.name}
                            </span>
                            <span className="mt-0.5 block text-xs text-slate-400">
                              {member.pod || "POD non indicato"}
                            </span>
                          </td>
                          <td className="py-3.5 pr-3">
                            <RoleBadge role={member.role} />
                          </td>
                          {method === "energy" ? (
                            <td className="py-3.5 text-right">
                              <input
                                inputMode="decimal"
                                disabled={!selected}
                                value={state?.energy ?? "0"}
                                onChange={(event) =>
                                  updateRecipient(member.id, {
                                    energy: event.target.value,
                                  })
                                }
                                className="w-32 rounded-lg border border-slate-200 px-2.5 py-1.5 text-right text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/10 disabled:bg-slate-50"
                                aria-label={`Energia di ${member.name}`}
                              />
                            </td>
                          ) : null}
                          {method === "custom" ? (
                            <td className="py-3.5 text-right">
                              <input
                                inputMode="decimal"
                                disabled={!selected}
                                value={state?.weight ?? "1"}
                                onChange={(event) =>
                                  updateRecipient(member.id, {
                                    weight: event.target.value,
                                  })
                                }
                                className="w-24 rounded-lg border border-slate-200 px-2.5 py-1.5 text-right text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/10 disabled:bg-slate-50"
                                aria-label={`Peso di ${member.name}`}
                              />
                            </td>
                          ) : null}
                          <td className="py-3.5 text-right text-sm font-semibold tabular-nums text-slate-800">
                            {selected
                              ? formatCurrency(allocation?.amount ?? 0)
                              : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {method === "energy" ? (
              <p className="mt-4 text-xs leading-5 text-slate-400">
                Inserisci i kWh del periodo oggetto di riparto. Il valore
                precompilato è quello abituale indicato nell’anagrafica.
              </p>
            ) : null}
            {method === "custom" ? (
              <p className="mt-4 text-xs leading-5 text-slate-400">
                I pesi non devono sommare 100: vengono normalizzati
                automaticamente. Un peso pari a zero esclude l’importo.
              </p>
            ) : null}
            {method === "split_60_40" &&
            (!preview.hasProducer || !preview.hasConsumer) ? (
              <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900">
                Per applicare il 60 e 40 servono entrambi i gruppi: seleziona
                almeno un produttore e un consumatore. Puoi modificare le
                caselle dalla sezione “Soci”.
              </p>
            ) : null}
          </SectionCard>
        </div>

        <aside className="rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_16px_50px_rgba(15,23,42,0.06)] xl:sticky xl:top-6">
          <div className="flex items-center gap-3">
            <span className="rounded-2xl bg-emerald-50 p-2.5 text-emerald-700">
              <Calculator size={21} />
            </span>
            <div>
              <h2 className="font-semibold text-slate-950">Riepilogo riparto</h2>
              <p className="text-xs text-slate-400">Aggiornato in tempo reale</p>
            </div>
          </div>

          <dl className="mt-6 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">Importo GSE</dt>
              <dd className="font-medium tabular-nums text-slate-800">
                {formatCurrency(preview.grossCents / 100)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">
                Accantonamento ({formatNumber(parseLocalizedNumber(reservePercent))}%)
              </dt>
              <dd className="font-medium tabular-nums text-slate-800">
                − {formatCurrency(preview.reserveCents / 100)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
              <dt className="font-medium text-slate-800">Da distribuire</dt>
              <dd className="text-xl font-semibold tabular-nums text-emerald-800">
                {formatCurrency(preview.netCents / 100)}
              </dd>
            </div>
          </dl>

          {method === "split_60_40" ? (
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-amber-700">
                  60% produttori
                </p>
                <p className="mt-1.5 font-semibold tabular-nums text-amber-950">
                  {formatCurrency(preview.producerPoolCents / 100)}
                </p>
                <p className="mt-1 text-[11px] text-amber-800/60">
                  {preview.producerCount}{" "}
                  {preview.producerCount === 1 ? "socio" : "soci"}
                </p>
              </div>
              <div className="rounded-2xl border border-sky-100 bg-sky-50/70 p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-sky-700">
                  40% consumatori
                </p>
                <p className="mt-1.5 font-semibold tabular-nums text-sky-950">
                  {formatCurrency(preview.consumerPoolCents / 100)}
                </p>
                <p className="mt-1 text-[11px] text-sky-800/60">
                  {preview.consumerCount}{" "}
                  {preview.consumerCount === 1 ? "socio" : "soci"}
                </p>
              </div>
            </div>
          ) : null}

          <div className="mt-6 flex items-center gap-2 rounded-xl bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
            <Users size={16} className="text-slate-400" />
            <span>
              <strong className="font-semibold text-slate-700">
                {selectedRecipients.length}
              </strong>{""}
              {selectedRecipients.length === 1
                ? " socio beneficiario"
                : " soci beneficiari"}
            </span>
          </div>

          <div className="mt-5 max-h-64 space-y-3 overflow-y-auto pr-1">
            {preview.allocations.length === 0 ? (
              <p className="py-4 text-center text-xs leading-5 text-slate-400">
                Seleziona i soci per visualizzare le quote.
              </p>
            ) : (
              preview.allocations.map((allocation) => (
                <div
                  key={allocation.memberId}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-700">
                      {allocation.name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {formatNumber(allocation.percentage, 2)}% del netto
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums text-slate-800">
                    {formatCurrency(allocation.amount)}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="mt-6 space-y-2.5 border-t border-slate-100 pt-5">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? (
                <LoaderCircle className="animate-spin" size={18} />
              ) : (
                <Save size={18} />
              )}
              {saving ? "Salvataggio…" : "Salva riparto"}
            </button>
            <button
              type="button"
              onClick={exportPreview}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
            >
              <Download size={17} />
              Esporta anteprima CSV
            </button>
          </div>
          <p className="mt-4 text-center text-[11px] leading-4 text-slate-400">
            Gli importi sono arrotondati al centesimo; eventuali resti vengono
            distribuiti affinché la somma coincida con il netto.
          </p>
        </aside>
      </div>
    </form>
  );
}

function SectionCard({
  step,
  title,
  description,
  action,
  children,
}: {
  step: string;
  title: string;
  description: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.035)] sm:p-7">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span className="rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs font-semibold tracking-wide text-slate-500">
            {step}
          </span>
          <div>
            <h2 className="font-semibold text-slate-950">{title}</h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function DistributionMethodIcon({
  method,
}: {
  method: DistributionMethod;
}) {
  const option = methodOptions.find((item) => item.value === method);
  const Icon = option?.icon ?? WalletCards;
  return <Icon size={18} />;
}