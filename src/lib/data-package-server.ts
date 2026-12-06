import { getDb } from "@/db";
import {
  distributionAllocations,
  distributions,
  members,
} from "@/db/schema";
import {
  parseAllocations,
  parseDistributions,
  parseMembers,
} from "./backup-server";
import { encryptPackage } from "./package-crypto";

export const DATA_FORMAT = "cer-riparto-tip-dati";
const DATA_VERSION = 1;

export type ExportScope = "members" | "distributions" | "all";

const ROLE_LABELS: Record<string, string> = {
  consumer: "Consumatore",
  producer: "Produttore",
  prosumer: "Prosumer",
};

const METHOD_LABELS: Record<string, string> = {
  equal: "Quote uguali",
  energy: "Energia condivisa",
  custom: "Quote personalizzate",
  split_60_40: "60 e 40",
};

const euro = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
});

const dateTimeFormat = new Intl.DateTimeFormat("it-IT", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const dateFormat = new Intl.DateTimeFormat("it-IT", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

function money(value: string | number) {
  return euro.format(Number(value) || 0);
}

function decimal(value: string | number, digits: number) {
  return new Intl.NumberFormat("it-IT", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number(value) || 0);
}

function formatPaymentDate(value: string | null) {
  if (!value) return "non indicata";
  return dateFormat.format(new Date(`${value}T12:00:00`));
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Il pacchetto non contiene una struttura valida.");
  }
  return value as Record<string, unknown>;
}

export async function loadExportData(scope: ExportScope) {
  const database = await getDb();
  const includeMembers = scope !== "distributions";
  const includeDistributions = scope !== "members";
  const memberRows = includeMembers
    ? await database.select().from(members)
    : [];
  const distributionRows = includeDistributions
    ? await database.select().from(distributions)
    : [];
  const allocationRows = includeDistributions
    ? await database.select().from(distributionAllocations)
    : [];
  return { memberRows, distributionRows, allocationRows };
}

export type ExportData = Awaited<ReturnType<typeof loadExportData>>;

export function buildDataPayload(scope: ExportScope, data: ExportData) {
  return {
    format: DATA_FORMAT,
    version: DATA_VERSION,
    exportedAt: new Date().toISOString(),
    scope,
    data: {
      members: data.memberRows,
      distributions: data.distributionRows,
      allocations: data.allocationRows,
    },
  };
}

export function buildEncryptedFile(
  scope: ExportScope,
  data: ExportData,
  password: string,
) {
  return encryptPackage(buildDataPayload(scope, data), password);
}

export function buildTextReport(scope: ExportScope, data: ExportData) {
  const lines: string[] = [];
  lines.push(
    "CER · RIPARTO TIP",
    `Documento creato il ${dateTimeFormat.format(new Date())}`,
    "",
  );

  if (scope !== "distributions") {
    const sortedMembers = [...data.memberRows].sort((a, b) =>
      a.name.localeCompare(b.name, "it"),
    );
    const activeCount = sortedMembers.filter((member) => member.active).length;
    lines.push(
      "ELENCO SOCI",
      `Soci registrati: ${sortedMembers.length} (attivi: ${activeCount})`,
      "",
    );
    sortedMembers.forEach((member, index) => {
      lines.push(
        `${index + 1}. ${member.name}`,
        `   Tipologia: ${ROLE_LABELS[member.role] ?? member.role}`,
        `   POD: ${member.pod || "non indicato"}`,
        `   Email: ${member.email || "non indicata"}`,
        `   Energia condivisa abituale: ${decimal(member.sharedEnergyKwh, 3)} kWh`,
        `   Stato: ${member.active ? "attivo" : "non attivo"}`,
        "",
      );
    });
  }

  if (scope !== "members") {
    const sortedDistributions = [...data.distributionRows].sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
    lines.push(
      "RIPARTI TIP",
      `Riparti registrati: ${sortedDistributions.length}`,
      "",
    );
    sortedDistributions.forEach((distribution, index) => {
      const quotes = data.allocationRows
        .filter((allocation) => allocation.distributionId === distribution.id)
        .sort((a, b) => a.memberName.localeCompare(b.memberName, "it"));
      lines.push(
        `${index + 1}. ${distribution.title}`,
        `   Periodo: ${distribution.referencePeriod}`,
        `   Data erogazione: ${formatPaymentDate(distribution.paymentDate)}`,
        `   Criterio: ${METHOD_LABELS[distribution.method] ?? distribution.method}`,
        `   Importo erogato dal GSE: ${money(distribution.grossAmount)}`,
        `   Accantonamento (${decimal(distribution.reservePercent, 2)}%): ${money(distribution.reserveAmount)}`,
        `   Distribuito ai soci: ${money(distribution.netAmount)}`,
      );
      if (distribution.notes) {
        lines.push(`   Note: ${distribution.notes}`);
      }
      lines.push("   Quote:");
      for (const quote of quotes) {
        lines.push(
          `     - ${quote.memberName}: ${money(quote.amount)} (${decimal(quote.percentage, 2)}%)`,
        );
      }
      lines.push("");
    });
  }

  lines.push(
    "----------------------------------------",
    "Documento informativo: contiene dati personali dei soci.",
    "Non è un backup. Per unire i dati in un altro computer usa il file cifrato (.cerdati).",
  );
  return "\uFEFF" + lines.join("\r\n");
}

export async function importEncryptedData(payload: unknown) {
  const root = asRecord(payload);
  if (root.format !== DATA_FORMAT || root.version !== DATA_VERSION) {
    throw new Error(
      "Il file cifrato non contiene dati CER compatibili con questa versione.",
    );
  }
  const data = asRecord(root.data);
  const memberRows = parseMembers(data.members ?? []);
  const distributionRows = parseDistributions(data.distributions ?? []);
  const allocationRows = parseAllocations(data.allocations ?? []);

  const database = await getDb();
  return database.transaction(async (tx) => {
    // Un socio già presente (stesso nome e stesso POD) non viene duplicato.
    const existingMembers = await tx.select().from(members);
    const keyOf = (name: string, pod: string | null) =>
      `${name.trim().toLowerCase()}|${(pod ?? "").trim().toUpperCase()}`;
    const knownKeys = new Map(
      existingMembers.map((member) => [keyOf(member.name, member.pod), member.id]),
    );
    const memberIdMap = new Map<string, string>();
    const membersToInsert: typeof memberRows = [];
    let membersMatched = 0;

    for (const member of memberRows) {
      const key = keyOf(member.name, member.pod);
      const existingId = knownKeys.get(key);
      if (existingId) {
        memberIdMap.set(member.id, existingId);
        membersMatched += 1;
      } else {
        memberIdMap.set(member.id, member.id);
        membersToInsert.push(member);
        knownKeys.set(key, member.id);
      }
    }
    if (membersToInsert.length > 0) {
      await tx
        .insert(members)
        .values(membersToInsert)
        .onConflictDoNothing({ target: members.id });
    }

    // I riparti già presenti (stesso identificativo) non vengono sovrascritti.
    const existingDistributions = await tx
      .select({ id: distributions.id })
      .from(distributions);
    const existingDistributionIds = new Set(
      existingDistributions.map((distribution) => distribution.id),
    );
    const newDistributions = distributionRows.filter(
      (distribution) => !existingDistributionIds.has(distribution.id),
    );
    if (newDistributions.length > 0) {
      await tx
        .insert(distributions)
        .values(newDistributions)
        .onConflictDoNothing({ target: distributions.id });
    }

    const newDistributionIds = new Set(
      newDistributions.map((distribution) => distribution.id),
    );
    const allocationsToInsert = allocationRows
      .filter((allocation) => newDistributionIds.has(allocation.distributionId))
      .map((allocation) => ({
        ...allocation,
        memberId: allocation.memberId
          ? (memberIdMap.get(allocation.memberId) ?? null)
          : null,
      }));
    if (allocationsToInsert.length > 0) {
      await tx
        .insert(distributionAllocations)
        .values(allocationsToInsert)
        .onConflictDoNothing({ target: distributionAllocations.id });
    }

    return {
      membersAdded: membersToInsert.length,
      membersMatched,
      distributionsAdded: newDistributions.length,
      distributionsSkipped: distributionRows.length - newDistributions.length,
      allocationsAdded: allocationsToInsert.length,
    };
  });
}
