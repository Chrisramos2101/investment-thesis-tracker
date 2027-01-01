import type { Request, Response, NextFunction } from "express";
import { adminUserAuditTable, db, demoCoordinationPool } from "@workspace/db";
import { desc, eq } from "drizzle-orm";
import { isDemoAccessEnabled } from "./demo-config";

export const classroomLock = 31847301;
export const classroomRevisionHeader = "X-Classroom-Revision";
const guardedRequests = new WeakSet<Request>();

export async function getClassroomRevision(): Promise<string> {
  const [event] = await db.select({ id: adminUserAuditTable.id })
    .from(adminUserAuditTable)
    .where(eq(adminUserAuditTable.action, "classroom_reset"))
    .orderBy(desc(adminUserAuditTable.occurredAt), desc(adminUserAuditTable.id)).limit(1);
  return event?.id ?? "original";
}

/** Coordinate writes across API instances, before route-level authorization. */
export async function guardClassroomWrite(
  req: Request, res: Response, next: NextFunction, demoPersona: boolean,
): Promise<void> {
  if (!isDemoAccessEnabled() || ["GET", "HEAD", "OPTIONS"].includes(req.method ?? "GET")
    || /^\/classroom\/reset\/?$/i.test(req.path) || guardedRequests.has(req)) {
    next();
    return;
  }
  guardedRequests.add(req);
  if (process.env.TT_PORTFOLIO === "true") {
    // Each session has a private connection and serialized request queue.
    if (req.get(classroomRevisionHeader) !== await getClassroomRevision()) {
      res.status(409).json({error:"Refresh after resetting your demo.",code:"CLASSROOM_RESET"});
      return;
    }
    next();
    return;
  }
  const connection = await demoCoordinationPool.connect();
  let released = false;
  const release = async () => {
    if (released) return;
    released = true;
    try {
      await connection.query("SELECT pg_advisory_unlock_shared($1)", [classroomLock]);
      connection.release();
    } catch {
      // Destroy a connection if unlocking fails; never pool a held session lock.
      connection.release(true);
    }
  };
  try {
    await connection.query("SET statement_timeout = '10000ms'");
    await connection.query("SELECT pg_advisory_lock_shared($1)", [classroomLock]);
    if (res.destroyed) { await release(); return; }
    res.once("finish", () => { void release(); });
    res.once("close", () => { void release(); });
    const revision = await getClassroomRevision();
    if (res.destroyed) { await release(); return; }
    if (demoPersona && req.get(classroomRevisionHeader) !== revision) {
      res.status(409).json({
        error: "The classroom workspace was restored. Refresh before making further changes.",
        code: "CLASSROOM_RESET",
      });
      await release();
      return;
    }
    next();
  } catch (error) {
    await release();
    req.log.error({ err: error }, "Classroom write coordination failed");
    res.status(503).json({ error: "The classroom workspace is busy. Please try again." });
  }
}
