import {
  and,
  eq,
  inArray,
  isNotNull,
  isNull,
  lte,
} from "drizzle-orm";
import { randomUUID } from "node:crypto";
import {
  db,
  investmentThesesTable,
  researchEvidenceTable,
  thesisPermissionsTable,
  thesisRevisionsTable,
  usersTable,
} from "@workspace/db";
import { logger } from "./logger";

const RETENTION_MS = 365 * 24 * 60 * 60 * 1000;
const ANONYMIZED_AUTHOR = "Former member";
const CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;

export async function runRetentionCleanup(now = new Date()): Promise<{
  usersAnonymized: number;
  thesesDeleted: number;
}> {
  const cutoff = new Date(now.getTime() - RETENTION_MS);
  return db.transaction(async (tx) => {
    const heldTheses = await tx
      .select({
        id: investmentThesesTable.id,
        ownerUserId: investmentThesesTable.ownerUserId,
      })
      .from(investmentThesesTable)
      .where(eq(investmentThesesTable.retentionHold, true));
    const heldThesisIds = heldTheses.map((thesis) => thesis.id);
    const heldOwnerIds = new Set(heldTheses.map((thesis) => thesis.ownerUserId));
    if (heldThesisIds.length) {
      const heldRevisionAuthors = await tx
        .select({ userId: thesisRevisionsTable.changedByUserId })
        .from(thesisRevisionsTable)
        .where(inArray(thesisRevisionsTable.thesisId, heldThesisIds));
      const heldEvidenceAuthors = await tx
        .select({ userId: researchEvidenceTable.addedByUserId })
        .from(researchEvidenceTable)
        .where(inArray(researchEvidenceTable.thesisId, heldThesisIds));
      for (const author of [...heldRevisionAuthors, ...heldEvidenceAuthors]) {
        if (author.userId) heldOwnerIds.add(author.userId);
      }
    }
    const expiredUsers = await tx
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(
        and(
          isNotNull(usersTable.closedAt),
          lte(usersTable.closedAt, cutoff),
          isNull(usersTable.anonymizedAt),
          eq(usersTable.retentionHold, false),
        ),
      );
    const expiredUserIds = expiredUsers
      .map((user) => user.id)
      .filter((id) => !heldOwnerIds.has(id));

    if (expiredUserIds.length) {
      await tx
        .update(thesisRevisionsTable)
        .set({ changedByUserId: null, changedByName: ANONYMIZED_AUTHOR })
        .where(inArray(thesisRevisionsTable.changedByUserId, expiredUserIds));

      await tx
        .delete(researchEvidenceTable)
        .where(inArray(researchEvidenceTable.addedByUserId, expiredUserIds));
      await tx
        .delete(thesisPermissionsTable)
        .where(inArray(thesisPermissionsTable.collaboratorUserId, expiredUserIds));
      for (const id of expiredUserIds) {
        await tx
          .update(usersTable)
          .set({
            username: `closed-${randomUUID()}`,
            email: `closed-${randomUUID()}@closed.invalid`,
            displayName: "Closed account",
            role: "individual_investor",
            anonymizedAt: now,
          })
          .where(eq(usersTable.id, id));
      }
    }

    const expiredTheses = await tx
      .select({ id: investmentThesesTable.id })
      .from(investmentThesesTable)
      .innerJoin(usersTable, eq(usersTable.id, investmentThesesTable.ownerUserId))
      .where(
        and(
          isNotNull(investmentThesesTable.deletedAt),
          lte(investmentThesesTable.deletedAt, cutoff),
          eq(investmentThesesTable.retentionHold, false),
          eq(usersTable.retentionHold, false),
        ),
      );
    if (expiredTheses.length) {
      await tx
        .delete(investmentThesesTable)
        .where(inArray(investmentThesesTable.id, expiredTheses.map((row) => row.id)));
    }

    return {
      usersAnonymized: expiredUserIds.length,
      thesesDeleted: expiredTheses.length,
    };
  });
}

export function scheduleRetentionCleanup(): NodeJS.Timeout {
  const timer = setInterval(() => {
    void runRetentionCleanup().catch((err: unknown) => {
      logger.error({ err }, "Scheduled data-retention cleanup failed");
    });
  }, CLEANUP_INTERVAL_MS);
  timer.unref();
  return timer;
}
