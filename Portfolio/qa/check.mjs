import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
process.env.CLERK_TELEMETRY_DISABLED = "1";
const { Client } = createRequire(resolve("lib/db/package.json"))("pg");
const loader = "tsx";
const u = new URL(process.env.TEST_DATABASE_URL);
if (
  !["127.0.0.1", "localhost"].includes(u.hostname) ||
  u.pathname != "/postgres" ||
  u.search
)
  throw Error("Only a disposable loopback test cluster is supported");
const admin = new Client({ connectionString: u.href });
await admin.connect();
const name = "qa_" + randomBytes(12).toString("hex");
await admin.query("CREATE DATABASE " + name);
u.pathname = "/" + name;
Object.assign(process.env, {
  DATABASE_URL: u.href,
  NODE_ENV: "test",
  SESSION_SECRET: randomBytes(32).toString("hex"),
  CLASSROOM_DEMO_ENABLED: "true",
  LOG_LEVEL: "error",
});
for (const k of [
  "BOOTSTRAP_ADMIN_CLERK_ID",
  "TT_PORTFOLIO",
  "ALPHA_VANTAGE_API_KEY",
  "CLERK_SECRET_KEY",
  "CLERK_PUBLISHABLE_KEY",
])
  delete process.env[k];
async function run(files, extra = {}) {
  const p = spawn(
    process.execPath,
    [
      "--import",
      loader,
      "--test",
      "--test-concurrency=1",
      "--test-force-exit",
      ...files,
    ],
    { stdio: "inherit", env: { ...process.env, ...extra } },
  );
  const code = await new Promise((r) => p.on("exit", r));
  if (code !== 0) throw Error("Test suite failed");
}
try {
  const c = new Client({ connectionString: u.href });
  await c.connect();
  try {
    await c.query(readFileSync("lib/db/drizzle/0000_initial.sql", "utf8"));
  } finally {
    await c.end();
  }
  const api = "artifacts/api-server/src/";
  await import(loader);
  const { seedDemoData } =
    await import("../artifacts/api-server/src/lib/seed.ts");
  await seedDemoData();
  process.env.CLERK_PUBLISHABLE_KEY =
    "pk_test_" +
    Buffer.from("test-suite.clerk.accounts.dev$").toString("base64");
  process.env.CLERK_SECRET_KEY = "sk_test_" + randomBytes(24).toString("hex");
  process.env.ALPHA_VANTAGE_API_KEY = "offlinefixture";
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    if (u.hostname !== "www.alphavantage.co")
      throw Error("unexpected HTTP request");
    const row = {
      "1. open": "10",
      "2. high": "12",
      "3. low": "9",
      "4. close": "11",
      "5. volume": "40",
    };
    return Response.json({
      "Meta Data": { "2. Symbol": u.searchParams.get("symbol") },
      "Time Series (Daily)": { "2026-01-05": row, "2026-01-06": row },
    });
  };
  const { default: app } = await import("../artifacts/api-server/src/app.ts");
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  try {
    await run(
      [
        api + "lib/market-data.test.ts",
        "artifacts/thesis-tracker/src/components/research-source-link.test.ts",
        "artifacts/thesis-tracker/src/components/ticker.test.ts",
        api + "middlewares/requireAuth.integration.test.ts",
        api + "lib/classroom-reset.integration.test.ts",
        api + "routes/thesis-permissions.integration.test.ts",
        "qa/phase1.test.mjs",
      ],
      { TT_TEST_PORT: String(server.address().port) },
    );
  } finally {
    server.close();
    const { pool, demoCoordinationPool } =
      await import("../lib/db/src/index.ts");
    await Promise.all([pool.end(), demoCoordinationPool.end()]);
  }
  delete process.env.CLERK_SECRET_KEY;
  delete process.env.ALPHA_VANTAGE_API_KEY;
  delete process.env.CLERK_PUBLISHABLE_KEY;
  await run(["qa/visitors.test.mjs"], {
    TT_PORTFOLIO: "true",
    NODE_ENV: "production",
    PUBLIC_ORIGIN: "https://demo.invalid",
  });
} finally {
  await admin.query("DROP DATABASE " + name + " WITH (FORCE)");
  await admin.end();
}
