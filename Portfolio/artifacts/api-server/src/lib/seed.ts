import { db, investmentThesesTable, thesisPermissionsTable, usersTable } from "@workspace/db";
import { microsoftDemoReasoning, refreshMicrosoftDemo } from "./microsoft-demo";
import { refreshEnterpriseDemo } from "./enterprise-demo";
import { refineDemoPresentation } from "./demo-presentation";
import { isDemoAccessEnabled } from "./demo-config";

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

export function demoUserSeeds() {
  return [
    { id: "demo-investor", username: "clara.morgan", email: "clara@demo.invalid", displayName: "Clara Morgan", role: "individual_investor", dateJoined: daysAgo(420) },
    { id: "demo-analyst", username: "theo.grant", email: "theo@demo.invalid", displayName: "Theo Grant", role: "investment_analyst", dateJoined: daysAgo(210) },
    { id: "demo-admin", username: "morgan.chen", email: "morgan@demo.invalid", displayName: "Morgan Chen", role: "system_administrator", dateJoined: daysAgo(650) },
    // Management-only records, not fixed sign-in personas. Never reset changes on restart.
    { id: "demo-management-jordan", username: "demo.management.jordan", email: "jordan@demo.invalid", displayName: "Jordan Lee", role: "individual_investor", workspaceStatus: "active", dateJoined: daysAgo(30) },
    { id: "demo-management-avery", username: "demo.management.avery", email: "avery@demo.invalid", displayName: "Avery Patel", role: "investment_analyst", workspaceStatus: "active", dateJoined: daysAgo(14) },
  ];
}

export async function seedDemoData(): Promise<void> {
  if (!isDemoAccessEnabled()) return;
  await db.insert(usersTable).values(demoUserSeeds()).onConflictDoNothing();

  await db.insert(investmentThesesTable).values({
    id: "demo-thesis-msft", ownerUserId: "demo-investor", title: "Microsoft’s AI advantage compounds through infrastructure and distribution",
    investmentName: "Microsoft", reasoning: microsoftDemoReasoning, status: "active",
    createdAt: daysAgo(120), updatedAt: daysAgo(3),
  }).onConflictDoNothing();
  await db.insert(thesisPermissionsTable).values({
    id: "demo-permission-view", thesisId: "demo-thesis-msft", collaboratorUserId: "demo-analyst",
    accessLevel: "view", grantedAt: daysAgo(18),
  }).onConflictDoNothing();
  if (process.env.TT_PORTFOLIO === "true") {
    await db.transaction(async tx => {
      await refreshMicrosoftDemo(tx);
      await refreshEnterpriseDemo(tx);
      await refineDemoPresentation(tx);
    });
    return;
  }
  await refreshMicrosoftDemo();
  await refreshEnterpriseDemo();
  await refineDemoPresentation();
}
