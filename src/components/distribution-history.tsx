"use client";

import {
  CalendarDays,
  ChevronRight,
  Download,
  FileSpreadsheet,
  LoaderCircle,
  Trash2,
  WalletCards,
} from "lucide-react";
import { useState } from "react";
import { apiFetch } from "@/lib/client-api";
import {
  downloadCsv,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  METHOD_LABELS,
  safeFilename,
  type Distribution,
} from "@/lib/cer";
import { ExportDialog } from "./export-dialog";
import { Modal } from "./modal";
import { DistributionMethodIcon } from "./new-distribution";

export function DistributionHistory({
  distributions,
  onDeleted,
  onNotify,
  onUndoable,
}: {
  distributions: Distribution[];
  onDeleted: (id: string) => void;
  onNotify: (message: string, type?: "success" | "error") => void;
  onUndoable?: (label: string, undo: () => Promise<void>) => void;
}) {
  const [detail, setDetail] = useState<Distribution | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [loadingId, setLoadingId] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function openDetail(id: string) {
    setLoadingId(id);
    try {
      const response = await fetch(`/api/distributions/${id}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Dettaglio non disponibile.");
      setDetail(data);
    } catch (caught) {
      onNotify(
        caught instanceof Error ? caught.message : "Dettaglio non disponibile.",
        "error",
      );
    } finally {
      setLoadingId("");
    }
  }

  function exportDistribution(distribution: Distribution) {
    const allocations = distribution.allocations ?? [];
    if (allocations.length === 0) return;
    downloadCsv(
      `${safeFilename(distribution.title)}.csv`,
      allocations.map((allocation) => ({
        Titolo: distribution.title,
        Periodo: distribution.referencePeriod,
        "Data erogazione": distribution.paymentDate ?? "",
        Criterio: METHOD_LABELS[distribution.method],
        Socio: allocation.memberName,
        Email: allocation.memberEmail ?? "",
        POD: allocation.memberPod ?? "",
        "Energia condivisa (kWh)": Number(allocation.energyKwh)
          .toFixed(3)
          .replace(".", ","),
        "Quota (%)": Number(allocation.percentage).toFixed(4).replace(".", ","),
        "Importo (EUR)": Number(allocation.amount).toFixed(2).replace(".", ","),
      })),
    );
  }

  async function deleteDistribution() {
    if (!detail) return;
    if (
      !window.confirm(
        `Eliminare definitivamente “${detail.title}”? L’operazione non può essere annullata.`,
      )
    ) {
      return;
    }
    setDeleting(true);
    try {
      const response = await apiFetch(`/api/distributions/${detail.id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Eliminazione non riuscita.");
      const eliminato = detail;
      onUndoable?.("eliminazione del riparto " + eliminato.title, async () => {
        const ripristino = await apiFetch("/api/restore", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "distribution",
            data: { distribution: eliminato, allocations: eliminato.allocations ?? [] },
          }),
        });
        if (!ripristino.ok) throw new Error((await ripristino.json()).error || "Annullamento non riuscito.");
      });
      onDeleted(detail.id);
      onNotify("Riparto eliminato.");
      setDetail(null);
    } catch (caught) {
      onNotify(
        caught instanceof Error ? caught.message : "Eliminazione non riuscita.",
        "error",
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-emerald-700">Archivio</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">
          Storico riparti
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Consulta i prospetti salvati, verifica le quote ed esporta i dati per
          la contabilità o per i soci.
        </p>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setExportOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          <Download size={16} />
          Esporta riparti
        </button>
        <ExportDialog
          open={exportOpen}
          onClose={() => setExportOpen(false)}
          defaultScope="distributions"
          onNotify={onNotify}
        />
      </div>
      {distributions.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <FileSpreadsheet className="mx-auto text-slate-300" size={38} />
          <h2 className="mt-4 font-semibold text-slate-800">
            Nessun riparto salvato
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
            I prospetti confermati appariranno qui con il dettaglio degli
            importi attribuiti a ciascun socio.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.035)]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-slate-400">
                  <th className="px-6 py-4 font-medium">Riparto</th>
                  <th className="px-4 py-4 font-medium">Criterio</th>
                  <th className="px-4 py-4 text-right font-medium">Importo GSE</th>
                  <th className="px-4 py-4 text-right font-medium">Netto soci</th>
                  <th className="px-4 py-4 text-right font-medium">Beneficiari</th>
                  <th className="px-6 py-4 text-right font-medium">
                    <span className="sr-only">Apri</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {distributions.map((distribution) => (
                  <tr
                    key={distribution.id}
                    className="group transition hover:bg-emerald-50/30"
                  >
                    <td className="px-6 py-5">
                      <button
                        type="button"
                        onClick={() => openDetail(distribution.id)}
                        className="text-left"
                      >
                        <span className="block text-sm font-semibold text-slate-800 group-hover:text-emerald-800">
                          {distribution.title}
                        </span>
                        <span className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                          <CalendarDays size={13} />
                          {distribution.referencePeriod}
                        </span>
                      </button>
                    </td>
                    <td className="px-4 py-5">
                      <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
                        <DistributionMethodIcon method={distribution.method} />
                        {METHOD_LABELS[distribution.method]}
                      </span>
                    </td>
                    <td className="px-4 py-5 text-right text-sm tabular-nums text-slate-500">
                      {formatCurrency(distribution.grossAmount)}
                    </td>
                    <td className="px-4 py-5 text-right text-sm font-semibold tabular-nums text-slate-800">
                      {formatCurrency(distribution.netAmount)}
                    </td>
                    <td className="px-4 py-5 text-right text-sm tabular-nums text-slate-500">
                      {distribution.recipientCount}
                    </td>
                    <td className="px-6 py-5 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(distribution.id)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-sm font-medium text-emerald-700 transition hover:bg-emerald-50"
                      >
                        {loadingId === distribution.id ? (
                          <LoaderCircle className="animate-spin" size={17} />
                        ) : (
                          <>
                            Dettaglio
                            <ChevronRight size={16} />
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.title ?? "Dettaglio riparto"}
        description={
          detail
            ? `${detail.referencePeriod} · registrato il ${formatDateTime(detail.createdAt)}`
            : undefined
        }
        wide
      >
        {detail ? (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <SummaryTile
                label="Importo GSE"
                value={formatCurrency(detail.grossAmount)}
              />
              <SummaryTile
                label={`Accantonamento (${formatNumber(detail.reservePercent)}%)`}
                value={formatCurrency(detail.reserveAmount)}
              />
              <SummaryTile
                label="Distribuito ai soci"
                value={formatCurrency(detail.netAmount)}
                highlight
              />
              <SummaryTile
                label="Beneficiari"
                value={String(detail.recipientCount)}
              />
            </div>

            <div className="flex flex-wrap gap-x-8 gap-y-3 rounded-2xl bg-slate-50 px-5 py-4 text-sm">
              <div>
                <span className="text-slate-400">Criterio</span>
                <p className="mt-0.5 font-medium text-slate-700">
                  {METHOD_LABELS[detail.method]}
                </p>
              </div>
              <div>
                <span className="text-slate-400">Data erogazione</span>
                <p className="mt-0.5 font-medium text-slate-700">
                  {formatDate(detail.paymentDate)}
                </p>
              </div>
              {detail.notes ? (
                <div className="min-w-[220px] flex-1">
                  <span className="text-slate-400">Note</span>
                  <p className="mt-0.5 whitespace-pre-wrap font-medium text-slate-700">
                    {detail.notes}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full min-w-[650px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-5 py-3.5 font-medium">Socio</th>
                    <th className="px-4 py-3.5 text-right font-medium">
                      Energia (kWh)
                    </th>
                    <th className="px-4 py-3.5 text-right font-medium">
                      Quota
                    </th>
                    <th className="px-5 py-3.5 text-right font-medium">
                      Importo
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(detail.allocations ?? []).map((allocation) => (
                    <tr key={allocation.id}>
                      <td className="px-5 py-4">
                        <span className="block text-sm font-medium text-slate-800">
                          {allocation.memberName}
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-400">
                          {allocation.memberPod || allocation.memberEmail || "—"}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-right text-sm tabular-nums text-slate-500">
                        {formatNumber(allocation.energyKwh, 3)}
                      </td>
                      <td className="px-4 py-4 text-right text-sm tabular-nums text-slate-500">
                        {formatNumber(allocation.percentage, 3)}%
                      </td>
                      <td className="px-5 py-4 text-right text-sm font-semibold tabular-nums text-emerald-800">
                        {formatCurrency(allocation.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50/60">
                    <td
                      colSpan={3}
                      className="px-5 py-4 text-right text-sm font-medium text-slate-600"
                    >
                      Totale distribuito
                    </td>
                    <td className="px-5 py-4 text-right font-semibold tabular-nums text-slate-950">
                      {formatCurrency(
                        (detail.allocations ?? []).reduce(
                          (sum, allocation) =>
                            sum + Number(allocation.amount),
                          0,
                        ),
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                disabled={deleting}
                onClick={deleteDistribution}
                className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-50"
              >
                {deleting ? (
                  <LoaderCircle className="animate-spin" size={17} />
                ) : (
                  <Trash2 size={17} />
                )}
                Elimina riparto
              </button>
              <button
                type="button"
                onClick={() => exportDistribution(detail)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-900"
              >
                <Download size={17} />
                Esporta CSV
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function SummaryTile({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-4 ${
        highlight
          ? "border-emerald-100 bg-emerald-50"
          : "border-slate-200 bg-white"
      }`}
    >
      <p className="text-xs text-slate-500">{label}</p>
      <p
        className={`mt-2 text-lg font-semibold tabular-nums ${
          highlight ? "text-emerald-800" : "text-slate-900"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

export function EmptyHistoryIcon() {
  return <WalletCards size={20} />;
}