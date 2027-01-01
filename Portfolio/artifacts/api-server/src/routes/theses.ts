import { Router, type IRouter, type Request, type Response } from "express";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, investmentThesesTable, thesisPermissionsTable } from "@workspace/db";
import {
  CreateAssumptionBody,
  CreateAssumptionParams,
  CreateAssumptionResponse,
  CreateRiskBody,
  CreateRiskParams,
  CreateRiskResponse,
  CreateThesisBody,
  CreateThesisResponse,
  DeleteAssumptionParams,
  DeleteRiskParams,
  GetThesisParams,
  GetThesisResponse,
  GrantThesisPermissionBody,
  GrantThesisPermissionParams,
  GrantThesisPermissionResponse,
  ListThesesQueryParams,
  ListThesesResponse,
  ListThesisPermissionsParams,
  ListThesisPermissionsResponse,
  RevokeThesisPermissionParams,
  UpdateAssumptionBody,
  UpdateAssumptionParams,
  UpdateAssumptionResponse,
  UpdateRiskBody,
  UpdateRiskParams,
  UpdateRiskResponse,
  UpdateThesisBody,
  UpdateThesisParams,
  UpdateThesisResponse,
  GetDashboardResponse,
} from "@workspace/api-zod";
import {
  activeSharedThesisIds,
  getActiveUser,
  getPermission,
  getUserById,
  grantPermission,
  listPermissions,
  revokePermissionForUser,
  type ActiveUser,
} from "../lib/user-access";
import {
  authorizeThesis,
  type ThesisAccessResult,
} from "../lib/thesis-authorization";
import {
  countVisibleTheses,
  countsForThesisIds,
  createAssumption,
  createRisk,
  createThesis,
  deleteAssumption,
  deleteRisk,
  getAssumptionRecord,
  getRiskRecord,
  getThesisRecord,
  listAssumptions,
  listRevisions,
  listRisks,
  listThesesForUser,
  recentRevisionsForTheses,
  updateAssumption,
  updateRisk,
  updateThesis,
} from "../lib/thesis-management";
import { countsForThesisIds as researchCounts, listResearch } from "../lib/research-management";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();
router.use(requireAuth);

function actorFor(req: Request, res: Response) {
  return getActiveUser(req).then((actor) => {
    if (!actor) res.status(401).json({ error: "Authentication is required." });
    if (actor?.user.role === "system_administrator") {
      res.status(404).json({ error: "Thesis not found." });
      return null;
    }
    return actor;
  });
}

function badInput(req: Request, res: Response): void {
  req.log.warn("Rejected invalid request input");
  res.status(400).json({ error: "The request contains invalid information." });
}

function rejectAccess(
  req: Request,
  res: Response,
  result: ThesisAccessResult,
  action: "view" | "contribute",
  userId: string,
): boolean {
  if (result.kind === "allowed") return false;
  if (result.kind === "forbidden") {
    req.log.warn({ thesisId: result.thesisId }, "Thesis contribution permission denied");
    res.status(403).json({ error: "Contribute permission is required for this thesis." });
    return true;
  }
  req.log.warn({ userId, action }, "Unauthorized thesis access attempt");
  res.status(404).json({ error: "Thesis not found." });
  return true;
}

async function thesisDetail(
  thesis: NonNullable<Awaited<ReturnType<typeof getThesisRecord>>>,
  actor: ActiveUser,
  isOwner: boolean,
  accessLevel: string | null,
) {
  // One PostgreSQL client per visitor. Await its statements in order.
  const owner = await getUserById(thesis.ownerUserId);
  const assumptions = await listAssumptions(thesis.id);
  const risks = await listRisks(thesis.id);
  const research = await listResearch(thesis.id);
  const revisions = await listRevisions(thesis.id);
  const permissions = await listPermissions(thesis.id);
  const visiblePermissions = isOwner
    ? permissions
    : permissions.filter((permission) => permission.collaboratorUserId === actor.user.id);
  return {
    id: thesis.id,
    ownerId: thesis.ownerUserId,
    ownerName: owner?.displayName ?? "Former member",
    title: thesis.title,
    investmentName: thesis.investmentName,
    reasoning: thesis.reasoning,
    status: thesis.status,
    createdAt: thesis.createdAt,
    updatedAt: thesis.updatedAt,
    accessLevel: isOwner ? null : accessLevel,
    assumptions: assumptions.map((item) => ({
      id: item.id,
      thesisId: item.thesisId,
      description: item.description,
      status: item.status,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    })),
    risks: risks.map((item) => ({
      id: item.id,
      thesisId: item.thesisId,
      description: item.description,
      severity: item.severity,
      mitigation: item.mitigation,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    })),
    research: research.map((item) => ({
      id: item.id,
      thesisId: item.thesisId,
      addedByUserId: item.addedByUserId ?? "former-member",
      addedByName: item.addedByName,
      sourceType: item.sourceType,
      title: item.title,
      sourceUrl: item.sourceUrl,
      summary: item.summary,
      dateAdded: item.dateAdded,
    })),
    revisions: revisions.map((item) => ({
      id: item.id,
      thesisId: item.thesisId,
      changedByUserId: item.changedByUserId ?? "former-member",
      changedByName: item.changedByUserId ? item.changedByName : "Former member",
      changeSummary: item.changeSummary,
      changedAt: item.changedAt,
    })),
    permissions: visiblePermissions,
  };
}

async function editorAccess(
  req: Request,
  res: Response,
  actor: ActiveUser,
  thesisId: string,
) {
  const result = await authorizeThesis(actor.user.id, thesisId, "contribute");
  if (rejectAccess(req, res, result, "contribute", actor.user.id)) return null;
  if (result.kind !== "allowed" || !result.isOwner) {
    res.status(403).json({ error: "Only the thesis owner can edit thesis content." });
    return null;
  }
  return result;
}

router.get("/dashboard", async (req, res): Promise<void> => {
  const actor = await actorFor(req, res);
  if (!actor) return;
  const sharedIds = await activeSharedThesisIds(actor.user.id);
  const candidates = await listThesesForUser(actor.user.id, sharedIds);
  const theses = actor.user.role === "investment_analyst"
    ? candidates.filter((thesis) => thesis.ownerUserId !== actor.user.id)
    : candidates;
  const ids = theses.map((thesis) => thesis.id);
  const statusCounts = await countVisibleTheses(ids);
  const activityRows = await recentRevisionsForTheses(ids, 6);
  const sharedTheses = theses.filter((thesis) => thesis.ownerUserId !== actor.user.id).length;
  const [sharedByYouResult] = await db
    .select({ count: sql<number>`count(distinct ${thesisPermissionsTable.thesisId})::int` })
    .from(thesisPermissionsTable)
    .innerJoin(investmentThesesTable, eq(investmentThesesTable.id, thesisPermissionsTable.thesisId))
    .where(and(
      eq(investmentThesesTable.ownerUserId, actor.user.id),
      isNull(investmentThesesTable.deletedAt),
      isNull(thesisPermissionsTable.revokedAt),
    ));
  const response = {
    totalTheses: theses.length,
    activeTheses: statusCounts.get("active") ?? 0,
    underReviewTheses: statusCounts.get("under_review") ?? 0,
    sharedTheses,
    sharedByYou: sharedByYouResult?.count ?? 0,
    recentActivity: activityRows.map((row) => ({
      id: row.revision.id,
      thesisId: row.revision.thesisId,
      thesisTitle: row.thesisTitle,
      actorName: row.revision.changedByName,
      summary: row.revision.changeSummary,
      occurredAt: row.revision.changedAt,
    })),
  };
  res.json(GetDashboardResponse.parse(response));
});

router.get("/theses", async (req, res): Promise<void> => {
  const actor = await actorFor(req, res);
  if (!actor) return;
  const query = ListThesesQueryParams.safeParse(req.query);
  if (!query.success) {
    badInput(req, res);
    return;
  }
  const sharedIds = await activeSharedThesisIds(actor.user.id);
  const candidates = await listThesesForUser(
    actor.user.id,
    sharedIds,
    query.data.search,
    query.data.status,
  );
  const theses = actor.user.role === "investment_analyst"
    ? candidates.filter((thesis) => thesis.ownerUserId !== actor.user.id)
    : candidates;
  const ids = theses.map((thesis) => thesis.id);
  const childCounts = await countsForThesisIds(ids);
  const researchCountsByThesis = await researchCounts(ids);
  const owners: Awaited<ReturnType<typeof getUserById>>[] = [];
  const permissions: Awaited<ReturnType<typeof getPermission>>[] = [];
  for (const thesis of theses) {
    owners.push(await getUserById(thesis.ownerUserId));
    permissions.push(await getPermission(thesis.id,actor.user.id));
  }
  const result = theses.map((thesis, index) => ({
    id: thesis.id,
    ownerId: thesis.ownerUserId,
    ownerName: owners[index]?.displayName ?? "Former member",
    title: thesis.title,
    investmentName: thesis.investmentName,
    reasoning: thesis.reasoning,
    status: thesis.status,
    updatedAt: thesis.updatedAt,
    accessLevel:
      thesis.ownerUserId === actor.user.id
        ? null
        : (permissions[index]?.accessLevel ?? null),
    researchCount: researchCountsByThesis.get(thesis.id) ?? 0,
    assumptionCount: childCounts.assumptions.get(thesis.id) ?? 0,
    riskCount: childCounts.risks.get(thesis.id) ?? 0,
  }));
  res.json(ListThesesResponse.parse(result));
});

router.post("/theses", async (req, res): Promise<void> => {
  const actor = await actorFor(req, res);
  if (!actor) return;
  if (actor.user.role !== "individual_investor") {
    res.status(403).json({ error: "Only an individual investor can create a thesis." });
    return;
  }
  const parsed = CreateThesisBody.safeParse(req.body);
  if (!parsed.success) {
    badInput(req, res);
    return;
  }
  const thesis = await createThesis(
    parsed.data,
    actor.user.id,
    actor.user.displayName,
  );
  const result = await thesisDetail(thesis, actor, true, null);
  res.status(201).json(CreateThesisResponse.parse(result));
});

router.get("/theses/:thesisId", async (req, res): Promise<void> => {
  const actor = await actorFor(req, res);
  if (!actor) return;
  const params = GetThesisParams.safeParse(req.params);
  if (!params.success) {
    badInput(req, res);
    return;
  }
  const access = await authorizeThesis(actor.user.id, params.data.thesisId);
  if (rejectAccess(req, res, access, "view", actor.user.id)) return;
  if (access.kind !== "allowed") return;
  const result = await thesisDetail(
    access.thesis,
    actor,
    access.isOwner,
    access.accessLevel,
  );
  res.json(GetThesisResponse.parse(result));
});

router.patch("/theses/:thesisId", async (req, res): Promise<void> => {
  const actor = await actorFor(req, res);
  if (!actor) return;
  const params = UpdateThesisParams.safeParse(req.params);
  const body = UpdateThesisBody.safeParse(req.body);
  if (!params.success || !body.success) {
    badInput(req, res);
    return;
  }
  const access = await editorAccess(req, res, actor, params.data.thesisId);
  if (!access || access.kind !== "allowed") return;
  if (!access.isOwner && body.data.status !== undefined) {
    res.status(403).json({ error: "Only the thesis owner can change its status." });
    return;
  }
  const thesis = await updateThesis(
    params.data.thesisId,
    body.data,
    actor.user.id,
    actor.user.displayName,
  );
  if (!thesis) {
    res.status(404).json({ error: "Thesis not found." });
    return;
  }
  const result = await thesisDetail(thesis, actor, access.isOwner, access.accessLevel);
  res.json(UpdateThesisResponse.parse(result));
});

router.post("/theses/:thesisId/assumptions", async (req, res): Promise<void> => {
  const actor = await actorFor(req, res);
  if (!actor) return;
  const params = CreateAssumptionParams.safeParse(req.params);
  const body = CreateAssumptionBody.safeParse(req.body);
  if (!params.success || !body.success) {
    badInput(req, res);
    return;
  }
  if (!(await editorAccess(req, res, actor, params.data.thesisId))) return;
  const assumption = await createAssumption(
    params.data.thesisId,
    body.data.description,
    body.data.status,
    actor.user.id,
    actor.user.displayName,
  );
  res.status(201).json(CreateAssumptionResponse.parse(assumption));
});

router.patch("/assumptions/:assumptionId", async (req, res): Promise<void> => {
  const actor = await actorFor(req, res);
  if (!actor) return;
  const params = UpdateAssumptionParams.safeParse(req.params);
  const body = UpdateAssumptionBody.safeParse(req.body);
  if (!params.success || !body.success) {
    badInput(req, res);
    return;
  }
  const assumption = await getAssumptionRecord(params.data.assumptionId);
  if (!assumption) {
    res.status(404).json({ error: "Assumption not found." });
    return;
  }
  if (!(await editorAccess(req, res, actor, assumption.thesisId))) return;
  const updated = await updateAssumption(
    assumption.id,
    body.data,
    actor.user.id,
    actor.user.displayName,
  );
  if (!updated) {
    res.status(404).json({ error: "Assumption not found." });
    return;
  }
  res.json(UpdateAssumptionResponse.parse(updated));
});

router.delete("/assumptions/:assumptionId", async (req, res): Promise<void> => {
  const actor = await actorFor(req, res);
  if (!actor) return;
  const params = DeleteAssumptionParams.safeParse(req.params);
  if (!params.success) {
    badInput(req, res);
    return;
  }
  const assumption = await getAssumptionRecord(params.data.assumptionId);
  if (!assumption) {
    res.status(404).json({ error: "Assumption not found." });
    return;
  }
  if (!(await editorAccess(req, res, actor, assumption.thesisId))) return;
  await deleteAssumption(assumption.id, actor.user.id, actor.user.displayName);
  res.status(204).send();
});

router.post("/theses/:thesisId/risks", async (req, res): Promise<void> => {
  const actor = await actorFor(req, res);
  if (!actor) return;
  const params = CreateRiskParams.safeParse(req.params);
  const body = CreateRiskBody.safeParse(req.body);
  if (!params.success || !body.success) {
    badInput(req, res);
    return;
  }
  if (!(await editorAccess(req, res, actor, params.data.thesisId))) return;
  const risk = await createRisk(
    params.data.thesisId,
    body.data,
    actor.user.id,
    actor.user.displayName,
  );
  res.status(201).json(CreateRiskResponse.parse(risk));
});

router.patch("/risks/:riskId", async (req, res): Promise<void> => {
  const actor = await actorFor(req, res);
  if (!actor) return;
  const params = UpdateRiskParams.safeParse(req.params);
  const body = UpdateRiskBody.safeParse(req.body);
  if (!params.success || !body.success) {
    badInput(req, res);
    return;
  }
  const risk = await getRiskRecord(params.data.riskId);
  if (!risk) {
    res.status(404).json({ error: "Risk not found." });
    return;
  }
  if (!(await editorAccess(req, res, actor, risk.thesisId))) return;
  const updated = await updateRisk(
    risk.id,
    body.data,
    actor.user.id,
    actor.user.displayName,
  );
  if (!updated) {
    res.status(404).json({ error: "Risk not found." });
    return;
  }
  res.json(UpdateRiskResponse.parse(updated));
});

router.delete("/risks/:riskId", async (req, res): Promise<void> => {
  const actor = await actorFor(req, res);
  if (!actor) return;
  const params = DeleteRiskParams.safeParse(req.params);
  if (!params.success) {
    badInput(req, res);
    return;
  }
  const risk = await getRiskRecord(params.data.riskId);
  if (!risk) {
    res.status(404).json({ error: "Risk not found." });
    return;
  }
  if (!(await editorAccess(req, res, actor, risk.thesisId))) return;
  await deleteRisk(risk.id, actor.user.id, actor.user.displayName);
  res.status(204).send();
});

router.get("/theses/:thesisId/permissions", async (req, res): Promise<void> => {
  const actor = await actorFor(req, res);
  if (!actor) return;
  const params = ListThesisPermissionsParams.safeParse(req.params);
  if (!params.success) {
    badInput(req, res);
    return;
  }
  const thesis = await getThesisRecord(params.data.thesisId);
  if (!thesis) {
    res.status(404).json({ error: "Thesis not found." });
    return;
  }
  const access = await authorizeThesis(actor.user.id, params.data.thesisId, "view");
  if (rejectAccess(req, res, access, "view", actor.user.id)) return;
  const permissions = await listPermissions(params.data.thesisId);
  const allowed = thesis.ownerUserId === actor.user.id
    ? permissions
    : permissions.filter((permission) => permission.collaboratorUserId === actor.user.id);
  res.json(ListThesisPermissionsResponse.parse(allowed));
});

router.put(
  "/theses/:thesisId/permissions/:collaboratorId",
  async (req, res): Promise<void> => {
    const actor = await actorFor(req, res);
    if (!actor) return;
    const params = GrantThesisPermissionParams.safeParse(req.params);
    const body = GrantThesisPermissionBody.safeParse(req.body);
    if (!params.success || !body.success) {
      badInput(req, res);
      return;
    }
    const thesis = await getThesisRecord(params.data.thesisId);
    if (!thesis) {
      res.status(404).json({ error: "Thesis not found." });
      return;
    }
    if (
      actor.user.role !== "individual_investor" || thesis.ownerUserId !== actor.user.id
    ) {
      req.log.warn({ thesisId: thesis.id }, "Unauthorized permission change attempt");
      res.status(403).json({ error: "Only the thesis owner can manage access." });
      return;
    }
    const collaborator = await getUserById(params.data.collaboratorId);
    if (!collaborator || collaborator.role !== "investment_analyst" || collaborator.closedAt || collaborator.workspaceStatus !== "active") {
      res.status(400).json({ error: "Choose an active investment analyst." });
      return;
    }
    await grantPermission(
      thesis.id,
      collaborator.id,
      body.data.accessLevel,
      actor.user.id,
      actor.user.displayName,
    );
    const refreshed = await listPermissions(thesis.id);
    const permission = refreshed.find((row) => row.collaboratorUserId === collaborator.id);
    if (!permission) {
      res.status(500).json({ error: "Could not update thesis access." });
      return;
    }
    res.json(GrantThesisPermissionResponse.parse(permission));
  },
);

router.delete(
  "/theses/:thesisId/permissions/:collaboratorId",
  async (req, res): Promise<void> => {
    const actor = await actorFor(req, res);
    if (!actor) return;
    const params = RevokeThesisPermissionParams.safeParse(req.params);
    if (!params.success) {
      badInput(req, res);
      return;
    }
    const thesis = await getThesisRecord(params.data.thesisId);
    if (!thesis) {
      res.status(404).json({ error: "Thesis not found." });
      return;
    }
    if (
      actor.user.role !== "individual_investor" || thesis.ownerUserId !== actor.user.id
    ) {
      req.log.warn({ thesisId: thesis.id }, "Unauthorized permission revoke attempt");
      res.status(403).json({ error: "Only the thesis owner can manage access." });
      return;
    }
    await revokePermissionForUser(thesis.id, params.data.collaboratorId, actor.user.id, actor.user.displayName);
    res.status(204).send();
  },
);

export default router;
