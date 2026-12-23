export type MemberRole = "consumer" | "producer" | "prosumer";
export type DistributionMethod =
  | "equal"
  | "energy"
  | "custom"
  | "split_60_40"
  | "split_60_40_energy";

export type Member = {
  id: string;
  name: string;
  email: string | null;
  pod: string | null;
  role: MemberRole;
  sharedEnergyKwh: string;
  active: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Allocation = {
  id: string;
  distributionId: string;
  memberId: string | null;
  memberName: string;
  memberEmail: string | null;
  memberPod: string | null;
  energyKwh: string;
  weight: string;
  percentage: string;
  amount: string;
  createdAt: string;
};

export type Distribution = {
  id: string;
  title: string;
  referencePeriod: string;
  paymentDate: string | null;
  grossAmount: string;
  reservePercent: string;
  reserveAmount: string;
  netAmount: string;
  method: DistributionMethod;
  recipientCount: number;
  notes: string | null;
  createdAt: string;
  allocations?: Allocation[];
};

export type RecipientInput = {
  memberId: string;
  energyKwh: number;
  customWeight: number;
};

export const METHOD_LABELS: Record<DistributionMethod, string> = {
  equal: "Quote uguali",
  energy: "Energia condivisa",
  custom: "Quote personalizzate",
  split_60_40: "60 e 40 (quote uguali)",
  split_60_40_energy: "60 e 40 (a kWh)",
};

export const ROLE_LABELS: Record<MemberRole, string> = {
  consumer: "Consumatore",
  producer: "Produttore",
  prosumer: "Prosumer",
};

export const currencyFormatter = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
});

export const numberFormatter = new Intl.NumberFormat("it-IT", {
  maximumFractionDigits: 2,
});

export function formatCurrency(value: number | string) {
  return currencyFormatter.format(Number(value) || 0);
}

export function formatNumber(value: number | string, digits = 2) {
  return new Intl.NumberFormat("it-IT", {
    maximumFractionDigits: digits,
  }).format(Number(value) || 0);
}

export function formatDate(value: string | null) {
  if (!value) return "—";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00`)
    : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("it-IT", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatDateTime(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("it-IT", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function parseLocalizedNumber(value: string | number) {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const normalized = value.trim().replace(/\s/g, "").replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function splitAmount(totalCents: number, weights: number[]) {
  if (weights.length === 0) return [];
  const safeWeights = weights.map((weight) =>
    Number.isFinite(weight) && weight > 0 ? weight : 0,
  );
  const totalWeight = safeWeights.reduce((sum, weight) => sum + weight, 0);
  if (totalWeight <= 0) return safeWeights.map(() => 0);

  const exact = safeWeights.map((weight) => (totalCents * weight) / totalWeight);
  const result = exact.map(Math.floor);
  let remainder = totalCents - result.reduce((sum, value) => sum + value, 0);
  const order = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);

  let cursor = 0;
  while (remainder > 0) {
    result[order[cursor % order.length].index] += 1;
    remainder -= 1;
    cursor += 1;
  }
  return result;
}

export function isProducerRole(role: MemberRole) {
  return role === "producer" || role === "prosumer";
}

export function isConsumerRole(role: MemberRole) {
  return role === "consumer" || role === "prosumer";
}

export function calculatePreview<
  T extends RecipientInput & {
    name: string;
    role: MemberRole;
    email?: string | null;
    pod?: string | null;
  },
>(
  grossAmount: number,
  reservePercent: number,
  method: DistributionMethod,
  recipients: T[],
) {
  const grossCents = Math.max(0, Math.round(grossAmount * 100));
  const boundedReserve = Math.min(100, Math.max(0, reservePercent));
  const reserveCents = Math.round((grossCents * boundedReserve) / 100);
  const netCents = grossCents - reserveCents;
  const producerIndexes = recipients.flatMap((recipient, index) =>
    isProducerRole(recipient.role) ? [index] : [],
  );
  const consumerIndexes = recipients.flatMap((recipient, index) =>
    isConsumerRole(recipient.role) ? [index] : [],
  );
  const hasProducer = producerIndexes.length > 0;
  const hasConsumer = consumerIndexes.length > 0;

  let weights: number[];
  let amountCents: number[];
  let producerPoolCents = 0;
  let consumerPoolCents = 0;

  if (method === "split_60_40" || method === "split_60_40_energy") {
    const byEnergy = method === "split_60_40_energy";
    producerPoolCents = Math.round((netCents * 60) / 100);
    consumerPoolCents = netCents - producerPoolCents;

    const rawProducerWeights = producerIndexes.map((idx) =>
      byEnergy ? Math.max(0, recipients[idx].energyKwh) : 1,
    );
    const rawConsumerWeights = consumerIndexes.map((idx) =>
      byEnergy ? Math.max(0, recipients[idx].energyKwh) : 1,
    );
    const prodSum = rawProducerWeights.reduce((a, b) => a + b, 0);
    const consSum = rawConsumerWeights.reduce((a, b) => a + b, 0);

    const producerAmounts = splitAmount(
      producerPoolCents,
      prodSum > 0 ? rawProducerWeights : producerIndexes.map(() => 1),
    );
    const consumerAmounts = splitAmount(
      consumerPoolCents,
      consSum > 0 ? rawConsumerWeights : consumerIndexes.map(() => 1),
    );

    amountCents = recipients.map(() => 0);
    producerIndexes.forEach((recipientIndex, shareIndex) => {
      amountCents[recipientIndex] += producerAmounts[shareIndex];
    });
    consumerIndexes.forEach((recipientIndex, shareIndex) => {
      amountCents[recipientIndex] += consumerAmounts[shareIndex];
    });
    weights = recipients.map((r) => (byEnergy ? Math.max(0, r.energyKwh) : 1));
  } else {
    weights = recipients.map((recipient) => {
      if (method === "equal") return 1;
      if (method === "energy") return Math.max(0, recipient.energyKwh);
      return Math.max(0, recipient.customWeight);
    });
    amountCents = splitAmount(netCents, weights);
  }

  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);

  return {
    grossCents,
    reserveCents,
    netCents,
    totalWeight,
    producerPoolCents,
    consumerPoolCents,
    hasProducer,
    hasConsumer,
    producerCount: producerIndexes.length,
    consumerCount: consumerIndexes.length,
    allocations: recipients.map((recipient, index) => ({
      ...recipient,
      weight: weights[index],
      percentage:
        method === "split_60_40" || method === "split_60_40_energy"
          ? netCents > 0
            ? (amountCents[index] / netCents) * 100
            : 0
          : totalWeight > 0
            ? (weights[index] / totalWeight) * 100
            : 0,
      amount: amountCents[index] / 100,
    })),
  };
}

function csvCell(value: string | number | null | undefined) {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

export function downloadCsv(
  filename: string,
  rows: Array<Record<string, string | number | null | undefined>>,
) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.map(csvCell).join(";"),
    ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(";")),
  ];
  const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function safeFilename(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}