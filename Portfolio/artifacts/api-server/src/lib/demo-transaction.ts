import type { db } from "@workspace/db";

export type DemoTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
