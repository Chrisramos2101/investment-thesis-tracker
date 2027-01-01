import test, { after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { eq, inArray } from "drizzle-orm";
import {
  db, pool, demoCoordinationPool, usersTable, investmentThesesTable,
  researchEvidenceTable, assumptionsTable, risksTable, thesisRevisionsTable, thesisPermissionsTable,
} from "@workspace/db";
import classroomRouter from "../routes/classroom";
import { requireAuth } from "../middlewares/requireAuth";
import { getClassroomRevision } from "./classroom-coordination";
import { resetClassroomData } from "./classroom-reset";
import { microsoftDemoReasoning } from "./microsoft-demo";

const enabled = process.env.NODE_ENV === "test";
const seededIds = ["demo-thesis-msft", "demo-thesis-nvda", "demo-thesis-cost"];

after(async () => { await Promise.all([pool.end(), demoCoordinationPool.end()]); });

test("classroom reset: permissions, exact restoration, real-data isolation, rollback and concurrency",
  { skip: !enabled }, async () => {
  const originalFlag = process.env.CLASSROOM_DEMO_ENABLED;
  const originalNodeEnv = process.env.NODE_ENV;
  process.env.CLASSROOM_DEMO_ENABLED = "true";
  const suffix = randomUUID();
  const realId = `verification-reset-real-${suffix}`;
  const realThesis = `verification-reset-private-${suffix}`;
  const extraId = `verification-reset-collision-${suffix}`;
  let releaseWriter: (() => void) | undefined;
  let writerStarted: (() => void) | undefined;
  const waitForWriter = new Promise<void>(resolve => { writerStarted = resolve; });
  const writerCanFinish = new Promise<void>(resolve => { releaseWriter = resolve; });
  const app = express();
  app.use(express.json());
  // Test-only provider claims, matching Clerk's middleware contract. Never
  // shipped as an app authentication bypass.
  app.use((req, _res, next) => {
    const userId = req.get("x-test-user") ?? null;
    (req as unknown as { auth: unknown }).auth = Object.assign(() => ({
      userId, sessionClaims: userId ? { sub: userId, userId } : null,
      tokenType: "session_token", isAuthenticated: !!userId,
    }), { [Symbol.for("@clerk/express.auth")]: true });
    req.signedCookies = { "tt-classic-role": req.get("x-test-role") };
    req.log = { error() {}, warn() {}, info() {} } as unknown as typeof req.log;
    next();
  });
  app.use("/api", classroomRouter);
  app.post("/api/guarded", requireAuth, async (req, res) => {
    if (req.body?.wait) {
      writerStarted!();
      await writerCanFinish;
      await db.update(investmentThesesTable).set({ title: "In-flight classroom edit" })
        .where(eq(investmentThesesTable.id, "demo-thesis-msft"));
    }
    res.status(204).end();
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api`;
  const post = (path: string, role?: string, revision?: string, body?: object, user?: string) =>
    fetch(`${base}${path}`, { method: "POST", headers: {
      ...(role ? { "x-test-role": role } : {}), ...(user ? { "x-test-user": user } : {}),
      ...(revision ? { "X-Classroom-Revision": revision } : {}), "content-type": "application/json",
    }, body: JSON.stringify(body ?? {}) });
  const baseline = async () => ({
    theses: (await db.select().from(investmentThesesTable).where(inArray(investmentThesesTable.id, seededIds)))
      .map(({ id, ownerUserId, title, investmentName, reasoning, status }) => ({ id, ownerUserId, title, investmentName, reasoning, status })).sort((a, b) => a.id.localeCompare(b.id)),
    assumptions: (await db.select().from(assumptionsTable).where(inArray(assumptionsTable.thesisId, seededIds)))
      .map(({ id, description, status }) => ({ id, description, status })).sort((a, b) => a.id.localeCompare(b.id)),
    risks: (await db.select().from(risksTable).where(inArray(risksTable.thesisId, seededIds)))
      .map(({ id, description, severity, mitigation }) => ({ id, description, severity, mitigation })).sort((a, b) => a.id.localeCompare(b.id)),
    evidence: (await db.select().from(researchEvidenceTable).where(inArray(researchEvidenceTable.thesisId, seededIds)))
      .sort((a, b) => a.id.localeCompare(b.id)),
    permissions: (await db.select().from(thesisPermissionsTable).where(inArray(thesisPermissionsTable.thesisId, seededIds)))
      .map(({ thesisId, collaboratorUserId, accessLevel, revokedAt }) => ({ thesisId, collaboratorUserId, accessLevel, revokedAt })).sort((a, b) => a.thesisId.localeCompare(b.thesisId)),
    revisions: (await db.select().from(thesisRevisionsTable).where(inArray(thesisRevisionsTable.thesisId, seededIds)))
      .map(({ id, thesisId, changedByUserId, changedByName, changeSummary }) => ({ id, thesisId, changedByUserId, changedByName, changeSummary })).sort((a, b) => a.id.localeCompare(b.id)),
  });
  try {
    assert.equal((await post("/classroom/reset")).status, 401);
    for (const role of ["individual_investor", "investment_analyst"]) {
      assert.equal((await post("/classroom/reset", role)).status, 403);
    }
    await resetClassroomData("demo-admin");
    const expected = await baseline();
    assert.equal(expected.theses.length, 3);
    assert.equal(expected.theses.filter(t => t.status === "active").length, 2);
    assert.equal(expected.theses.filter(t => t.status === "under_review").length, 1);
    assert.equal(expected.theses.find(t => t.id === "demo-thesis-msft")?.reasoning, microsoftDemoReasoning);
    assert.equal(expected.assumptions.length, 9);
    assert.equal(expected.risks.length, 9);
    assert.ok(expected.risks.every(r => r.severity === "medium" && r.mitigation.length > 20));
    assert.equal(expected.evidence.length, 4);
    assert.deepEqual(expected.permissions.map(p => [p.thesisId, p.accessLevel]), [
      ["demo-thesis-cost", "contribute"], ["demo-thesis-msft", "view"], ["demo-thesis-nvda", "view"],
    ]);
    await db.insert(usersTable).values({
      id: realId, username: realId, email: `${realId}@example.invalid`,
      displayName: "Reset verification account", role: "system_administrator",
    });
    await db.insert(investmentThesesTable).values({
      id: realThesis, ownerUserId: realId, title: "Private non-classroom record",
      reasoning: "Must remain unchanged", investmentName: "Private", status: "active",
    });
    const [realBefore] = await db.select().from(usersTable).where(eq(usersTable.id, realId));
    const [privateBefore] = await db.select().from(investmentThesesTable).where(eq(investmentThesesTable.id, realThesis));
    const temporaryThesis = `verification-reset-thesis-${suffix}`;
    await db.insert(investmentThesesTable).values({
      id: temporaryThesis, ownerUserId: "demo-investor", title: "Temporary classroom thesis",
      reasoning: "Temporary", investmentName: "Test", status: "active",
    });
    await db.insert(researchEvidenceTable).values({
      id: `verification-reset-evidence-${suffix}`, thesisId: "demo-thesis-msft",
      addedByUserId: "demo-investor", addedByName: "Clara Morgan",
      sourceType: "Other", title: "Temporary evidence", summary: "Remove during classroom reset",
    });
    await db.insert(assumptionsTable).values({
      id: `verification-reset-assumption-${suffix}`, thesisId: "demo-thesis-msft",
      description: "Temporary assumption", status: "active",
    });
    await db.insert(risksTable).values({
      id: `verification-reset-risk-${suffix}`, thesisId: "demo-thesis-msft",
      description: "Temporary risk", severity: "high", mitigation: "Temporary mitigation",
    });
    await db.insert(thesisRevisionsTable).values({
      id: `verification-reset-revision-${suffix}`, thesisId: "demo-thesis-msft",
      changedByUserId: "demo-investor", changedByName: "Clara Morgan", changeSummary: "Temporary revision",
    });
    await db.update(thesisPermissionsTable).set({ accessLevel: "contribute" })
      .where(eq(thesisPermissionsTable.thesisId, "demo-thesis-msft"));
    await db.update(investmentThesesTable).set({ status: "archived", reasoning: "Changed classroom reasoning" })
      .where(eq(investmentThesesTable.id, "demo-thesis-nvda"));
    await db.update(usersTable).set({ role: "investment_analyst", workspaceStatus: "suspended" })
      .where(eq(usersTable.id, "demo-management-jordan"));
    const oldRevision = await getClassroomRevision();
    process.env.NODE_ENV = "production";
    const restored = await post("/classroom/reset", "system_administrator");
    process.env.NODE_ENV = originalNodeEnv;
    assert.equal(restored.status, 200, await restored.clone().text());
    assert.deepEqual(await restored.json(), { message: "Classroom demo restored to its original state." });
    assert.notEqual(restored.headers.get("X-Classroom-Revision"), oldRevision);
    assert.deepEqual(await baseline(), expected);
    assert.equal((await db.select().from(investmentThesesTable).where(eq(investmentThesesTable.id, temporaryThesis))).length, 0);
    assert.deepEqual((await db.select().from(usersTable).where(eq(usersTable.id, realId)))[0], realBefore);
    assert.deepEqual((await db.select().from(investmentThesesTable).where(eq(investmentThesesTable.id, realThesis)))[0], privateBefore);
    const accounts = await db.select().from(usersTable).where(inArray(usersTable.id, [
      "demo-investor", "demo-analyst", "demo-admin", "demo-management-jordan", "demo-management-avery",
    ]));
    assert.equal(accounts.length, 5);
    assert.ok(accounts.every(a => a.workspaceStatus === "active" && !a.closedAt));
    assert.equal(accounts.find(a => a.id === "demo-management-jordan")?.role, "individual_investor");
    assert.equal(accounts.find(a => a.id === "demo-management-avery")?.role, "investment_analyst");

    assert.equal((await post("/guarded", "individual_investor", oldRevision)).status, 409);
    const currentRevision = await getClassroomRevision();
    assert.equal((await post("/guarded", "individual_investor", currentRevision)).status, 204);
    const writing = post("/guarded", "individual_investor", currentRevision, { wait: true });
    await waitForWriter;
    let resetFinished = false;
    const resetting = post("/classroom/reset", "system_administrator").then(r => { resetFinished = true; return r; });
    await new Promise(resolve => setTimeout(resolve, 75));
    assert.equal(resetFinished, false, "Reset must wait for an active writer");
    releaseWriter!();
    assert.equal((await writing).status, 204);
    assert.equal((await resetting).status, 200);
    assert.deepEqual(await baseline(), expected, "The restored baseline wins over an in-flight edit");

    // Fail after the DELETE, during account restoration, to prove rollback.
    await db.update(usersTable).set({ username: `changed-jordan-${suffix}` })
      .where(eq(usersTable.id, "demo-management-jordan"));
    await db.insert(usersTable).values({
      id: extraId, username: "demo.management.jordan", email: `${extraId}@example.invalid`,
      displayName: "Unique-key rollback probe", role: "individual_investor",
    });
    await db.update(investmentThesesTable).set({ title: "Rollback must preserve this edit" })
      .where(eq(investmentThesesTable.id, "demo-thesis-msft"));
    const beforeFailure = await baseline();
    assert.equal((await post("/classroom/reset", "system_administrator")).status, 503);
    assert.deepEqual(await baseline(), beforeFailure, "No partial reset may commit");
    await db.delete(usersTable).where(eq(usersTable.id, extraId));
    assert.equal((await post("/classroom/reset", "system_administrator")).status, 200);
    assert.deepEqual(await baseline(), expected);
    assert.equal((await post("/classroom/reset/", "system_administrator")).status, 200);

    process.env.CLASSROOM_DEMO_ENABLED = "false";
    assert.equal((await post("/classroom/reset", undefined, undefined, undefined, realId)).status, 404);
    assert.equal((await post("/classroom/reset", "system_administrator")).status, 401);
  } finally {
    process.env.NODE_ENV = originalNodeEnv;
    releaseWriter?.();
    process.env.CLASSROOM_DEMO_ENABLED = "true";
    await db.delete(usersTable).where(inArray(usersTable.id, [realId, extraId]));
    await resetClassroomData("demo-admin");
    if (originalFlag === undefined) delete process.env.CLASSROOM_DEMO_ENABLED;
    else process.env.CLASSROOM_DEMO_ENABLED = originalFlag;
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
