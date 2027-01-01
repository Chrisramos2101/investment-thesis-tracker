import { userAccess } from "./user-access-schema";

export const usersTable = userAccess.table("users", (t) => ({
  id: t.text("user_id").primaryKey(),
  username: t.text("username").notNull().unique(),
  email: t.text("email").notNull().unique(),
  displayName: t.text("display_name").notNull(),
  role: t.text("role").notNull(),
  workspaceStatus: t.text("workspace_status").notNull().default("active"),
  dateJoined: t.timestamp("date_joined", { withTimezone: true }).notNull().defaultNow(),
  closedAt: t.timestamp("closed_at", { withTimezone: true }),
  anonymizedAt: t.timestamp("anonymized_at", { withTimezone: true }),
  retentionHold: t.boolean("retention_hold").notNull().default(false),
}));
