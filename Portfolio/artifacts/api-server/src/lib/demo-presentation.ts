import { and, eq, sql } from "drizzle-orm";
import { db, investmentThesesTable, thesisRevisionsTable } from "@workspace/db";
import type { DemoTransaction } from "./demo-transaction";

/** Apply each approved presentation change once, without resetting later owner edits. */
export async function refineDemoPresentation(transaction?: DemoTransaction): Promise<void> {
  if (process.env.NODE_ENV === "production" && !transaction) return;
  const apply = async (tx: DemoTransaction) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(31847295)`);
    const refinements = [
      {
        id: "demo-thesis-msft",
        revisionId: "demo-revision-msft-ai-title",
        values: { title: "Microsoft’s AI advantage compounds through infrastructure and distribution" },
        summary: "Clarified the Microsoft thesis title to emphasize AI infrastructure and enterprise distribution.",
      },
      {
        id: "demo-thesis-nvda",
        revisionId: "demo-revision-crm-under-review",
        values: { status: "under_review" as const },
        summary: "Moved Salesforce to Under Review while assessing Agentforce adoption and measurable customer value.",
      },
    ];
    for (const refinement of refinements) {
      const [applied] = await tx.select({ id: thesisRevisionsTable.id }).from(thesisRevisionsTable)
        .where(eq(thesisRevisionsTable.id, refinement.revisionId)).limit(1);
      if (applied) continue;
      const [thesis] = await tx.select().from(investmentThesesTable)
        .where(eq(investmentThesesTable.id, refinement.id)).limit(1);
      if (!thesis || thesis.ownerUserId !== "demo-investor") throw new Error("Demo refinement requires original seeded ownership.");
      const changedAt = new Date();
      await tx.update(investmentThesesTable).set({ ...refinement.values, updatedAt: changedAt })
        .where(and(eq(investmentThesesTable.id, refinement.id), eq(investmentThesesTable.ownerUserId, "demo-investor")));
      await tx.insert(thesisRevisionsTable).values({
        id: refinement.revisionId, thesisId: refinement.id, changedByUserId: "demo-investor",
        changedByName: "Clara Morgan", changeSummary: refinement.summary, changedAt,
      });
    }
  };
  if (transaction) await apply(transaction);
  else await db.transaction(apply);
}
