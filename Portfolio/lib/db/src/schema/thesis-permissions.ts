import { uniqueIndex } from "drizzle-orm/pg-core";
import { investmentThesesTable } from "./investment-theses";
import { usersTable } from "./users";
import { userAccess } from "./user-access-schema";

export const thesisPermissionsTable = userAccess.table(
  "thesis_permissions",
  (t) => ({
    id: t.text("permission_id").primaryKey(),
    collaboratorUserId: t
      .text("collaborator_user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    thesisId: t
      .text("thesis_id")
      .notNull()
      .references(() => investmentThesesTable.id, { onDelete: "cascade" }),
    accessLevel: t.text("access_level").notNull(),
    grantedAt: t.timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: t.timestamp("revoked_at", { withTimezone: true }),
  }),
  (table) => [
    uniqueIndex("thesis_permissions_thesis_collaborator_unique").on(
      table.thesisId,
      table.collaboratorUserId,
    ),
  ],
);
