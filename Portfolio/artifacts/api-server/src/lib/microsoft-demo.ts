import { and, eq, sql } from "drizzle-orm";
import { db, investmentThesesTable, assumptionsTable, risksTable, researchEvidenceTable, thesisRevisionsTable } from "@workspace/db";
import type { DemoTransaction } from "./demo-transaction";

export const microsoftDemoReasoning = "Microsoft’s durable advantage is not a single product. It is the habit of customers returning to a connected ecosystem of cloud infrastructure, productivity software, enterprise applications, security, data, and AI tools. As AI becomes embedded across those products, Microsoft can deepen customer relationships while expanding the value delivered through its existing distribution.\n\nThe thesis depends on Microsoft continuing to turn AI investment into useful enterprise products and recurring customer value rather than relying on AI spending alone.";
export const microsoftArticle = {
  title: "3M and Microsoft announce strategic partnership to advance AI data center infrastructure and enterprise transformation",
  sourceUrl: "https://news.microsoft.com/source/2026/07/15/3m-and-microsoft-announce-strategic-partnership-to-advance-ai-data-center-infrastructure-and-enterprise-transformation/",
  summary: "Microsoft and 3M announced a strategic partnership focused on AI data-center infrastructure and enterprise transformation. Microsoft will become the first announced hyperscale cloud provider to deploy 3M Expanded Beam Optical technology in Azure data centers, while 3M will use Microsoft AI and digital platforms across several business functions.\n\nThis evidence supports the thesis in two ways: Microsoft continues investing in the physical infrastructure required to scale cloud and AI workloads, while a large enterprise customer is also adopting Microsoft’s AI and digital ecosystem for operational transformation. Together, those developments support the idea that Microsoft’s advantage comes from combining infrastructure, enterprise distribution, and integrated AI capabilities rather than depending on a single product.",
};
const date = (day: string) => new Date(`${day}T12:00:00Z`);
const thesisId = "demo-thesis-msft";
const refreshId = "demo-revision-msft-refresh-2026";

/** One-time development fixture refresh: never rewrites later demo edits or sharing. */
export async function refreshMicrosoftDemo(transaction?: DemoTransaction): Promise<void> {
  if (process.env.NODE_ENV === "production" && !transaction) return;
  const apply = async (tx: DemoTransaction) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(31847293)`);
    const [applied] = await tx.select({ id: thesisRevisionsTable.id }).from(thesisRevisionsTable).where(eq(thesisRevisionsTable.id, refreshId)).limit(1);
    if (applied) return;
    const [thesis] = await tx.select().from(investmentThesesTable).where(eq(investmentThesesTable.id, thesisId)).limit(1);
    if (!thesis || thesis.ownerUserId !== "demo-investor") throw new Error("Microsoft demo refresh requires the original seeded owner.");
    await tx.update(investmentThesesTable).set({
      title: "Microsoft’s AI advantage compounds through infrastructure and distribution", investmentName: "Microsoft", status: "active",
      reasoning: microsoftDemoReasoning, createdAt: date("2026-03-16"), updatedAt: date("2026-07-21"),
    }).where(and(eq(investmentThesesTable.id, thesisId), eq(investmentThesesTable.ownerUserId, "demo-investor")));
    const assumptions = [
      ["Enterprise customers continue consolidating important workloads within Microsoft’s cloud and software ecosystem.", "active"],
      ["AI capabilities increase the value of Microsoft products enough to support continued adoption and recurring revenue.", "revised"],
      ["Microsoft can expand AI infrastructure while maintaining the reliability and scale required by enterprise customers.", "active"],
    ] as const;
    for (const [index, [description, status]] of assumptions.entries()) {
      await tx.insert(assumptionsTable).values({
        id: `demo-assumption-msft-${index + 1}`, thesisId, description, status,
        createdAt: date("2026-03-16"), updatedAt: date(index === 1 ? "2026-05-05" : "2026-07-21"),
      }).onConflictDoUpdate({ target: assumptionsTable.id, set: { description, status, updatedAt: date("2026-07-21") } });
    }
    const risks = [
      ["AI infrastructure spending grows faster than the revenue and customer value created from it.", "Monitor Microsoft cloud growth, AI-related demand, infrastructure investment, and management commentary on returns from AI capacity."],
      ["Enterprise customers increasingly adopt competing cloud, productivity, or AI platforms.", "Watch Azure competitive positioning, Microsoft 365 retention, enterprise adoption trends, and customer movement toward competing ecosystems."],
      ["Infrastructure constraints slow Microsoft’s ability to deploy additional AI capacity efficiently.", "Monitor data-center deployment timelines, networking capacity, infrastructure partnerships, and management commentary regarding AI capacity constraints."],
    ];
    for (const [index, [description, mitigation]] of risks.entries()) {
      await tx.insert(risksTable).values({
        id: `demo-risk-msft-${index + 1}`, thesisId, description: description!, mitigation: mitigation!, severity: "medium",
        createdAt: date("2026-03-16"), updatedAt: date("2026-07-21"),
      }).onConflictDoUpdate({ target: risksTable.id, set: { description, mitigation, severity: "medium", updatedAt: date("2026-07-21") } });
    }
    await tx.insert(researchEvidenceTable).values({
      id: "demo-research-msft-1", thesisId, addedByUserId: "demo-investor", addedByName: "Clara Morgan",
      sourceType: "Article", ...microsoftArticle, dateAdded: date("2026-07-16"),
    }).onConflictDoUpdate({
      target: researchEvidenceTable.id,
      set: { ...microsoftArticle, sourceType: "Article", dateAdded: date("2026-07-16") },
    });
    await tx.insert(researchEvidenceTable).values({
      id: "demo-research-msft-2", thesisId, addedByUserId: "demo-investor", addedByName: "Clara Morgan",
      sourceType: "Research note", title: "Enterprise software renewal checklist", sourceUrl: null,
      summary: "Internal checklist of renewal, seat growth, and AI attach-rate signals to revisit.", dateAdded: date("2026-07-20"),
    }).onConflictDoUpdate({ target: researchEvidenceTable.id, set: { dateAdded: date("2026-07-20") } });
    for (const [id, summary, day] of [
      ["demo-revision-msft-1", "Created the thesis and recorded its initial assumptions", "2026-03-16"],
      ["demo-revision-msft-2", "Revised the AI monetization assumption after earnings", "2026-05-05"],
      [refreshId, "Added infrastructure evidence and refreshed thesis risks", "2026-07-21"],
    ]) {
      await tx.insert(thesisRevisionsTable).values({
        id: id!, thesisId, changedByUserId: "demo-investor", changedByName: "Clara Morgan",
        changeSummary: summary!, changedAt: date(day!),
      }).onConflictDoUpdate({ target: thesisRevisionsTable.id, set: { changeSummary: summary, changedAt: date(day!) } });
    }
  };
  if (transaction) await apply(transaction);
  else await db.transaction(apply);
}
