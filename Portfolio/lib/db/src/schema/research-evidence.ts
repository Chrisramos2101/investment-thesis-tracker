import { pgSchema } from "drizzle-orm/pg-core";
import { investmentThesesTable } from "./investment-theses";
import { usersTable } from "./users";

export const research = pgSchema(process.env.TT_PORTFOLIO === "true" ? "pg_temp" : "research_management");

export const researchEvidenceTable = research.table("research_evidence", (t) => ({
  id: t.text("evidence_id").primaryKey(),
  thesisId: t
    .text("thesis_id")
    .notNull()
    .references(() => investmentThesesTable.id, { onDelete: "cascade" }),
  addedByUserId: t
    .text("added_by_user_id")
    .references(() => usersTable.id, { onDelete: "set null" }),
  addedByName: t.text("added_by_name").notNull(),
  sourceType: t.text("source_type").notNull(),
  title: t.text("title").notNull(),
  sourceUrl: t.text("source_url"),
  summary: t.text("summary").notNull(),
  dateAdded: t.timestamp("date_added", { withTimezone: true }).notNull().defaultNow(),
}));
