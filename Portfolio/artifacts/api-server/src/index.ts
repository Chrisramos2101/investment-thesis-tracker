import app from "./app";
import { logger } from "./lib/logger";
import { seedDemoData } from "./lib/seed";
import { runRetentionCleanup, scheduleRetentionCleanup } from "./lib/retention";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function start(): Promise<void> {
  await seedDemoData();
  await runRetentionCleanup();
  scheduleRetentionCleanup();
  app.listen(port, "0.0.0.0", (err) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }
    logger.info({ host: "0.0.0.0", port }, "Server listening");
  });
}

void start().catch((err: unknown) => {
  logger.error({ err }, "Server startup failed");
  process.exit(1);
});
