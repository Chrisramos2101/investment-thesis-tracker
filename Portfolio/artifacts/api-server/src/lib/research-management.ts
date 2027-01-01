import { randomUUID } from "node:crypto";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { db, researchEvidenceTable } from "@workspace/db";
import { recordThesisActivity } from "./thesis-management";

export type ResearchInput = {
  sourceType: string;
  title: string;
  sourceUrl?: string | null;
  summary: string;
};

export async function listResearch(thesisId: string) {
  return db
    .select()
    .from(researchEvidenceTable)
    .where(eq(researchEvidenceTable.thesisId, thesisId))
    .orderBy(desc(researchEvidenceTable.dateAdded));
}

export async function addResearch(
  thesisId: string,
  actorId: string,
  actorName: string,
  input: ResearchInput,
) {
  return db.transaction(async (tx) => {
  const [evidence] = await tx
    .insert(researchEvidenceTable)
    .values({
      id: randomUUID(),
      thesisId,
      addedByUserId: actorId,
      addedByName: actorName,
      sourceType: input.sourceType.trim(),
      title: input.title.trim(),
      sourceUrl: input.sourceUrl?.trim() || null,
      summary: input.summary.trim(),
    })
    .returning();
  await recordThesisActivity(tx, thesisId, actorId, actorName, `Added research evidence: ${evidence.title}.`);
  return evidence;
  });
}

export async function countsForThesisIds(thesisIds: string[]) {
  if (!thesisIds.length) return new Map<string, number>();
  const rows = await db
    .select({
      thesisId: researchEvidenceTable.thesisId,
      count: sql<number>`count(*)::int`,
    })
    .from(researchEvidenceTable)
    .where(inArray(researchEvidenceTable.thesisId, thesisIds))
    .groupBy(researchEvidenceTable.thesisId);
  return new Map(rows.map((row) => [row.thesisId, row.count]));
}
