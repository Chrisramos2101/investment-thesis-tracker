import { and, eq, sql } from "drizzle-orm";
import { db, investmentThesesTable, assumptionsTable, risksTable, researchEvidenceTable, thesisPermissionsTable, thesisRevisionsTable } from "@workspace/db";
import type { DemoTransaction } from "./demo-transaction";

// Keep existing primary keys so links, ownership and collaborator relationships survive the refresh.
const fixtures = [
  {
    id: "demo-thesis-nvda", key: "nvda", company: "Salesforce", symbol: "CRM", access: "view",
    created: "2026-08-20", updated: "2026-09-16", evidenceDate: "2026-09-15",
    title: "Enterprise context becomes more valuable when AI can act on it",
    reasoning: "Salesforce’s advantage is not simply that it stores customer records. Its value comes from the business context already embedded across customer relationships, sales pipelines, service activity, collaboration, analytics, and enterprise workflows.\n\nAs AI agents become more capable, that existing context can become increasingly useful because agents can reason over trusted enterprise data and take action inside the systems employees already use.\n\nThe thesis is that Salesforce can turn its installed CRM ecosystem, Data 360, Slack, Agentforce, and enterprise integrations into a connected AI operating layer rather than allowing AI to become a separate tool outside the Salesforce platform.\n\nThe thesis depends on customers seeing enough productivity and business value from Salesforce AI capabilities to justify continued adoption and spending.",
    assumptions: [
      "Enterprise customers continue treating Salesforce as an important system of record for customer and business data.",
      "Agentforce and related AI capabilities create measurable value by using existing CRM data and business context rather than functioning only as standalone AI features.",
      "Salesforce continues integrating effectively with major cloud, data, communication, and AI platforms without forcing customers to migrate or duplicate large amounts of enterprise data.",
    ],
    risks: [
      ["Customers may adopt AI tools outside Salesforce that reduce the strategic importance of the CRM platform.", "Monitor Agentforce adoption, customer retention, enterprise AI deployments, and whether customers continue building workflows around Salesforce data."],
      ["AI capabilities may increase product complexity or cost without producing enough measurable customer value.", "Monitor customer adoption, management commentary on Agentforce usage, pricing, renewal trends, and evidence of productivity improvements."],
      ["Competing CRM, cloud, and enterprise software platforms could make customer data and workflows easier to access outside Salesforce.", "Watch competitive positioning against Microsoft, ServiceNow, HubSpot, Oracle, and cloud-native AI platforms, along with Salesforce retention and platform usage trends."],
    ],
    article: {
      title: "AWS and Salesforce Put CRM Data, AI Agents, and Model Choice Into the Tools Teams Use Every Day",
      sourceUrl: "https://www.salesforce.com/news/stories/aws-salesforce-enterprise-ai-expansion/",
      summary: "Salesforce and AWS expanded their partnership to connect Salesforce business context, CRM data, AI agents, Slack, Amazon Bedrock, Amazon Quick, and additional AWS data services.\n\nThe integrations allow enterprises to use Salesforce data and business context across existing workflows while expanding zero-copy access to enterprise data without requiring migration or duplication.\n\nThe announcement supports the thesis that Salesforce’s installed customer data and business context can become more valuable as AI agents are integrated across the tools and environments employees already use.",
    },
  },
  {
    id: "demo-thesis-cost", key: "cost", company: "ServiceNow", symbol: "NOW", access: "contribute",
    created: "2026-10-01", updated: "2026-11-06", evidenceDate: "2026-11-05",
    title: "The workflow layer becomes more valuable as enterprise complexity grows",
    reasoning: "Large organizations operate across increasingly complex combinations of applications, infrastructure, employees, data, security systems, and business processes.\n\nServiceNow’s opportunity is to act as the workflow and orchestration layer connecting those systems rather than requiring organizations to replace them.\n\nAs enterprise AI becomes more agentic, ServiceNow may become more valuable if its platform can coordinate AI agents, workflows, approvals, service operations, and enterprise data across existing systems.\n\nThe thesis depends on ServiceNow remaining a trusted platform for enterprise workflow automation while demonstrating that AI improves business processes rather than simply adding another layer of software complexity.",
    assumptions: [
      "Large enterprises continue needing a centralized workflow and orchestration layer across increasingly complex technology environments.",
      "ServiceNow can successfully integrate AI agents into existing enterprise workflows without requiring customers to replace their core systems.",
      "Customers continue expanding ServiceNow beyond traditional IT service management into broader enterprise workflow and AI use cases.",
    ],
    risks: [
      ["Enterprises may consolidate workflow and AI capabilities into competing platforms rather than expanding ServiceNow deployments.", "Monitor customer expansion, renewal rates, major enterprise wins, competitive positioning, and adoption of ServiceNow outside traditional IT workflows."],
      ["Agentic AI may fail to deliver sufficient productivity or operational value to justify additional enterprise software spending.", "Track AI-agent adoption, customer case studies, workflow automation usage, and management commentary regarding measurable enterprise outcomes."],
      ["Growing platform complexity could make ServiceNow implementations expensive or difficult to maintain.", "Monitor implementation timelines, customer satisfaction, partner ecosystem growth, product simplification efforts, and customer expansion trends."],
    ],
    article: {
      title: "ServiceNow Expands Partnerships for Enterprise AI Workflows",
      sourceUrl: "https://finance.yahoo.com/technology/ai/articles/servicenow-now-expands-partnerships-enterprise-031942186.html",
      summary: "The article describes ServiceNow expanding partnerships and deployments centered on agentic AI and large-scale enterprise workflows.\n\nIt highlights organizations using ServiceNow AI Agents and related platform capabilities as part of broader enterprise automation, customer-experience, and efficiency initiatives.\n\nThe evidence supports the thesis that ServiceNow is attempting to extend its role from traditional workflow and IT service management into a broader enterprise orchestration platform for AI-enabled business processes.",
    },
  },
] as const;
const date = (day: string) => new Date(`${day}T12:00:00Z`);

/** Atomic, one-time development refresh; subsequent restarts preserve presentation edits. */
export async function refreshEnterpriseDemo(transaction?: DemoTransaction): Promise<void> {
  if (process.env.NODE_ENV === "production" && !transaction) return;
  const apply = async (tx: DemoTransaction) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(31847294)`);
    for (const fixture of fixtures) {
      const marker = `demo-revision-${fixture.symbol.toLowerCase()}-refresh-2026`;
      const [applied] = await tx.select({ id: thesisRevisionsTable.id }).from(thesisRevisionsTable).where(eq(thesisRevisionsTable.id, marker));
      if (applied) continue;
      const [existing] = await tx.select().from(investmentThesesTable).where(eq(investmentThesesTable.id, fixture.id));
      if (existing && existing.ownerUserId !== "demo-investor") throw new Error("Demo refresh requires original seeded ownership.");
      const content = {
        title: fixture.title, investmentName: fixture.company, reasoning: fixture.reasoning,
        status: "active" as const, createdAt: date(fixture.created), updatedAt: date(fixture.updated),
      };
      await tx.insert(investmentThesesTable).values({ id: fixture.id, ownerUserId: "demo-investor", ...content })
        .onConflictDoUpdate({ target: investmentThesesTable.id, set: content });
      for (const [index, description] of fixture.assumptions.entries()) {
        await tx.insert(assumptionsTable).values({
          id: `demo-assumption-${fixture.key}-${index + 1}`, thesisId: fixture.id,
          description, status: "active", createdAt: date(fixture.created), updatedAt: date(fixture.updated),
        }).onConflictDoUpdate({ target: assumptionsTable.id, set: { description, status: "active", updatedAt: date(fixture.updated) } });
      }
      for (const [index, [description, mitigation]] of fixture.risks.entries()) {
        await tx.insert(risksTable).values({
          id: `demo-risk-${fixture.key}-${index + 1}`, thesisId: fixture.id, description, mitigation,
          severity: "medium", createdAt: date(fixture.created), updatedAt: date(fixture.updated),
        }).onConflictDoUpdate({ target: risksTable.id, set: { description, mitigation, severity: "medium", updatedAt: date(fixture.updated) } });
      }
      // Replace only the known obsolete seeded evidence; never delete user contributions.
      if (fixture.symbol === "CRM") await tx.delete(researchEvidenceTable).where(and(
        eq(researchEvidenceTable.id, "demo-research-nvda-2"), eq(researchEvidenceTable.thesisId, fixture.id),
      ));
      await tx.insert(researchEvidenceTable).values({
        id: `demo-research-${fixture.key}-1`, thesisId: fixture.id,
        addedByUserId: fixture.symbol === "CRM" ? "demo-analyst" : "demo-investor",
        addedByName: fixture.symbol === "CRM" ? "Theo Grant" : "Clara Morgan",
        sourceType: "Article", ...fixture.article, dateAdded: date(fixture.evidenceDate),
      }).onConflictDoUpdate({ target: researchEvidenceTable.id, set: { sourceType: "Article", ...fixture.article, dateAdded: date(fixture.evidenceDate) } });
      await tx.insert(thesisPermissionsTable).values({
        id: fixture.symbol === "CRM" ? "demo-permission-contribute" : "demo-permission-now-contribute",
        thesisId: fixture.id, collaboratorUserId: "demo-analyst", accessLevel: fixture.access,
        grantedAt: date(fixture.created), revokedAt: null,
      }).onConflictDoUpdate({
        target: [thesisPermissionsTable.collaboratorUserId, thesisPermissionsTable.thesisId],
        set: { accessLevel: fixture.access, revokedAt: null },
      });
      for (const [id, summary, day] of [
        [`demo-revision-${fixture.key}-1`, `Created the ${fixture.company} thesis with assumptions and medium risks`, fixture.created],
        [marker, `Added ${fixture.company} partnership research and reviewed the investment case`, fixture.updated],
      ]) {
        await tx.insert(thesisRevisionsTable).values({
          id: id!, thesisId: fixture.id, changedByUserId: "demo-investor", changedByName: "Clara Morgan",
          changeSummary: summary!, changedAt: date(day!),
        }).onConflictDoUpdate({ target: thesisRevisionsTable.id, set: { changeSummary: summary, changedAt: date(day!) } });
      }
    }
  };
  if (transaction) await apply(transaction);
  else await db.transaction(apply);
}
