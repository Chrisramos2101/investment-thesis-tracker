import { randomUUID } from "node:crypto";
import {
  and,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  or,
  sql,
} from "drizzle-orm";
import {
  assumptionsTable,
  db,
  investmentThesesTable,
  risksTable,
  thesisRevisionsTable,
} from "@workspace/db";

export type ThesisStatus = "active" | "under_review" | "archived";
export type AssumptionStatus = "active" | "revised";
export type RiskSeverity = "low" | "medium" | "high";

export type ThesisInput = {
  title: string;
  investmentName: string;
  reasoning: string;
  status: ThesisStatus;
  assumptions: Array<{ description: string; status: AssumptionStatus }>;
  risks: Array<{
    description: string;
    severity: RiskSeverity;
    mitigation: string;
  }>;
};

export type ThesisUpdate = Partial<
  Pick<
    typeof investmentThesesTable.$inferSelect,
    "title" | "investmentName" | "reasoning" | "status"
  >
>;

export async function getThesisRecord(thesisId: string) {
  const rows = await db
    .select()
    .from(investmentThesesTable)
    .where(
      and(
        eq(investmentThesesTable.id, thesisId),
        isNull(investmentThesesTable.deletedAt),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function listThesesForUser(
  userId: string,
  sharedIds: string[],
  search?: string,
  status?: string,
) {
  const visibility = sharedIds.length
    ? or(
        eq(investmentThesesTable.ownerUserId, userId),
        inArray(investmentThesesTable.id, sharedIds),
      )
    : eq(investmentThesesTable.ownerUserId, userId);
  const filters = [
    isNull(investmentThesesTable.deletedAt),
    visibility,
  ];
  if (search?.trim()) {
    const term = `%${search.trim()}%`;
    filters.push(
      or(
        ilike(investmentThesesTable.title, term),
        ilike(investmentThesesTable.investmentName, term),
        ilike(investmentThesesTable.reasoning, term),
      )!,
    );
  }
  if (status) {
    filters.push(eq(investmentThesesTable.status, status));
  }

  return db
    .select()
    .from(investmentThesesTable)
    .where(and(...filters))
    .orderBy(desc(investmentThesesTable.updatedAt));
}

export async function listAssumptions(thesisId: string) {
  return db
    .select()
    .from(assumptionsTable)
    .where(eq(assumptionsTable.thesisId, thesisId))
    .orderBy(desc(assumptionsTable.createdAt));
}

export async function listRisks(thesisId: string) {
  return db
    .select()
    .from(risksTable)
    .where(eq(risksTable.thesisId, thesisId))
    .orderBy(desc(risksTable.createdAt));
}

export async function listRevisions(thesisId: string) {
  return db
    .select()
    .from(thesisRevisionsTable)
    .where(eq(thesisRevisionsTable.thesisId, thesisId))
    .orderBy(desc(thesisRevisionsTable.changedAt));
}

export async function recentRevisions(limit = 8) {
  return db
    .select({
      revision: thesisRevisionsTable,
      thesisTitle: investmentThesesTable.title,
    })
    .from(thesisRevisionsTable)
    .innerJoin(
      investmentThesesTable,
      eq(investmentThesesTable.id, thesisRevisionsTable.thesisId),
    )
    .where(isNull(investmentThesesTable.deletedAt))
    .orderBy(desc(thesisRevisionsTable.changedAt))
    .limit(limit);
}

export async function recentRevisionsForTheses(thesisIds: string[], limit = 8) {
  if (!thesisIds.length) return [];
  return db
    .select({
      revision: thesisRevisionsTable,
      thesisTitle: investmentThesesTable.title,
    })
    .from(thesisRevisionsTable)
    .innerJoin(
      investmentThesesTable,
      eq(investmentThesesTable.id, thesisRevisionsTable.thesisId),
    )
    .where(
      and(
        inArray(thesisRevisionsTable.thesisId, thesisIds),
        isNull(investmentThesesTable.deletedAt),
      ),
    )
    .orderBy(desc(thesisRevisionsTable.changedAt))
    .limit(limit);
}

export async function getAssumptionRecord(assumptionId: string) {
  const rows = await db
    .select()
    .from(assumptionsTable)
    .where(eq(assumptionsTable.id, assumptionId))
    .limit(1);
  return rows[0] ?? null;
}

export async function getRiskRecord(riskId: string) {
  const rows = await db
    .select()
    .from(risksTable)
    .where(eq(risksTable.id, riskId))
    .limit(1);
  return rows[0] ?? null;
}

async function writeRevision(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  thesisId: string,
  actorId: string,
  actorName: string,
  changeSummary: string,
) {
  await tx.insert(thesisRevisionsTable).values({
    id: randomUUID(),
    thesisId,
    changedByUserId: actorId,
    changedByName: actorName,
    changeSummary,
  });
}

export async function recordThesisActivity(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  thesisId: string,
  actorId: string,
  actorName: string,
  changeSummary: string,
) {
  await writeRevision(tx, thesisId, actorId, actorName, changeSummary);
  await tx.update(investmentThesesTable)
    .set({ updatedAt: new Date() })
    .where(eq(investmentThesesTable.id, thesisId));
}

export async function createThesis(
  input: ThesisInput,
  ownerUserId: string,
  ownerName: string,
) {
  const thesisId = randomUUID();
  return db.transaction(async (tx) => {
    const [thesis] = await tx
      .insert(investmentThesesTable)
      .values({
        id: thesisId,
        ownerUserId,
        title: input.title.trim(),
        investmentName: input.investmentName.trim(),
        reasoning: input.reasoning.trim(),
        status: input.status,
      })
      .returning();
    if (input.assumptions.length) {
      await tx.insert(assumptionsTable).values(
        input.assumptions.map((assumption) => ({
          id: randomUUID(),
          thesisId,
          description: assumption.description.trim(),
          status: assumption.status,
        })),
      );
    }
    if (input.risks.length) {
      await tx.insert(risksTable).values(
        input.risks.map((risk) => ({
          id: randomUUID(),
          thesisId,
          description: risk.description.trim(),
          severity: risk.severity,
          mitigation: risk.mitigation.trim(),
        })),
      );
    }
    await writeRevision(tx, thesisId, ownerUserId, ownerName, "Created the thesis");
    return thesis;
  });
}

export async function updateThesis(
  thesisId: string,
  input: ThesisUpdate,
  actorId: string,
  actorName: string,
) {
  const current = await getThesisRecord(thesisId);
  if (!current) return null;
  const fields = Object.entries(input).filter(([key, value]) => {
    if (value === undefined) return false;
    return current[key as keyof typeof current] !== value;
  });
  if (!fields.length) return current;

  const summary = `Updated ${fields
    .map(([key]) =>
      key === "investmentName"
        ? "investment name"
        : key,
    )
    .join(", ")}`;
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(investmentThesesTable)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(investmentThesesTable.id, thesisId))
      .returning();
    await writeRevision(tx, thesisId, actorId, actorName, summary);
    return updated;
  });
}

export async function createAssumption(
  thesisId: string,
  description: string,
  status: AssumptionStatus,
  actorId: string,
  actorName: string,
) {
  return db.transaction(async (tx) => {
    const [assumption] = await tx
      .insert(assumptionsTable)
      .values({ id: randomUUID(), thesisId, description: description.trim(), status })
      .returning();
    await tx
      .update(investmentThesesTable)
      .set({ updatedAt: new Date() })
      .where(eq(investmentThesesTable.id, thesisId));
    await writeRevision(tx, thesisId, actorId, actorName, "Added an assumption");
    return assumption;
  });
}

export async function updateAssumption(
  assumptionId: string,
  patch: Partial<{ description: string; status: AssumptionStatus }>,
  actorId: string,
  actorName: string,
) {
  const current = await getAssumptionRecord(assumptionId);
  if (!current) return null;
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(assumptionsTable)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(assumptionsTable.id, assumptionId))
      .returning();
    await tx
      .update(investmentThesesTable)
      .set({ updatedAt: new Date() })
      .where(eq(investmentThesesTable.id, current.thesisId));
    await writeRevision(tx, current.thesisId, actorId, actorName, "Updated an assumption");
    return updated;
  });
}

export async function deleteAssumption(
  assumptionId: string,
  actorId: string,
  actorName: string,
) {
  const current = await getAssumptionRecord(assumptionId);
  if (!current) return null;
  await db.transaction(async (tx) => {
    await tx.delete(assumptionsTable).where(eq(assumptionsTable.id, assumptionId));
    await tx
      .update(investmentThesesTable)
      .set({ updatedAt: new Date() })
      .where(eq(investmentThesesTable.id, current.thesisId));
    await writeRevision(tx, current.thesisId, actorId, actorName, "Removed an assumption");
  });
  return current;
}

export async function createRisk(
  thesisId: string,
  input: { description: string; severity: RiskSeverity; mitigation: string },
  actorId: string,
  actorName: string,
) {
  return db.transaction(async (tx) => {
    const [risk] = await tx
      .insert(risksTable)
      .values({
        id: randomUUID(),
        thesisId,
        description: input.description.trim(),
        severity: input.severity,
        mitigation: input.mitigation.trim(),
      })
      .returning();
    await tx
      .update(investmentThesesTable)
      .set({ updatedAt: new Date() })
      .where(eq(investmentThesesTable.id, thesisId));
    await writeRevision(tx, thesisId, actorId, actorName, "Added a risk");
    return risk;
  });
}

export async function updateRisk(
  riskId: string,
  patch: Partial<{ description: string; severity: RiskSeverity; mitigation: string }>,
  actorId: string,
  actorName: string,
) {
  const current = await getRiskRecord(riskId);
  if (!current) return null;
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(risksTable)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(risksTable.id, riskId))
      .returning();
    await tx
      .update(investmentThesesTable)
      .set({ updatedAt: new Date() })
      .where(eq(investmentThesesTable.id, current.thesisId));
    await writeRevision(tx, current.thesisId, actorId, actorName, "Updated a risk");
    return updated;
  });
}

export async function deleteRisk(riskId: string, actorId: string, actorName: string) {
  const current = await getRiskRecord(riskId);
  if (!current) return null;
  await db.transaction(async (tx) => {
    await tx.delete(risksTable).where(eq(risksTable.id, riskId));
    await tx
      .update(investmentThesesTable)
      .set({ updatedAt: new Date() })
      .where(eq(investmentThesesTable.id, current.thesisId));
    await writeRevision(tx, current.thesisId, actorId, actorName, "Removed a risk");
  });
  return current;
}

export async function countsForThesisIds(thesisIds: string[]) {
  if (!thesisIds.length) return { assumptions: new Map(), risks: new Map() };
  const assumptions = await db
      .select({
        thesisId: assumptionsTable.thesisId,
        count: sql<number>`count(*)::int`,
      })
      .from(assumptionsTable)
      .where(inArray(assumptionsTable.thesisId, thesisIds))
      .groupBy(assumptionsTable.thesisId);
  const risks = await db
      .select({
        thesisId: risksTable.thesisId,
        count: sql<number>`count(*)::int`,
      })
      .from(risksTable)
      .where(inArray(risksTable.thesisId, thesisIds))
      .groupBy(risksTable.thesisId);
  return {
    assumptions: new Map(assumptions.map((row) => [row.thesisId, row.count])),
    risks: new Map(risks.map((row) => [row.thesisId, row.count])),
  };
}

export async function countVisibleTheses(thesisIds: string[]) {
  if (!thesisIds.length) return new Map<string, number>();
  const rows = await db
    .select({
      status: investmentThesesTable.status,
      count: sql<number>`count(*)::int`,
    })
    .from(investmentThesesTable)
    .where(
      and(
        inArray(investmentThesesTable.id, thesisIds),
        isNull(investmentThesesTable.deletedAt),
      ),
    )
    .groupBy(investmentThesesTable.status);
  return new Map(rows.map((row) => [row.status, row.count]));
}
