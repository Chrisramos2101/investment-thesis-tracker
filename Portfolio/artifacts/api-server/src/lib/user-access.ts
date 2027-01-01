import { randomUUID } from "node:crypto";
import type { Request } from "express";
import { getAuth } from "@clerk/express";
import { and, eq, isNull, notInArray, sql } from "drizzle-orm";
import { recordThesisActivity } from "./thesis-management";
import { adminUserAuditTable, db, investmentThesesTable, thesisPermissionsTable, usersTable } from "@workspace/db";
import { demoFixtureUserIds, isDemoAccessEnabled } from "./demo-config";

export const roles = [
  "individual_investor",
  "investment_analyst",
  "system_administrator",
] as const;
export type AppRole = (typeof roles)[number];
export type AccessLevel = "view" | "contribute";
export type WorkspaceStatus = "active" | "suspended";
export type AppUser = typeof usersTable.$inferSelect;
export type ActiveUser = { user: AppUser; demoMode: boolean; demoPersona: boolean };

const demoUserIds: Record<AppRole, string> = {
  individual_investor: "demo-investor",
  investment_analyst: "demo-analyst",
  system_administrator: "demo-admin",
};

export function isAppRole(value: unknown): value is AppRole {
  return typeof value === "string" && roles.includes(value as AppRole);
}

export function isDemoUserAccountId(userId: string): boolean {
  return Object.values(demoUserIds).includes(userId);
}

function getSignedInId(req: Request): string | null {
  if (process.env.TT_PORTFOLIO === "true") return null;
  return getAuth(req).userId ?? null;
}

async function ensureUser(
  id: string,
  req: Request,
): Promise<AppUser> {
  const existing = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  if (existing[0]) return existing[0];

  const claims = getAuth(req).sessionClaims as Record<string, unknown> | undefined;
  const emailClaim = claims?.email;
  const email =
    typeof emailClaim === "string" && emailClaim.includes("@")
      ? emailClaim
      : `${id}@users.invalid`;
  const usernameClaim = claims?.username;
  const username =
    typeof usernameClaim === "string" && usernameClaim.trim()
      ? usernameClaim.trim().slice(0, 64)
      : `researcher-${id.slice(-8)}`;
  const firstName =
    typeof claims?.firstName === "string" ? claims.firstName.trim() : "";
  const lastName =
    typeof claims?.lastName === "string" ? claims.lastName.trim() : "";
  const displayName =
    [firstName, lastName].filter(Boolean).join(" ") ||
    (typeof usernameClaim === "string" ? usernameClaim.trim().slice(0,64) : "") ||
    "Researcher";

  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(31847291)`);
    const raced = await tx.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
    if (raced[0]) return raced[0];

    const userCount = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(usersTable)
      .where(notInArray(usersTable.id, [...demoFixtureUserIds]));
    const isFirstProductionUser =
      process.env.NODE_ENV === "production" && id === process.env.BOOTSTRAP_ADMIN_CLERK_ID && (userCount[0]?.count ?? 0) === 0;

    const inserted = await tx
      .insert(usersTable)
      .values({
        id,
        username,
        email,
        displayName,
        role: isFirstProductionUser ? "system_administrator" : "individual_investor",
      })
      .onConflictDoNothing()
      .returning();
    if (inserted[0]) return inserted[0];

    const winner = await tx.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
    if (!winner[0]) throw new Error("Could not provision the signed-in user.");
    return winner[0];
  });
}

export async function getActiveUser(req: Request): Promise<ActiveUser | null> {
  const demoMode = isDemoAccessEnabled();
  const selectedDemoRole = demoMode
    ? req.signedCookies?.["tt-classic-role"]
    : undefined;
  if (isAppRole(selectedDemoRole)) {
    const demoUser = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, demoUserIds[selectedDemoRole]))
      .limit(1);
    if (demoUser[0]) {
      if (demoUser[0].workspaceStatus === "active" && !demoUser[0].closedAt) {
        return { user: demoUser[0], demoMode: true, demoPersona: true };
      }
      return null;
    }
  }

  const signedInId = getSignedInId(req);
  if (!signedInId) return null;

  const user = await ensureUser(signedInId, req);
  if (user.closedAt || user.workspaceStatus !== "active") return null;
  return { user, demoMode, demoPersona: false };
}

export async function selectDemoUser(
  req: Request,
  role: AppRole | null,
): Promise<ActiveUser | null> {
  if (!isDemoAccessEnabled()) return null;
  if (role) {
    const user = await getDemoUserByRole(role);
  return user && user.workspaceStatus === "active" && !user.closedAt
    ? { user, demoMode: true, demoPersona: true }
    : null;
  }
  const signedInId = getSignedInId(req);
  if (!signedInId) return null;
  const user = await ensureUser(signedInId, req);
  if (user.closedAt || user.workspaceStatus !== "active") return null;
  return { user, demoMode: true, demoPersona: false };
}

export async function getUserById(id: string): Promise<AppUser | null> {
  const users = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  return users[0] ?? null;
}

export async function getDemoUserByRole(role: AppRole): Promise<AppUser | null> {
  const rows = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, demoUserIds[role]))
    .limit(1);
  return rows[0] ?? null;
}

export async function listSafeUsers(): Promise<AppUser[]> {
  return db.select().from(usersTable).where(isNull(usersTable.closedAt)).orderBy(usersTable.displayName);
}

export async function listCollaborators(): Promise<AppUser[]> {
  return db
    .select()
    .from(usersTable)
    .where(and(eq(usersTable.role, "investment_analyst"), eq(usersTable.workspaceStatus, "active"), isNull(usersTable.closedAt)))
    .orderBy(usersTable.displayName);
}

export async function getPermission(
  thesisId: string,
  userId: string,
): Promise<(typeof thesisPermissionsTable.$inferSelect) | null> {
  const eligible = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(
      and(
        eq(usersTable.id, userId),
        eq(usersTable.role, "investment_analyst"),
        eq(usersTable.workspaceStatus, "active"),
        isNull(usersTable.closedAt),
      ),
    )
    .limit(1);
  if (!eligible[0]) return null;
  const permissions = await db
    .select()
    .from(thesisPermissionsTable)
    .where(
      and(
        eq(thesisPermissionsTable.thesisId, thesisId),
        eq(thesisPermissionsTable.collaboratorUserId, userId),
        isNull(thesisPermissionsTable.revokedAt),
      ),
    )
    .limit(1);
  return permissions[0] ?? null;
}

export async function listPermissions(
  thesisId: string,
): Promise<Array<{
  id: string;
  thesisId: string;
  collaboratorUserId: string;
  collaboratorName: string;
  collaboratorEmail: string;
  accessLevel: AccessLevel;
  grantedAt: Date;
}>> {
  const rows = await db
    .select({
      id: thesisPermissionsTable.id,
      thesisId: thesisPermissionsTable.thesisId,
      collaboratorUserId: thesisPermissionsTable.collaboratorUserId,
      collaboratorName: usersTable.displayName,
      collaboratorEmail: usersTable.email,
      accessLevel: thesisPermissionsTable.accessLevel,
      grantedAt: thesisPermissionsTable.grantedAt,
    })
    .from(thesisPermissionsTable)
    .innerJoin(usersTable, eq(usersTable.id, thesisPermissionsTable.collaboratorUserId))
    .where(
      and(
        eq(thesisPermissionsTable.thesisId, thesisId),
        isNull(thesisPermissionsTable.revokedAt),
        eq(usersTable.role, "investment_analyst"),
        eq(usersTable.workspaceStatus, "active"),
        isNull(usersTable.closedAt),
      ),
    )
    .orderBy(usersTable.displayName);
  return rows.map((row) => ({ ...row, accessLevel: row.accessLevel as AccessLevel }));
}

export async function activeSharedThesisIds(userId: string): Promise<string[]> {
  const rows = await db
    .select({ thesisId: thesisPermissionsTable.thesisId })
    .from(thesisPermissionsTable)
    .innerJoin(usersTable, eq(usersTable.id, thesisPermissionsTable.collaboratorUserId))
    .where(
      and(
        eq(thesisPermissionsTable.collaboratorUserId, userId),
        isNull(thesisPermissionsTable.revokedAt),
        eq(usersTable.role, "investment_analyst"),
        eq(usersTable.workspaceStatus, "active"),
        isNull(usersTable.closedAt),
      ),
    );
  return rows.map((row) => row.thesisId);
}

export async function grantPermission(
  thesisId: string,
  collaboratorUserId: string,
  accessLevel: AccessLevel,
  actorId: string,
  actorName: string,
) {
  return db.transaction(async (tx) => {
  const [previous] = await tx.select().from(thesisPermissionsTable)
    .where(and(eq(thesisPermissionsTable.thesisId, thesisId), eq(thesisPermissionsTable.collaboratorUserId, collaboratorUserId)))
    .limit(1);
  if (previous && !previous.revokedAt && previous.accessLevel === accessLevel) return previous;
  const [permission] = await tx
    .insert(thesisPermissionsTable)
    .values({
      id: randomUUID(),
      thesisId,
      collaboratorUserId,
      accessLevel,
    })
    .onConflictDoUpdate({
      target: [
        thesisPermissionsTable.thesisId,
        thesisPermissionsTable.collaboratorUserId,
      ],
      set: { accessLevel, grantedAt: new Date(), revokedAt: null },
    })
    .returning();
  const [collaborator] = await tx.select({ name: usersTable.displayName }).from(usersTable).where(eq(usersTable.id, collaboratorUserId)).limit(1);
  const label = accessLevel === "view" ? "View" : "Contribute";
  const summary = previous && !previous.revokedAt
    ? `Changed ${collaborator?.name ?? "collaborator"} access from ${previous.accessLevel === "view" ? "View" : "Contribute"} to ${label}.`
    : `Granted ${label} access to ${collaborator?.name ?? "collaborator"}.`;
  await recordThesisActivity(tx, thesisId, actorId, actorName, summary);
  return permission;
  });
}

export async function revokePermission(id: string): Promise<void> {
  await db
    .update(thesisPermissionsTable)
    .set({ revokedAt: new Date() })
    .where(eq(thesisPermissionsTable.id, id));
}

export async function revokePermissionForUser(
  thesisId: string,
  collaboratorUserId: string,
  actorId: string,
  actorName: string,
): Promise<void> {
  await db.transaction(async (tx) => {
  const revoked = await tx
    .update(thesisPermissionsTable)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(thesisPermissionsTable.thesisId, thesisId),
        eq(thesisPermissionsTable.collaboratorUserId, collaboratorUserId),
        isNull(thesisPermissionsTable.revokedAt),
      ),
    ).returning();
  if (revoked.length) {
    const [collaborator] = await tx.select({ name: usersTable.displayName }).from(usersTable).where(eq(usersTable.id, collaboratorUserId)).limit(1);
    await recordThesisActivity(tx, thesisId, actorId, actorName, `Revoked thesis access for ${collaborator?.name ?? "collaborator"}.`);
  }
  });
}

export async function updateRole(
  userId: string,
  role: AppRole,
  administratorUserId: string,
): Promise<{ user: AppUser | null; blockedLastAdmin: boolean }> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(31847292)`);
    const [current] = await tx
      .select()
      .from(usersTable)
      .where(and(eq(usersTable.id, userId), isNull(usersTable.closedAt)))
      .limit(1);
    if (!current) return { user: null, blockedLastAdmin: false };
    if (current.role === role) return { user: current, blockedLastAdmin: false };
    if (current.role === "system_administrator" && current.workspaceStatus === "active" && role !== "system_administrator") {
      const [count] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(usersTable)
        .where(and(eq(usersTable.role, "system_administrator"), eq(usersTable.workspaceStatus, "active"), notInArray(usersTable.id, Object.values(demoUserIds)), isNull(usersTable.closedAt)));
      if ((count?.count ?? 0) <= 1) return { user: null, blockedLastAdmin: true };
    }
    const [updated] = await tx
      .update(usersTable)
      .set({ role })
      .where(and(eq(usersTable.id, userId), isNull(usersTable.closedAt)))
      .returning();
    if (!updated) return { user: null, blockedLastAdmin: false };
    await tx.insert(adminUserAuditTable).values({
      id: randomUUID(),
      administratorUserId,
      affectedUserId: userId,
      action: "role_changed",
      previousValue: current.role,
      newValue: role,
    });
    if (role !== "investment_analyst") {
      await tx
        .update(thesisPermissionsTable)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(thesisPermissionsTable.collaboratorUserId, userId),
            isNull(thesisPermissionsTable.revokedAt),
          ),
        );
    }
    return { user: updated, blockedLastAdmin: false };
  });
}

export async function updateWorkspaceStatus(
  userId: string,
  workspaceStatus: WorkspaceStatus,
  administratorUserId: string,
): Promise<{ user: AppUser | null; blockedLastAdmin: boolean }> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(31847292)`);
    const [current] = await tx.select().from(usersTable)
      .where(and(eq(usersTable.id, userId), isNull(usersTable.closedAt))).limit(1);
    if (!current) return { user: null, blockedLastAdmin: false };
    if (current.workspaceStatus === workspaceStatus) return { user: current, blockedLastAdmin: false };
    if (current.role === "system_administrator" && current.workspaceStatus === "active" && workspaceStatus === "suspended") {
      const [count] = await tx.select({ count: sql<number>`count(*)::int` }).from(usersTable)
        .where(and(eq(usersTable.role, "system_administrator"), eq(usersTable.workspaceStatus, "active"), notInArray(usersTable.id, Object.values(demoUserIds)), isNull(usersTable.closedAt)));
      if ((count?.count ?? 0) <= 1) return { user: null, blockedLastAdmin: true };
    }
    const [updated] = await tx.update(usersTable).set({ workspaceStatus })
      .where(and(eq(usersTable.id, userId), isNull(usersTable.closedAt))).returning();
    if (!updated) return { user: null, blockedLastAdmin: false };
    await tx.insert(adminUserAuditTable).values({
      id: randomUUID(),
      administratorUserId,
      affectedUserId: userId,
      action: workspaceStatus === "suspended" ? "workspace_access_suspended" : "workspace_access_reactivated",
      previousValue: current.workspaceStatus,
      newValue: workspaceStatus,
    });
    return { user: updated, blockedLastAdmin: false };
  });
}

export async function closeAccount(
  userId: string,
): Promise<"closed" | "not-found" | "last-admin"> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(31847292)`);
    const [user] = await tx
      .select()
      .from(usersTable)
      .where(and(eq(usersTable.id, userId), isNull(usersTable.closedAt)))
      .limit(1);
    if (!user) return "not-found";
    if (user.role === "system_administrator" && user.workspaceStatus === "active") {
      const [count] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(usersTable)
        .where(and(eq(usersTable.role, "system_administrator"), eq(usersTable.workspaceStatus, "active"), notInArray(usersTable.id, Object.values(demoUserIds)), isNull(usersTable.closedAt)));
      if ((count?.count ?? 0) <= 1) return "last-admin";
    }
    const closedAt = new Date();
    await tx
      .update(usersTable)
      .set({ closedAt })
      .where(and(eq(usersTable.id, userId), isNull(usersTable.closedAt)));
    await tx
      .update(investmentThesesTable)
      .set({ deletedAt: closedAt, updatedAt: closedAt })
      .where(and(eq(investmentThesesTable.ownerUserId, userId), isNull(investmentThesesTable.deletedAt)));
    await tx
      .update(thesisPermissionsTable)
      .set({ revokedAt: closedAt })
      .where(
        and(
          eq(thesisPermissionsTable.collaboratorUserId, userId),
          isNull(thesisPermissionsTable.revokedAt),
        ),
      );
    return "closed";
  });
}

export function profileForUser(
  user: AppUser,
  demoMode = false,
  demoPersona = false,
) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    role: user.role as AppRole,
    workspaceStatus: user.workspaceStatus as WorkspaceStatus,
    dateJoined: user.dateJoined,
    demoMode,
    demoPersona,
  };
}
