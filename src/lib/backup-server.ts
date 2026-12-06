import { getDb } from "@/db";
import {
  appUsers,
  distributionAllocations,
  distributions,
  members,
} from "@/db/schema";

const BACKUP_FORMAT = "cer-riparto-tip-backup";
const BACKUP_VERSION = 1;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type BackupUser = {
  id: string;
  username: string;
  displayName: string;
  passwordHash: string;
  role: "admin" | "operator";
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
};

type BackupMember = {
  id: string;
  name: string;
  email: string | null;
  pod: string | null;
  role: "consumer" | "producer" | "prosumer";
  sharedEnergyKwh: string;
  active: boolean;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type BackupDistribution = {
  id: string;
  title: string;
  referencePeriod: string;
  paymentDate: string | null;
  grossAmount: string;
  reservePercent: string;
  reserveAmount: string;
  netAmount: string;
  method: "equal" | "energy" | "custom" | "split_60_40";
  recipientCount: number;
  notes: string | null;
  createdAt: Date;
};

type BackupAllocation = {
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
  createdAt: Date;
};

export type CerBackup = {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  application: "CER · Riparto TIP";
  data: {
    users: BackupUser[];
    members: BackupMember[];
    distributions: BackupDistribution[];
    allocations: BackupAllocation[];
  };
};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Il file di backup contiene una struttura non valida.");
  }
  return value as Record<string, unknown>;
}

function array(value: unknown, field: string) {
  if (!Array.isArray(value)) {
    throw new Error(`Il campo ${field} del backup non è valido.`);
  }
  if (value.length > 200_000) {
    throw new Error(`Il campo ${field} contiene troppi record.`);
  }
  return value;
}

function text(value: unknown, field: string, maxLength: number) {
  if (typeof value !== "string") {
    throw new Error(`Il campo ${field} non è valido.`);
  }
  const result = value.trim();
  if (result.length > maxLength) {
    throw new Error(`Il campo ${field} è troppo lungo.`);
  }
  return result;
}

function nullableText(
  value: unknown,
  field: string,
  maxLength: number,
): string | null {
  if (value === null || value === undefined || value === "") return null;
  return text(value, field, maxLength);
}

function uuid(value: unknown, field: string) {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    throw new Error(`Un identificativo in ${field} non è valido.`);
  }
  return value.toLowerCase();
}

function nullableUuid(value: unknown, field: string) {
  if (value === null || value === undefined || value === "") return null;
  return uuid(value, field);
}

function bool(value: unknown, field: string) {
  if (typeof value !== "boolean") {
    throw new Error(`Il campo ${field} non è valido.`);
  }
  return value;
}

function integer(value: unknown, field: string) {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(number) || number < 0 || number > 1_000_000) {
    throw new Error(`Il campo ${field} non è valido.`);
  }
  return number;
}

function numeric(value: unknown, field: string) {
  const raw = typeof value === "number" ? String(value) : value;
  if (typeof raw !== "string" || raw.trim() === "") {
    throw new Error(`Il campo ${field} non è valido.`);
  }
  const number = Number(raw);
  if (!Number.isFinite(number) || Math.abs(number) > 1_000_000_000_000) {
    throw new Error(`Il campo ${field} non è valido.`);
  }
  return raw;
}

function timestamp(value: unknown, field: string) {
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) {
    throw new Error(`La data in ${field} non è valida.`);
  }
  return date;
}

function paymentDate(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("Una data di erogazione nel backup non è valida.");
  }
  return value;
}

function ensureUnique(ids: string[], field: string) {
  const unique = new Set(ids);
  if (unique.size !== ids.length) {
    throw new Error(`Il backup contiene identificativi duplicati in ${field}.`);
  }
  return unique;
}

function parseUsers(value: unknown): BackupUser[] {
  return array(value, "users").map((entry, index) => {
    const row = record(entry);
    const role = row.role;
    if (role !== "admin" && role !== "operator") {
      throw new Error(`Il ruolo dell’utente ${index + 1} non è valido.`);
    }
    const username = text(row.username, "username", 64).toLowerCase();
    if (!/^[a-z0-9._@-]{3,64}$/.test(username)) {
      throw new Error(`Il nome utente ${username || index + 1} non è valido.`);
    }
    const passwordHash = text(row.passwordHash, "passwordHash", 500);
    if (!passwordHash.startsWith("scrypt$")) {
      throw new Error(`L’hash password dell’utente ${username} non è valido.`);
    }
    return {
      id: uuid(row.id, "users"),
      username,
      displayName: text(row.displayName, "displayName", 120),
      passwordHash,
      role,
      active: bool(row.active, "active"),
      createdAt: timestamp(row.createdAt, "createdAt"),
      updatedAt: timestamp(row.updatedAt, "updatedAt"),
    };
  });
}

export function parseMembers(value: unknown): BackupMember[] {
  return array(value, "members").map((entry) => {
    const row = record(entry);
    const role = row.role;
    if (role !== "consumer" && role !== "producer" && role !== "prosumer") {
      throw new Error("Un ruolo socio nel backup non è valido.");
    }
    return {
      id: uuid(row.id, "members"),
      name: text(row.name, "name", 240),
      email: nullableText(row.email, "email", 240),
      pod: nullableText(row.pod, "pod", 80),
      role,
      sharedEnergyKwh: numeric(row.sharedEnergyKwh, "sharedEnergyKwh"),
      active: bool(row.active, "active"),
      notes: nullableText(row.notes, "notes", 4000),
      createdAt: timestamp(row.createdAt, "createdAt"),
      updatedAt: timestamp(row.updatedAt, "updatedAt"),
    };
  });
}

export function parseDistributions(value: unknown): BackupDistribution[] {
  return array(value, "distributions").map((entry) => {
    const row = record(entry);
    const method = row.method;
    if (
      method !== "equal" &&
      method !== "energy" &&
      method !== "custom" &&
      method !== "split_60_40"
    ) {
      throw new Error("Un criterio di riparto nel backup non è valido.");
    }
    return {
      id: uuid(row.id, "distributions"),
      title: text(row.title, "title", 300),
      referencePeriod: text(row.referencePeriod, "referencePeriod", 200),
      paymentDate: paymentDate(row.paymentDate),
      grossAmount: numeric(row.grossAmount, "grossAmount"),
      reservePercent: numeric(row.reservePercent, "reservePercent"),
      reserveAmount: numeric(row.reserveAmount, "reserveAmount"),
      netAmount: numeric(row.netAmount, "netAmount"),
      method,
      recipientCount: integer(row.recipientCount, "recipientCount"),
      notes: nullableText(row.notes, "notes", 4000),
      createdAt: timestamp(row.createdAt, "createdAt"),
    };
  });
}

export function parseAllocations(value: unknown): BackupAllocation[] {
  return array(value, "allocations").map((entry) => {
    const row = record(entry);
    return {
      id: uuid(row.id, "allocations"),
      distributionId: uuid(row.distributionId, "distributionId"),
      memberId: nullableUuid(row.memberId, "memberId"),
      memberName: text(row.memberName, "memberName", 240),
      memberEmail: nullableText(row.memberEmail, "memberEmail", 240),
      memberPod: nullableText(row.memberPod, "memberPod", 80),
      energyKwh: numeric(row.energyKwh, "energyKwh"),
      weight: numeric(row.weight, "weight"),
      percentage: numeric(row.percentage, "percentage"),
      amount: numeric(row.amount, "amount"),
      createdAt: timestamp(row.createdAt, "createdAt"),
    };
  });
}

export function validateBackup(input: unknown): CerBackup {
  const root = record(input);
  if (root.format !== BACKUP_FORMAT || root.version !== BACKUP_VERSION) {
    throw new Error(
      "Il file non è un backup compatibile con questa versione di CER · Riparto TIP.",
    );
  }
  const data = record(root.data);
  const users = parseUsers(data.users);
  const memberRows = parseMembers(data.members);
  const distributionRows = parseDistributions(data.distributions);
  const allocationRows = parseAllocations(data.allocations);

  if (users.length === 0) {
    throw new Error("Il backup non contiene alcun account utente.");
  }
  if (!users.some((user) => user.role === "admin" && user.active)) {
    throw new Error("Il backup non contiene un amministratore attivo.");
  }
  ensureUnique(
    users.map((user) => user.id),
    "users",
  );
  const usernames = new Set(users.map((user) => user.username));
  if (usernames.size !== users.length) {
    throw new Error("Il backup contiene nomi utente duplicati.");
  }
  const memberIds = ensureUnique(
    memberRows.map((member) => member.id),
    "members",
  );
  const distributionIds = ensureUnique(
    distributionRows.map((distribution) => distribution.id),
    "distributions",
  );
  ensureUnique(
    allocationRows.map((allocation) => allocation.id),
    "allocations",
  );
  for (const allocation of allocationRows) {
    if (!distributionIds.has(allocation.distributionId)) {
      throw new Error("Una quota nel backup punta a un riparto inesistente.");
    }
    if (allocation.memberId && !memberIds.has(allocation.memberId)) {
      throw new Error("Una quota nel backup punta a un socio inesistente.");
    }
  }

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: text(root.exportedAt, "exportedAt", 80),
    application: "CER · Riparto TIP",
    data: {
      users,
      members: memberRows,
      distributions: distributionRows,
      allocations: allocationRows,
    },
  };
}

export async function createBackup(): Promise<CerBackup> {
  const database = await getDb();
  const users = await database.select().from(appUsers);
  const memberRows = await database.select().from(members);
  const distributionRows = await database.select().from(distributions);
  const allocationRows = await database
    .select()
    .from(distributionAllocations);

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    application: "CER · Riparto TIP",
    data: {
      users,
      members: memberRows,
      distributions: distributionRows,
      allocations: allocationRows,
    },
  };
}

export async function restoreBackup(backup: CerBackup) {
  const database = await getDb();
  await database.transaction(async (transaction) => {
    await transaction.delete(distributionAllocations);
    await transaction.delete(distributions);
    await transaction.delete(members);
    await transaction.delete(appUsers);

    if (backup.data.users.length > 0) {
      await transaction.insert(appUsers).values(backup.data.users);
    }
    if (backup.data.members.length > 0) {
      await transaction.insert(members).values(backup.data.members);
    }
    if (backup.data.distributions.length > 0) {
      await transaction.insert(distributions).values(backup.data.distributions);
    }
    if (backup.data.allocations.length > 0) {
      await transaction
        .insert(distributionAllocations)
        .values(backup.data.allocations);
    }
  });
}