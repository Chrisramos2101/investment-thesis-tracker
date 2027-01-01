import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { and, eq, isNull, notInArray } from "drizzle-orm";
import { db, usersTable, adminUserAuditTable } from "@workspace/db";
import { requireAuth } from "./requireAuth";
import { closeAccount, updateRole, updateWorkspaceStatus } from "../lib/user-access";
import authRouter from "../routes/auth";
import { demoFixtureUserIds, isDemoAccessEnabled } from "../lib/demo-config";
import { getActiveUser } from "../lib/user-access";

// Opt-in database integration tests. Only uniquely generated test accounts are modified.
const enabled = process.env.NODE_ENV === "test";
function authenticatedRequest(userId: string | null, demoRole?: string): Request {
  // Model the authenticated object installed by Clerk middleware; do not bypass app authorization.
  const auth = Object.assign(() => ({
    userId, sessionClaims: userId ? { sub: userId, userId } : null,
    tokenType: "session_token", isAuthenticated: !!userId,
  }), { [Symbol.for("@clerk/express.auth")]: true });
  return { auth, signedCookies: demoRole ? { "tt-classic-role": demoRole } : {} } as unknown as Request;
}
async function checkMiddleware(req: Request) {
  let status = 200;
  let body: unknown;
  let nextCalled = false;
  const res = {
    status(value: number) { status = value; return this; },
    json(value: unknown) { body = value; return this; },
  } as unknown as Response;
  await requireAuth(req, res, () => { nextCalled = true; });
  return { status, body, nextCalled };
}

test("normal account suspension is enforced by auth middleware and reactivation restores access", { skip: !enabled }, async () => {
  const id = `verification-auth-${randomUUID()}`;
  try {
    await db.insert(usersTable).values({
      id, username: id, email: `${id}@verification.invalid`, displayName: "Temporary auth verification", role: "individual_investor",
    });
    assert.equal((await checkMiddleware(authenticatedRequest(id))).nextCalled, true);
    await updateWorkspaceStatus(id, "suspended", "demo-admin");
    const suspended = await checkMiddleware(authenticatedRequest(id));
    assert.equal(suspended.status, 403);
    assert.equal(suspended.nextCalled, false);
    assert.deepEqual(suspended.body, { error: "Workspace access is suspended." });
    await updateWorkspaceStatus(id, "active", "demo-admin");
    assert.equal((await checkMiddleware(authenticatedRequest(id))).nextCalled, true);
    const events = await db.select().from(adminUserAuditTable).where(eq(adminUserAuditTable.affectedUserId, id));
    assert.equal(events.length, 2);
    for (const event of events) {
      assert.equal(event.administratorUserId, "demo-admin");
      assert.equal(event.affectedUserId, id);
      assert.ok(event.occurredAt instanceof Date && Number.isFinite(event.occurredAt.getTime()));
    }
    assert.ok(events.some(event => event.action === "workspace_access_suspended" && event.previousValue === "active" && event.newValue === "suspended"));
    assert.ok(events.some(event => event.action === "workspace_access_reactivated" && event.previousValue === "suspended" && event.newValue === "active"));
  } finally {
    await db.delete(adminUserAuditTable).where(eq(adminUserAuditTable.affectedUserId, id));
    await db.delete(usersTable).where(eq(usersTable.id, id));
  }
});

test("normal account role changes persist with a complete administrative audit record", { skip: !enabled }, async () => {
  const id = `verification-role-${randomUUID()}`;
  try {
    await db.insert(usersTable).values({
      id, username: id, email: `${id}@verification.invalid`, displayName: "Temporary role verification", role: "individual_investor",
    });
    await updateRole(id, "investment_analyst", "demo-admin");
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id));
    assert.equal(user.role, "investment_analyst");
    const events = await db.select().from(adminUserAuditTable).where(eq(adminUserAuditTable.affectedUserId, id));
    assert.equal(events.length, 1);
    assert.equal(events[0]!.administratorUserId, "demo-admin");
    assert.equal(events[0]!.affectedUserId, id);
    assert.equal(events[0]!.action, "role_changed");
    assert.equal(events[0]!.previousValue, "individual_investor");
    assert.equal(events[0]!.newValue, "investment_analyst");
    assert.ok(Number.isFinite(events[0]!.occurredAt.getTime()));
  } finally {
    await db.delete(adminUserAuditTable).where(eq(adminUserAuditTable.affectedUserId, id));
    await db.delete(usersTable).where(eq(usersTable.id, id));
  }
});

test("demo administrators do not defeat the last active normal administrator protection", { skip: !enabled }, async (t) => {
  const id = `verification-admin-${randomUUID()}`;
  const existing = await db.select({ id: usersTable.id }).from(usersTable).where(and(
    eq(usersTable.role, "system_administrator"), eq(usersTable.workspaceStatus, "active"), isNull(usersTable.closedAt),
    notInArray(usersTable.id, ["demo-investor", "demo-analyst", "demo-admin"]),
  ));
  if (existing.length) { t.skip("Requires no pre-existing normal administrators; never changes existing accounts."); return; }
  try {
    await db.insert(usersTable).values({
      id, username: id, email: `${id}@verification.invalid`, displayName: "Temporary administrator verification", role: "system_administrator",
    });
    assert.equal((await updateRole(id, "investment_analyst", "demo-admin")).blockedLastAdmin, true);
    assert.equal((await updateWorkspaceStatus(id, "suspended", "demo-admin")).blockedLastAdmin, true);
    assert.equal(await closeAccount(id), "last-admin");
    const [unchanged] = await db.select().from(usersTable).where(eq(usersTable.id, id));
    assert.equal(unchanged.role, "system_administrator");
    assert.equal(unchanged.workspaceStatus, "active");
    assert.equal((await db.select().from(adminUserAuditTable).where(eq(adminUserAuditTable.affectedUserId, id))).length, 0);
  } finally {
    await db.delete(adminUserAuditTable).where(eq(adminUserAuditTable.affectedUserId, id));
    await db.delete(usersTable).where(eq(usersTable.id, id));
  }
});

test("production ignores development demo cookies", { skip: !enabled }, async () => {
  const previous = process.env.NODE_ENV;
  const previousFlag = process.env.CLASSROOM_DEMO_ENABLED;
  try {
    process.env.NODE_ENV = "production";
    delete process.env.CLASSROOM_DEMO_ENABLED;
    for (const cookie of ["individual_investor", "investment_analyst", "system_administrator", "arbitrary-cookie"]) {
      const result = await checkMiddleware(authenticatedRequest(null, cookie));
      assert.equal(result.status, 401);
      assert.equal(result.nextCalled, false);
    }
  } finally {
    process.env.NODE_ENV = previous;
    if (previousFlag === undefined) delete process.env.CLASSROOM_DEMO_ENABLED;
    else process.env.CLASSROOM_DEMO_ENABLED = previousFlag;
  }
});

test("production disables demo-entry and demo-exit routes", { skip: !enabled }, async () => {
  const previous = process.env.NODE_ENV;
  const previousFlag = process.env.CLASSROOM_DEMO_ENABLED;
  try {
    process.env.NODE_ENV = "production";
    process.env.CLASSROOM_DEMO_ENABLED = "false";
    for (const path of ["/auth/demo-role", "/auth/demo-exit"]) {
      let status = 200;
      const body = await new Promise<unknown>((resolve, reject) => {
        const req = { method: "POST", url: path, headers: {} } as Request;
        const res = {
          status(value: number) { status = value; return this; },
          json(value: unknown) { resolve(value); return this; },
        } as unknown as Response;
        authRouter(req, res, error => reject(error ?? new Error("Demo route was not disabled")));
      });
      assert.equal(status, 404);
      assert.deepEqual(body, { error: "Not found." });
    }
  } finally {
    process.env.NODE_ENV = previous;
    if (previousFlag === undefined) delete process.env.CLASSROOM_DEMO_ENABLED;
    else process.env.CLASSROOM_DEMO_ENABLED = previousFlag;
  }
});

test("the classroom flag alone controls demo authorization in every environment", { skip: !enabled }, async () => {
  const previous = process.env.NODE_ENV;
  const previousFlag = process.env.CLASSROOM_DEMO_ENABLED;
  try {
    for (const environment of ["development", "production"]) {
      process.env.NODE_ENV = environment;
      for (const value of [undefined, "false", "TRUE", "1", "true"]) {
        if (value === undefined) delete process.env.CLASSROOM_DEMO_ENABLED;
        else process.env.CLASSROOM_DEMO_ENABLED = value;
        assert.equal(isDemoAccessEnabled(), value === "true");
        for (const [role, id] of [
          ["individual_investor", "demo-investor"],
          ["investment_analyst", "demo-analyst"],
          ["system_administrator", "demo-admin"],
        ]) {
          const req = authenticatedRequest(null, role);
          const result = await checkMiddleware(req);
          assert.equal(result.nextCalled, value === "true");
          if (value === "true") assert.equal((await getActiveUser(req))?.user.id, id);
          else assert.equal(result.status, 401);
        }
      }
    }
  } finally {
    process.env.NODE_ENV = previous;
    if (previousFlag === undefined) delete process.env.CLASSROOM_DEMO_ENABLED;
    else process.env.CLASSROOM_DEMO_ENABLED = previousFlag;
  }
});

test("first sign-up without explicit bootstrap stays an investor", { skip: !enabled }, async () => {
  const id = `verification-production-${randomUUID()}`;
  const previous = process.env.NODE_ENV;
  const previousFlag = process.env.CLASSROOM_DEMO_ENABLED;
  try {
    const existing = await db.select({ id: usersTable.id }).from(usersTable)
      .where(notInArray(usersTable.id, [...demoFixtureUserIds]));
    process.env.NODE_ENV = "production";
    process.env.CLASSROOM_DEMO_ENABLED = "true";
    const profile = await getActiveUser(authenticatedRequest(id));
    assert.equal(profile?.user.id, id);
    assert.equal(profile?.demoPersona, false);
    assert.equal(profile?.user.role, "individual_investor");
  } finally {
    process.env.NODE_ENV = previous;
    if (previousFlag === undefined) delete process.env.CLASSROOM_DEMO_ENABLED;
    else process.env.CLASSROOM_DEMO_ENABLED = previousFlag;
    await db.delete(usersTable).where(eq(usersTable.id, id));
  }
});
