import test, { after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db, pool, demoCoordinationPool, investmentThesesTable, usersTable } from "@workspace/db";

// Opt-in against the running development API. Only the unique temporary thesis is modified.
const enabled = process.env.NODE_ENV === "test" && !!process.env.TT_TEST_PORT;
const base = `http://127.0.0.1:${Number(process.env.TT_TEST_PORT)}/api`;
type Detail = {
  id: string; ownerId: string; reasoning: string; status: string; accessLevel: string | null;
  assumptions: { id: string; description: string }[];
  risks: { id: string; description: string; severity: string; mitigation: string }[];
  research: { title: string; addedByUserId: string; addedByName: string; sourceUrl: string | null }[];
  revisions: { id: string }[];
};
after(async () => { await Promise.all([pool.end(), demoCoordinationPool.end()]); });

async function request<T = unknown>(cookie: string, method: string, path: string, data?: unknown, expected = 200): Promise<T> {
  // Match the real client's reset-staleness contract; do not bypass the guard.
  let revision: string | null = null;
  if (cookie && !["GET", "HEAD"].includes(method)) {
    const session = await fetch(base + "/auth/me", {
      headers: { Cookie: cookie }, signal: AbortSignal.timeout(10_000),
    });
    revision = session.headers.get("X-Classroom-Revision");
  }
  const response = await fetch(base + path, {
    method, headers: {
      Cookie: cookie, ...(data ? { "Content-Type": "application/json" } : {}),
      ...(revision ? { "X-Classroom-Revision": revision } : {}),
    },
    body: data ? JSON.stringify(data) : undefined, signal: AbortSignal.timeout(10_000),
  });
  assert.equal(response.status, expected, `${method} ${path}`);
  return response.status === 204 ? undefined as T : await response.json() as T;
}
async function login(role: string) {
  const response = await fetch(base + "/auth/demo-role", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role }),
    signal: AbortSignal.timeout(10_000),
  });
  assert.equal(response.status, 200);
  return response.headers.getSetCookie().map(cookie => cookie.split(";")[0]).join("; ");
}

test("owner edits, View, research-only Contribute, revocation and administrator privacy remain server-enforced", { skip: !enabled }, async () => {
  const title = `permission-regression-${randomUUID()}`;
  const owner = await login("individual_investor");
  const analyst = await login("investment_analyst");
  const admin = await login("system_administrator");
  let thesisId: string | undefined;
  try {
    const created = await request<{ id: string }>(owner, "POST", "/theses", {
      title, investmentName: "Temporary authorization test", reasoning: "Initial reasoning", status: "under_review",
      assumptions: [{ description: "Initial assumption", status: "active" }],
      risks: [{ description: "Initial risk", severity: "low", mitigation: "Initial watch" }],
    }, 201);
    thesisId = created.id;
    const path = `/theses/${created.id}`;
    let detail = await request<Detail>(owner, "GET", path);
    assert.equal(detail.ownerId, "demo-investor");
    const assumption = detail.assumptions[0]!.id;
    const risk = detail.risks[0]!.id;
    await request(owner, "PATCH", path, { reasoning: "Updated reasoning", status: "active" });
    await request(owner, "PATCH", `/assumptions/${assumption}`, { description: "Updated assumption" });
    await request(owner, "PATCH", `/risks/${risk}`, { description: "Updated risk", severity: "high", mitigation: "Updated watch" });
    detail = await request<Detail>(owner, "GET", path);
    assert.equal(detail.reasoning, "Updated reasoning");
    assert.equal(detail.status, "active");
    assert.equal(detail.assumptions[0]!.description, "Updated assumption");
    assert.equal(detail.risks[0]!.mitigation, "Updated watch");
    assert.equal(detail.risks[0]!.severity, "high");
    assert.ok(detail.revisions.length >= 4);

    const forbiddenWrites: [string, string, unknown?][] = [
      ["PATCH", path, { reasoning: "Forbidden reasoning" }],
      ["PATCH", path, { title: "Forbidden title" }],
      ["PATCH", path, { status: "archived" }],
      ["POST", `${path}/assumptions`, { description: "Forbidden", status: "active" }],
      ["PATCH", `/assumptions/${assumption}`, { description: "Forbidden" }],
      ["DELETE", `/assumptions/${assumption}`],
      ["POST", `${path}/risks`, { description: "Forbidden", severity: "low", mitigation: "Forbidden" }],
      ["PATCH", `/risks/${risk}`, { description: "Forbidden", severity: "low", mitigation: "Forbidden" }],
      ["DELETE", `/risks/${risk}`],
      ["PUT", `${path}/permissions/demo-analyst`, { accessLevel: "contribute" }],
      ["DELETE", `${path}/permissions/demo-analyst`],
    ];
    const evidence = { title: "Temporary analyst evidence", sourceType: "Article", summary: "Temporary evidence contribution" };
    await request(analyst, "GET", path, undefined, 404);
    for (const accessLevel of ["view", "contribute"]) {
      await request(owner, "PUT", `${path}/permissions/demo-analyst`, { accessLevel });
      const visible = await request<Detail>(analyst, "GET", path);
      assert.equal(visible.accessLevel, accessLevel);
      assert.equal(visible.reasoning, "Updated reasoning");
      assert.equal(visible.assumptions.length, 1);
      assert.equal(visible.risks.length, 1);
      assert.ok(visible.revisions.length >= 4);
      for (const [method, target, data] of forbiddenWrites) await request(analyst, method, target, data, 403);
      if (accessLevel === "view") {
        await request(analyst, "POST", `${path}/research`, evidence, 403);
      } else {
        await request(analyst, "POST", `${path}/research`, evidence, 201);
        const updated = await request<Detail>(owner, "GET", path);
        assert.equal(updated.research[0]!.addedByUserId, "demo-analyst");
        assert.equal(updated.research[0]!.addedByName, "Theo Grant");
        assert.equal(updated.research[0]!.sourceUrl, null);
        assert.equal(updated.revisions.length, visible.revisions.length + 1);
        for (const sourceUrl of [
          "javascript:alert(1)", "JaVaScRiPt:alert(1)", "java\tscript:alert(1)",
          " \n javascript:alert(1)", "data:text/html,test", "vbscript:msgbox(1)",
          "file:///etc/passwd", "ftp://example.com", "mailto:research@example.com",
        ]) {
          const invalid = await request<{ error: string }>(analyst, "POST", `${path}/research`,
            { ...evidence, sourceUrl }, 400);
          assert.match(invalid.error, /http:\/\/.*https:\/\//);
        }
        const afterRejected = await request<Detail>(owner, "GET", path);
        assert.equal(afterRejected.research.length, updated.research.length, "Unsafe URLs must never be stored");
        assert.equal(afterRejected.revisions.length, updated.revisions.length, "Rejected URLs must not create revisions");
        for (const sourceUrl of ["https://example.com", "http://example.com", ""]) {
          const added = await request<{ sourceUrl: string | null; addedByUserId: string }>(
            analyst, "POST", `${path}/research`, { ...evidence, sourceUrl }, 201,
          );
          assert.equal(added.sourceUrl, sourceUrl || null);
          assert.equal(added.addedByUserId, "demo-analyst");
        }
      }
    }
    for (const [method, target, data] of [
      ["GET", path], ["PATCH", path, { reasoning: "Forbidden" }],
      ["POST", `${path}/research`, evidence], ["GET", `${path}/permissions`],
      ["PUT", `${path}/permissions/demo-analyst`, { accessLevel: "view" }],
    ] as [string, string, unknown?][]) await request(admin, method, target, data, 404);
    await request(owner, "DELETE", `${path}/permissions/demo-analyst`, undefined, 204);
    await request(analyst, "GET", path, undefined, 404);
    await request(analyst, "POST", `${path}/research`, evidence, 404);
    await request("", "GET", path, undefined, 401);
    assert.equal((await request<Detail>(owner, "GET", path)).research.length, 4);
  } finally {
    await db.delete(investmentThesesTable).where(and(
      eq(investmentThesesTable.ownerUserId, "demo-investor"),
      thesisId ? eq(investmentThesesTable.id, thesisId) : eq(investmentThesesTable.title, title),
    ));
  }
});

test("all demo personas, dashboard requests, market history and demo exit use the managed API", { skip: !enabled }, async () => {
  for (const [role, id] of [
    ["individual_investor", "demo-investor"],
    ["investment_analyst", "demo-analyst"],
    ["system_administrator", "demo-admin"],
  ]) {
    const cookie = await login(role);
    const profile = await request<{ id: string; role: string }>(cookie, "GET", "/auth/me");
    assert.equal(profile.id, id);
    assert.equal(profile.role, role);
    await request(cookie, "GET", role === "system_administrator" ? "/users" : "/dashboard");
  }
  const investor = await login("individual_investor");
  for (const symbol of ["MSFT", "CRM", "NOW", "AMZN", "IBM"]) {
    const history = await request<{ symbol: string; provider: string; isMock: boolean }>(
      investor, "GET", `/market-data/${symbol}/history`,
    );
    assert.equal(history.symbol, symbol);
    assert.equal(history.provider, "Alpha Vantage");
    assert.equal(history.isMock, false);
  }
  const exit = await fetch(base + "/auth/demo-exit", {
    method: "POST", headers: { Cookie: investor }, signal: AbortSignal.timeout(10_000),
  });
  assert.equal(exit.status, 204);
  assert.ok(exit.headers.getSetCookie().some(cookie => {
    const expires = /Expires=([^;]+)/i.exec(cookie)?.[1];
    return cookie.startsWith("tt-classic-role=") && !!expires && Date.parse(expires) < Date.now();
  }), "Demo exit expires the signed role cookie");
  await request("", "GET", "/auth/me", undefined, 401);
});

test("classroom administration cannot expose or modify real accounts, fixed personas or extra sign-in personas", { skip: !enabled }, async () => {
  const id = `verification-classroom-${randomUUID()}`;
  const admin = await login("system_administrator");
  try {
    await db.insert(usersTable).values({
      id, username: id, email: `${id}@verification.invalid`, displayName: "Temporary normal account", role: "individual_investor",
    });
    const directory = await request<{ id: string }[]>(admin, "GET", "/users");
    assert.ok(!directory.some(user => user.id === id));
    for (const userId of ["demo-investor", "demo-analyst", "demo-admin"]) {
      await request(admin, "PATCH", `/users/${userId}/role`, { role: "individual_investor" }, 409);
      await request(admin, "PATCH", `/users/${userId}/workspace-access`, { workspaceStatus: "suspended" }, 409);
    }
    await request(admin, "PATCH", `/users/${id}/role`, { role: "system_administrator" }, 403);
    await request(admin, "PATCH", `/users/${id}/workspace-access`, { workspaceStatus: "suspended" }, 403);
    const [unchanged] = await db.select().from(usersTable).where(eq(usersTable.id, id));
    assert.equal(unchanged.role, "individual_investor");
    assert.equal(unchanged.workspaceStatus, "active");
    for (const role of ["demo-management-jordan", "demo-management-avery", "unknown"]) {
      await request("", "POST", "/auth/demo-role", { role }, 400);
    }
    await request("tt-classic-role=system_administrator", "GET", "/auth/me", undefined, 401);
    await request(admin, "DELETE", "/users/me", undefined, 403);
  } finally {
    await db.delete(usersTable).where(eq(usersTable.id, id));
  }
});
