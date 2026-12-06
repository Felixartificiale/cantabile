import { relations } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const memberRole = pgEnum("member_role", [
  "consumer",
  "producer",
  "prosumer",
]);

export const distributionMethod = pgEnum("distribution_method", [
  "equal",
  "energy",
  "custom",
  "split_60_40",
]);

export const userRole = pgEnum("user_role", ["admin", "operator"]);

export const appUsers = pgTable("app_users", {
  id: uuid("id").primaryKey().defaultRandom(),
  username: text("username").notNull().unique(),
  displayName: text("display_name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: userRole("role").notNull().default("operator"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const members = pgTable(
  "members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email"),
    pod: text("pod"),
    role: memberRole("role").notNull().default("consumer"),
    sharedEnergyKwh: numeric("shared_energy_kwh", { precision: 14, scale: 3 })
      .notNull()
      .default("0"),
    active: boolean("active").notNull().default(true),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("members_name_idx").on(table.name)],
);

export const distributions = pgTable(
  "distributions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    referencePeriod: text("reference_period").notNull(),
    paymentDate: date("payment_date"),
    grossAmount: numeric("gross_amount", { precision: 14, scale: 2 }).notNull(),
    reservePercent: numeric("reserve_percent", { precision: 5, scale: 2 })
      .notNull()
      .default("0"),
    reserveAmount: numeric("reserve_amount", { precision: 14, scale: 2 })
      .notNull()
      .default("0"),
    netAmount: numeric("net_amount", { precision: 14, scale: 2 }).notNull(),
    method: distributionMethod("method").notNull(),
    recipientCount: integer("recipient_count").notNull().default(0),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("distributions_created_at_idx").on(table.createdAt)],
);

export const distributionAllocations = pgTable(
  "distribution_allocations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    distributionId: uuid("distribution_id")
      .notNull()
      .references(() => distributions.id, { onDelete: "cascade" }),
    memberId: uuid("member_id").references(() => members.id, {
      onDelete: "set null",
    }),
    memberName: text("member_name").notNull(),
    memberEmail: text("member_email"),
    memberPod: text("member_pod"),
    energyKwh: numeric("energy_kwh", { precision: 14, scale: 3 })
      .notNull()
      .default("0"),
    weight: numeric("weight", { precision: 18, scale: 6 }).notNull(),
    percentage: numeric("percentage", { precision: 12, scale: 6 }).notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("allocations_distribution_idx").on(table.distributionId),
    index("allocations_member_idx").on(table.memberId),
  ],
);

export const membersRelations = relations(members, ({ many }) => ({
  allocations: many(distributionAllocations),
}));

export const distributionsRelations = relations(distributions, ({ many }) => ({
  allocations: many(distributionAllocations),
}));

export const distributionAllocationsRelations = relations(
  distributionAllocations,
  ({ one }) => ({
    distribution: one(distributions, {
      fields: [distributionAllocations.distributionId],
      references: [distributions.id],
    }),
    member: one(members, {
      fields: [distributionAllocations.memberId],
      references: [members.id],
    }),
  }),
);

export type Member = typeof members.$inferSelect;
export type NewMember = typeof members.$inferInsert;
export type Distribution = typeof distributions.$inferSelect;
export type DistributionAllocation =
  typeof distributionAllocations.$inferSelect;
export type AppUser = typeof appUsers.$inferSelect;
export type SafeAppUser = Omit<AppUser, "passwordHash">;