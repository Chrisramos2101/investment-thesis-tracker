import { pgSchema } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const investmentThesis = pgSchema(process.env.TT_PORTFOLIO === "true" ? "pg_temp" : "investment_thesis_management");

export const investmentThesesTable = investmentThesis.table(
  "investment_theses",
  (t) => ({
    id: t.text("thesis_id").primaryKey(),
    ownerUserId: t
      .text("owner_user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    title: t.text("title").notNull(),
    investmentName: t.text("investment_name").notNull(),
    reasoning: t.text("reasoning").notNull(),
    status: t.text("status").notNull(),
    createdAt: t.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: t.timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: t.timestamp("deleted_at", { withTimezone: true }),
    retentionHold: t.boolean("retention_hold").notNull().default(false),
  }),
);

export const assumptionsTable = investmentThesis.table("assumptions", (t) => ({
  id: t.text("assumption_id").primaryKey(),
  thesisId: t
    .text("thesis_id")
    .notNull()
    .references(() => investmentThesesTable.id, { onDelete: "cascade" }),
  description: t.text("description").notNull(),
  status: t.text("status").notNull(),
  createdAt: t.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: t.timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}));

export const risksTable = investmentThesis.table("risks", (t) => ({
  id: t.text("risk_id").primaryKey(),
  thesisId: t
    .text("thesis_id")
    .notNull()
    .references(() => investmentThesesTable.id, { onDelete: "cascade" }),
  description: t.text("description").notNull(),
  severity: t.text("severity").notNull(),
  mitigation: t.text("mitigation").notNull(),
  createdAt: t.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: t.timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}));

export const thesisRevisionsTable = investmentThesis.table(
  "thesis_revisions",
  (t) => ({
    id: t.text("revision_id").primaryKey(),
    thesisId: t
      .text("thesis_id")
      .notNull()
      .references(() => investmentThesesTable.id, { onDelete: "cascade" }),
    changedByUserId: t
      .text("changed_by_user_id")
      .references(() => usersTable.id, { onDelete: "set null" }),
    changedByName: t.text("changed_by_name").notNull(),
    changeSummary: t.text("change_summary").notNull(),
    changedAt: t.timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  }),
);
