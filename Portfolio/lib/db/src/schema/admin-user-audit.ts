import { userAccess } from "./user-access-schema";

export const adminUserAuditTable = userAccess.table("admin_user_audit_events", (t) => ({
  id: t.text("audit_event_id").primaryKey(),
  administratorUserId: t.text("administrator_user_id").notNull(),
  affectedUserId: t.text("affected_user_id").notNull(),
  action: t.text("action").notNull(),
  previousValue: t.text("previous_value").notNull(),
  newValue: t.text("new_value").notNull(),
  occurredAt: t.timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
}));
