"use client";

import {
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  CircleDollarSign,
  FileCheck2,
  History,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Undo2,
  Plus,
  Search,
  Settings,
  SunMedium,
  Trash2,
  Users,
  WalletCards,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SessionUser } from "@/lib/auth";
import { apiFetch } from "@/lib/client-api";
import {
  formatCurrency,
  formatNumber,
  METHOD_LABELS,
  type Distribution,
  type Member,
} from "@/lib/cer";
import { DistributionHistory } from "./distribution-history";
import { MemberModal } from "./member-modal";
import { RoleBadge } from "./modal";
import { NewDistribution } from "./new-distribution";
import { ExportDialog } from "./export-dialog";
import { SettingsPanel } from "./settings-panel";

type Tab = "overview" | "new" | "members" | "history" | "settings";
type Toast = { message: string; type: "success" | "error" } | null;

const navItems: Array<{ id: Tab; label: string; icon: LucideIcon }> = [
  { id: "overview", label: "Panoramica", icon: LayoutDashboard },
  { id: "new", label: "Nuovo riparto", icon: CircleDollarSign },
  { id: "members", label: "Soci", icon: Users },
  { id: "history", label: "Storico", icon: History },
  { id: "settings", label: "Impostazioni", icon: Settings },
];

export function CerDashboard({ currentUser }: { currentUser: SessionUser }) {
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [members, setMembers] = useState<Member[]>([]);
  const [distributions, setDistributions] = useState<Distribution[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [toast, setToast] = useState<Toast>(null);

  const notify = useCallback(
    (message: string, type: "success" | "error" = "success") => {
      setToast({ message, type });
    },
    [],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [membersResponse, distributionsResponse] = await Promise.all([
        apiFetch("/api/members"),
        apiFetch("/api/distributions"),
      ]);
      const [membersData, distributionsData] = await Promise.all([
        membersResponse.json(),
        distributionsResponse.json(),
      ]);
      if (!membersResponse.ok) {
        throw new Error(membersData.error || "Errore nel caricamento dei soci.");
      }
      if (!distributionsResponse.ok) {
        throw new Error(
          distributionsData.error || "Errore nel caricamento dei riparti.",
        );
      }
      setMembers(membersData);
      setDistributions(distributionsData);
    } catch (caught) {
      setLoadError(
        caught instanceof Error
          ? caught.message
          : "Impossibile caricare i dati della CER.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // Annulla (come in Word): ricorda le ultime operazioni della sessione.
  const undoStack = useRef<Array<{ label: string; undo: () => Promise<void> }>>([]);
  const [undoCount, setUndoCount] = useState(0);
  const pushUndo = useCallback((label: string, undo: () => Promise<void>) => {
    undoStack.current = [...undoStack.current.slice(-19), { label, undo }];
    setUndoCount(undoStack.current.length);
  }, []);
  const undoLast = useCallback(async () => {
    const azione = undoStack.current.pop();
    setUndoCount(undoStack.current.length);
    if (!azione) {
      notify("Non c’è nulla da annullare.", "error");
      return;
    }
    try {
      await azione.undo();
      await loadData();
      notify("Annullato: " + azione.label);
    } catch (caught) {
      notify(
        caught instanceof Error ? caught.message : "Annullamento non riuscito.",
        "error",
      );
    }
  }, [loadData, notify]);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() !== "z" || event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      if (target && target.closest("input, textarea, select, [contenteditable='true']")) return;
      event.preventDefault();
      void undoLast();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undoLast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function openNewMember() {
    setEditingMember(null);
    setMemberModalOpen(true);
  }

  function openEditMember(member: Member) {
    setEditingMember(member);
    setMemberModalOpen(true);
  }

  function handleMemberSaved(member: Member) {
    setMembers((current) => {
      const exists = current.some((item) => item.id === member.id);
      const next = exists
        ? current.map((item) => (item.id === member.id ? member : item))
        : [...current, member];
      return next.sort((a, b) => a.name.localeCompare(b.name, "it"));
    });
    setMemberModalOpen(false);
    const precedente = editingMember;
    if (precedente) {
      pushUndo("modifica di " + precedente.name, async () => {
        const response = await apiFetch(`/api/members/${precedente.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: precedente.name,
            email: precedente.email ?? "",
            pod: precedente.pod ?? "",
            role: precedente.role,
            sharedEnergyKwh: precedente.sharedEnergyKwh,
            active: precedente.active,
            notes: precedente.notes ?? "",
          }),
        });
        if (!response.ok) throw new Error((await response.json()).error || "Annullamento non riuscito.");
      });
    } else {
      pushUndo("nuovo socio " + member.name, async () => {
        const response = await apiFetch(`/api/members/${member.id}`, { method: "DELETE" });
        if (!response.ok) throw new Error((await response.json()).error || "Annullamento non riuscito.");
      });
    }
    notify(editingMember ? "Dati del socio aggiornati." : "Nuovo socio aggiunto.");
  }

  async function deleteMember(member: Member) {
    if (
      !window.confirm(
        `Eliminare ${member.name} dall’anagrafica? I riparti già salvati conserveranno comunque il nome e gli importi storici.`,
      )
    ) {
      return;
    }
    try {
      const response = await apiFetch(`/api/members/${member.id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Eliminazione non riuscita.");
      setMembers((current) => current.filter((item) => item.id !== member.id));
      pushUndo("eliminazione di " + member.name, async () => {
        const response = await apiFetch("/api/restore", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "member", data: member }),
        });
        if (!response.ok) throw new Error((await response.json()).error || "Annullamento non riuscito.");
      });
      notify("Socio eliminato dall’anagrafica.");
    } catch (caught) {
      notify(
        caught instanceof Error ? caught.message : "Eliminazione non riuscita.",
        "error",
      );
    }
  }

  function handleDistributionSaved(distribution: Distribution) {
    setDistributions((current) => [distribution, ...current]);
    pushUndo("riparto " + distribution.title, async () => {
      const response = await apiFetch(`/api/distributions/${distribution.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error((await response.json()).error || "Annullamento non riuscito.");
    });
    setActiveTab("history");
  }

  const activeMembers = members.filter((member) => member.active).length;
  const totalDistributed = distributions.reduce(
    (sum, distribution) => sum + Number(distribution.netAmount),
    0,
  );

  return (
    <div className="min-h-screen bg-[#f5f7f4]">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex h-[74px] max-w-[1440px] items-center justify-between gap-6 px-5 sm:px-8">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className="flex items-center gap-3 text-left"
          >
            <span className="relative grid h-10 w-10 place-items-center rounded-2xl bg-emerald-800 text-white shadow-sm">
              <SunMedium size={22} strokeWidth={1.8} />
              <span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full bg-lime-300 text-emerald-950 ring-2 ring-white">
                <Zap size={9} fill="currentColor" />
              </span>
            </span>
            <span>
              <span className="block text-[15px] font-semibold tracking-tight text-slate-950">
                CER · Riparto TIP
              </span>
              <span className="block text-[11px] font-medium uppercase tracking-[0.12em] text-slate-400">
                Gestione comunitaria
              </span>
            </span>
          </button>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-xs font-medium text-slate-700">
                {currentUser.displayName}
              </p>
              <p className="mt-0.5 text-[10px] uppercase tracking-wide text-slate-400">
                {currentUser.role === "admin" ? "Amministratore" : "Operatore"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void undoLast()}
              disabled={undoCount === 0}
              title="Annulla l’ultima operazione (Ctrl+Z)"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Undo2 size={16} />
              <span className="hidden md:inline">Annulla</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                await fetch("/api/auth/logout", { method: "POST" });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-500 transition hover:border-red-100 hover:bg-red-50 hover:text-red-600"
              title="Esci dall’area riservata"
            >
              <LogOut size={16} />
              <span className="hidden md:inline">Esci</span>
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-[1440px] gap-1 overflow-x-auto px-5 sm:px-8">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex shrink-0 items-center gap-2 px-4 py-3.5 text-sm font-medium transition ${
                  active
                    ? "text-emerald-800"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <Icon size={17} />
                {item.label}
                {item.id === "members" && members.length > 0 ? (
                  <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] tabular-nums text-slate-500">
                    {members.length}
                  </span>
                ) : null}
                {active ? (
                  <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-emerald-700" />
                ) : null}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 sm:py-10">
        {loading ? (
          <div className="grid min-h-[55vh] place-items-center">
            <div className="text-center">
              <LoaderCircle
                className="mx-auto animate-spin text-emerald-700"
                size={30}
              />
              <p className="mt-4 text-sm text-slate-500">
                Carichiamo i dati della CER…
              </p>
            </div>
          </div>
        ) : loadError ? (
          <div className="grid min-h-[55vh] place-items-center">
            <div className="max-w-md rounded-3xl border border-red-100 bg-white p-8 text-center shadow-sm">
              <CircleAlert className="mx-auto text-red-500" size={32} />
              <h1 className="mt-4 text-lg font-semibold text-slate-900">
                Dati non disponibili
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-500">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadData()}
                className="mt-5 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900"
              >
                Riprova
              </button>
            </div>
          </div>
        ) : (
          <>
            {activeTab === "overview" ? (
              <Overview
                members={members}
                distributions={distributions}
                activeMembers={activeMembers}
                totalDistributed={totalDistributed}
                onNewDistribution={() => setActiveTab("new")}
                onNewMember={openNewMember}
                onNavigate={setActiveTab}
              />
            ) : null}
            {activeTab === "new" ? (
              <NewDistribution
                members={members}
                onSaved={handleDistributionSaved}
                onNotify={notify}
              />
            ) : null}
            {activeTab === "members" ? (
              <MembersPanel
                members={members}
                onAdd={openNewMember}
                onEdit={openEditMember}
                onDelete={deleteMember}
              />
            ) : null}
            {activeTab === "history" ? (
              <DistributionHistory
                distributions={distributions}
                onDeleted={(id) =>
                  setDistributions((current) =>
                    current.filter((distribution) => distribution.id !== id),
                  )
                }
                onNotify={notify}
                onUndoable={pushUndo}
              />
            ) : null}
            {activeTab === "settings" ? (
              <SettingsPanel currentUser={currentUser} onNotify={notify} />
            ) : null}
          </>
        )}
      </main>

      <footer className="mx-auto max-w-[1440px] px-5 pb-8 pt-4 text-xs leading-5 text-slate-400 sm:px-8">
        Strumento di calcolo per la CER. Il riparto deve essere verificato alla
        luce di statuto, regolamento interno e documentazione GSE.
      </footer>

      <MemberModal
        open={memberModalOpen}
        member={editingMember}
        onClose={() => setMemberModalOpen(false)}
        onSaved={handleMemberSaved}
      />

      {toast ? (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-[70] flex max-w-md items-center gap-3 rounded-2xl px-5 py-4 text-sm font-medium text-white shadow-2xl ${
            toast.type === "success" ? "bg-emerald-800" : "bg-red-700"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 size={19} />
          ) : (
            <CircleAlert size={19} />
          )}
          {toast.message}
        </div>
      ) : null}
    </div>
  );
}

function Overview({
  members,
  distributions,
  activeMembers,
  totalDistributed,
  onNewDistribution,
  onNewMember,
  onNavigate,
}: {
  members: Member[];
  distributions: Distribution[];
  activeMembers: number;
  totalDistributed: number;
  onNewDistribution: () => void;
  onNewMember: () => void;
  onNavigate: (tab: Tab) => void;
}) {
  const latest = distributions[0];
  return (
    <div className="space-y-7">
      <section className="relative overflow-hidden rounded-[28px] bg-[#153f35] px-7 py-8 text-white sm:px-10 sm:py-10 lg:px-12">
        <div className="pointer-events-none absolute -right-20 -top-32 h-96 w-96 rounded-full border-[55px] border-white/[0.035]" />
        <div className="pointer-events-none absolute -bottom-40 right-32 h-80 w-80 rounded-full bg-lime-300/[0.055] blur-2xl" />
        <div className="relative grid items-center gap-8 lg:grid-cols-[1fr_330px]">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-lime-200">
              <SunMedium size={15} />
              La nostra comunità energetica
            </p>
            <h1 className="mt-4 max-w-2xl text-3xl font-semibold leading-tight tracking-tight sm:text-4xl lg:text-[42px]">
              Ripartire il valore,
              <br className="hidden sm:block" /> con trasparenza.
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-6 text-emerald-50/70 sm:text-[15px]">
              Trasformate l’importo TIP ricevuto dal GSE in un prospetto chiaro
              per ogni socio, secondo le regole condivise dalla vostra CER.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onNewDistribution}
                className="inline-flex items-center gap-2 rounded-xl bg-lime-300 px-5 py-3 text-sm font-semibold text-emerald-950 transition hover:bg-lime-200"
              >
                <Plus size={18} />
                Crea un riparto
              </button>
              {members.length === 0 ? (
                <button
                  type="button"
                  onClick={onNewMember}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-medium text-white transition hover:bg-white/10"
                >
                  <Users size={17} />
                  Aggiungi i soci
                </button>
              ) : null}
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/[0.075] p-6 backdrop-blur-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-emerald-50/50">
                {latest ? "Ultimo riparto" : "Il primo passo"}
              </span>
              <span className="rounded-xl bg-white/10 p-2 text-lime-200">
                {latest ? <FileCheck2 size={20} /> : <Users size={20} />}
              </span>
            </div>
            {latest ? (
              <>
                <p className="mt-5 text-3xl font-semibold tabular-nums">
                  {formatCurrency(latest.netAmount)}
                </p>
                <p className="mt-2 text-sm text-emerald-50/65">{latest.title}</p>
                <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4 text-xs text-emerald-50/50">
                  <span>{latest.referencePeriod}</span>
                  <span>{latest.recipientCount} beneficiari</span>
                </div>
              </>
            ) : (
              <>
                <p className="mt-5 text-xl font-semibold leading-snug">
                  {members.length === 0
                    ? "Costruisci l’anagrafica della CER"
                    : "Tutto pronto per il primo prospetto"}
                </p>
                <p className="mt-2 text-sm leading-6 text-emerald-50/60">
                  {members.length === 0
                    ? "Aggiungi i soci e indica i dati utili al riparto."
                    : `${activeMembers} soci attivi pronti per un nuovo riparto.`}
                </p>
                <button
                  type="button"
                  onClick={members.length === 0 ? onNewMember : onNewDistribution}
                  className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-lime-200 hover:text-lime-100"
                >
                  {members.length === 0 ? "Aggiungi un socio" : "Inizia ora"}
                  <ArrowRight size={16} />
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          icon={Users}
          label="Soci attivi"
          value={String(activeMembers)}
          detail={`${members.length} soci in anagrafica`}
        />
        <KpiCard
          icon={WalletCards}
          label="Totale distribuito"
          value={formatCurrency(totalDistributed)}
          detail={`${distributions.length} riparti registrati`}
        />
        <KpiCard
          icon={FileCheck2}
          label="Ultimo importo netto"
          value={formatCurrency(latest?.netAmount ?? 0)}
          detail={latest ? latest.referencePeriod : "Nessuna erogazione registrata"}
        />
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_350px]">
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.035)] sm:p-7">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-semibold text-slate-950">Riparti recenti</h2>
              <p className="mt-1 text-xs text-slate-400">
                Gli ultimi prospetti salvati dalla CER
              </p>
            </div>
            {distributions.length > 0 ? (
              <button
                type="button"
                onClick={() => onNavigate("history")}
                className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700 hover:text-emerald-900"
              >
                Vedi tutti <ArrowRight size={15} />
              </button>
            ) : null}
          </div>

          {distributions.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center">
              <FileCheck2 className="mx-auto text-slate-300" size={30} />
              <p className="mt-3 text-sm font-medium text-slate-600">
                Ancora nessun prospetto
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-400">
                Crea il primo riparto quando ricevi l’erogazione dal GSE.
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {distributions.slice(0, 4).map((distribution) => (
                <button
                  key={distribution.id}
                  type="button"
                  onClick={() => onNavigate("history")}
                  className="flex w-full items-center gap-4 py-4 text-left"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                    <FileCheck2 size={19} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-800">
                      {distribution.title}
                    </span>
                    <span className="mt-1 block text-xs text-slate-400">
                      {distribution.referencePeriod} ·{""}
                      {METHOD_LABELS[distribution.method]}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block text-sm font-semibold tabular-nums text-slate-800">
                      {formatCurrency(distribution.netAmount)}
                    </span>
                    <span className="mt-1 block text-xs text-slate-400">
                      {distribution.recipientCount} soci
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-5">
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.035)]">
            <h2 className="font-semibold text-slate-950">Come funziona</h2>
            <ol className="mt-5 space-y-5">
              {[
                [
                  "Registra l’erogazione",
                  "Inserisci importo GSE, periodo e riferimento del bonifico.",
                ],
                [
                  "Applica il regolamento",
                  "Scegli quote uguali, energia condivisa, 60 e 40 o pesi personalizzati.",
                ],
                [
                  "Verifica ed esporta",
                  "Controlla ogni quota e scarica il prospetto in formato CSV.",
                ],
              ].map(([title, description], index) => (
                <li key={title} className="flex gap-3.5">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-emerald-50 text-xs font-semibold text-emerald-700">
                    {index + 1}
                  </span>
                  <span>
                    <span className="block text-sm font-medium text-slate-800">
                      {title}
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-slate-500">
                      {description}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <section className="rounded-3xl border border-amber-100 bg-amber-50/70 p-5">
            <div className="flex gap-3">
              <CircleAlert className="mt-0.5 shrink-0 text-amber-600" size={18} />
              <div>
                <h3 className="text-sm font-semibold text-amber-950">
                  Un riparto consapevole
                </h3>
                <p className="mt-1.5 text-xs leading-5 text-amber-900/65">
                  La TIP riguarda l’energia condivisa incentivata. Il criterio di
                  distribuzione interna va definito dalla CER e non è calcolato
                  automaticamente dal GSE.
                </p>
                <a
                  href="https://www.gse.it/servizi-per-te/autoconsumo/gruppi-di-autoconsumatori-e-comunita-di-energia-rinnovabile/corrispettivi-e-tariffa"
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-amber-900 hover:underline"
                >
                  Documentazione GSE <ArrowRight size={13} />
                </a>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <article className="rounded-3xl border border-slate-200 bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.03)] sm:p-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">{label}</p>
        <span className="rounded-xl bg-slate-100 p-2 text-slate-500">
          <Icon size={18} />
        </span>
      </div>
      <p className="mt-4 text-2xl font-semibold tracking-tight tabular-nums text-slate-950">
        {value}
      </p>
      <p className="mt-1.5 text-xs text-slate-400">{detail}</p>
    </article>
  );
}

function MembersPanel({
  members,
  onAdd,
  onEdit,
  onDelete,
}: {
  members: Member[];
  onAdd: () => void;
  onEdit: (member: Member) => void;
  onDelete: (member: Member) => void;
}) {
  const [search, setSearch] = useState("");
  const [exportOpen, setExportOpen] = useState(false);
  const filteredMembers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return members;
    return members.filter((member) =>
      [member.name, member.email, member.pod]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(query)),
    );
  }, [members, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-emerald-700">Anagrafica</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">
            Soci della CER
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Gestisci i dati e le caselle consumatore/produttore che determinano
            i gruppi del criterio 60 e 40.
          </p>
        </div>
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-900"
        >
          <Plus size={18} />
          Aggiungi socio
        </button>
        <button
          type="button"
          onClick={() => setExportOpen(true)}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          Esporta soci
        </button>
        <ExportDialog
          open={exportOpen}
          onClose={() => setExportOpen(false)}
          defaultScope="members"
        />
      </div>

      {members.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-700">
            <Users size={26} />
          </span>
          <h2 className="mt-5 text-lg font-semibold text-slate-900">
            Inizia dall’anagrafica dei soci
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
            Aggiungi consumatori, produttori e prosumer. Potrai poi selezionarli
            nei singoli riparti e aggiornare i valori periodo per periodo.
          </p>
          <button
            type="button"
            onClick={onAdd}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900"
          >
            <Plus size={17} /> Aggiungi il primo socio
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.035)]">
          <div className="border-b border-slate-100 p-4 sm:px-6">
            <label className="relative block max-w-md">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                size={17}
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:ring-4 focus:ring-emerald-600/10"
                placeholder="Cerca per nome, email o POD…"
              />
            </label>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                  <th className="px-6 py-4 font-medium">Socio</th>
                  <th className="px-4 py-4 font-medium">Ruolo</th>
                  <th className="px-4 py-4 font-medium">POD</th>
                  <th className="px-4 py-4 text-right font-medium">
                    Energia abituale
                  </th>
                  <th className="px-4 py-4 font-medium">Stato</th>
                  <th className="px-6 py-4 text-right font-medium">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMembers.map((member) => (
                  <tr key={member.id} className="transition hover:bg-slate-50/60">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-800">
                          {initials(member.name)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-800">
                            {member.name}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-slate-400">
                            {member.email || "Email non indicata"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <RoleBadge role={member.role} />
                    </td>
                    <td className="px-4 py-4 font-mono text-xs text-slate-500">
                      {member.pod || "—"}
                    </td>
                    <td className="px-4 py-4 text-right text-sm tabular-nums text-slate-600">
                      {formatNumber(member.sharedEnergyKwh, 3)} kWh
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                          member.active ? "text-emerald-700" : "text-slate-400"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            member.active ? "bg-emerald-500" : "bg-slate-300"
                          }`}
                        />
                        {member.active ? "Attivo" : "Non attivo"}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onEdit(member)}
                          className="rounded-lg px-3 py-2 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                        >
                          Modifica
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(member)}
                          className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                          aria-label={`Elimina ${member.name}`}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filteredMembers.length === 0 ? (
            <div className="border-t border-slate-100 px-6 py-10 text-center text-sm text-slate-500">
              Nessun socio corrisponde alla ricerca.
            </div>
          ) : null}
          <div className="border-t border-slate-100 bg-slate-50/50 px-6 py-3 text-xs text-slate-400">
            {filteredMembers.length} di {members.length} soci visualizzati
          </div>
        </div>
      )}
    </div>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}