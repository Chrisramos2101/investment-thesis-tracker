import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { adminUserAuditTable, db, investmentThesesTable, thesisPermissionsTable, usersTable } from "@workspace/db";
import { classroomLock } from "./classroom-coordination";
import { demoFixtureUserIds, isDemoAccessEnabled } from "./demo-config";
import { demoUserSeeds } from "./seed";
import { microsoftDemoReasoning, refreshMicrosoftDemo } from "./microsoft-demo";
import { refreshEnterpriseDemo } from "./enterprise-demo";
import { refineDemoPresentation } from "./demo-presentation";

export const classroomResetMessage = "Classroom demo restored to its original state.";

export async function resetClassroomData(administratorId: string): Promise<string> {
  if (!isDemoAccessEnabled()) throw new Error("Classroom demo mode is disabled.");
  return db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL lock_timeout = '10s'`);
    await tx.execute(sql`SET LOCAL statement_timeout = '30s'`);
    // Wait for in-flight writes to finish. Subsequent writes must carry the
    // newly committed revision, so stale forms cannot overwrite the reset.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${classroomLock})`);
    // Covers non-HTTP fixture jobs too. Readers see the old or complete new
    // dataset, never a committed intermediate state.
    if (process.env.TT_PORTFOLIO !== "true") await tx.execute(sql`LOCK TABLE
      user_access_management.users,
      user_access_management.thesis_permissions,
      user_access_management.admin_user_audit_events,
      investment_thesis_management.investment_theses,
      investment_thesis_management.assumptions,
      investment_thesis_management.risks,
      investment_thesis_management.thesis_revisions,
      research_management.research_evidence IN EXCLUSIVE MODE`);
    const [administrator] = await tx.select().from(usersTable)
      .where(eq(usersTable.id, administratorId));
    if (!isDemoAccessEnabled() || !administrator || administrator.role !== "system_administrator"
      || administrator.workspaceStatus !== "active" || administrator.closedAt) {
      throw new Error("An active System Administrator is required.");
    }
    // Refuse to overwrite a reserved seed ID if it belongs to a real account.
    const reserved = await tx.select({ owner: investmentThesesTable.ownerUserId })
      .from(investmentThesesTable).where(inArray(investmentThesesTable.id,
        ["demo-thesis-msft", "demo-thesis-nvda", "demo-thesis-cost"]));
    if (reserved.some(thesis => !demoFixtureUserIds.includes(thesis.owner))) {
      throw new Error("A reserved classroom thesis has non-classroom ownership.");
    }
    // Child rows (research, assumptions, risks, ACLs and revisions) cascade.
    // Never delete users, real Clerk-owned theses, authentication or market data.
    await tx.delete(investmentThesesTable)
      .where(inArray(investmentThesesTable.ownerUserId, [...demoFixtureUserIds]));
    for (const seed of demoUserSeeds()) {
      const values = { ...seed, workspaceStatus: "active", closedAt: null, anonymizedAt: null };
      const { dateJoined: _dateJoined, ...restored } = values;
      await tx.insert(usersTable).values(values).onConflictDoUpdate({
        target: usersTable.id, set: restored,
      });
    }
    await tx.insert(investmentThesesTable).values({
      id: "demo-thesis-msft", ownerUserId: "demo-investor",
      title: "Microsoft’s AI advantage compounds through infrastructure and distribution",
      investmentName: "Microsoft", reasoning: microsoftDemoReasoning, status: "active",
    });
    await tx.insert(thesisPermissionsTable).values({
      id: "demo-permission-view", thesisId: "demo-thesis-msft",
      collaboratorUserId: "demo-analyst", accessLevel: "view",
      grantedAt: new Date("2026-07-03T12:00:00Z"),
    });
    // Explicit transaction restores approved fixtures even in production,
    // without changing their normal one-time development startup behavior.
    await refreshMicrosoftDemo(tx);
    await refreshEnterpriseDemo(tx);
    await refineDemoPresentation(tx);
    const restoredTheses = await tx.select({ status: investmentThesesTable.status })
      .from(investmentThesesTable)
      .where(inArray(investmentThesesTable.ownerUserId, [...demoFixtureUserIds]));
    if (restoredTheses.length !== 3
      || restoredTheses.filter(thesis => thesis.status === "active").length !== 2
      || restoredTheses.filter(thesis => thesis.status === "under_review").length !== 1) {
      throw new Error("The classroom baseline was incomplete; restoration was rolled back.");
    }
    const revision = randomUUID();
    // Preserve prior audit events for accountability, including the reset.
    await tx.insert(adminUserAuditTable).values({
      id: revision, administratorUserId: administratorId,
      affectedUserId: "demo-investor", action: "classroom_reset",
      previousValue: "modified classroom workspace", newValue: "approved classroom baseline",
      occurredAt: sql`clock_timestamp()`,
    });
    return revision;
  });
}
