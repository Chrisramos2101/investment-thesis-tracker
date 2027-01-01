import { Router, type IRouter } from "express";
import {
  ListCollaboratorsResponse,
  ListUsersResponse,
  UpdateUserRoleBody,
  UpdateUserRoleParams,
  UpdateUserRoleResponse,
  UpdateUserWorkspaceAccessBody,
  UpdateUserWorkspaceAccessParams,
  UpdateUserWorkspaceAccessResponse,
} from "@workspace/api-zod";
import {
  getActiveUser,
  closeAccount,
  isDemoUserAccountId,
  listCollaborators,
  listSafeUsers,
  profileForUser,
  updateRole,
  updateWorkspaceStatus,
} from "../lib/user-access";
import { requireAuth } from "../middlewares/requireAuth";
import { isDemoFixtureUserId, managementDemoUserIds } from "../lib/demo-config";

const router: IRouter = Router();
router.use(requireAuth);

function safeUserSummary(user: Awaited<ReturnType<typeof listSafeUsers>>[number]) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    workspaceStatus: user.workspaceStatus,
    dateJoined: user.dateJoined,
  };
}

router.get("/users/collaborators", async (req, res): Promise<void> => {
  const actor = await getActiveUser(req);
  if (!actor) {
    res.status(401).json({ error: "Authentication is required." });
    return;
  }
  const users = await listCollaborators();
  res.json(ListCollaboratorsResponse.parse(users.filter(user => !actor.demoPersona || isDemoFixtureUserId(user.id)).map(safeUserSummary)));
});

router.get("/users", async (req, res): Promise<void> => {
  const actor = await getActiveUser(req);
  if (!actor) {
    res.status(401).json({ error: "Authentication is required." });
    return;
  }
  if (actor.user.role !== "system_administrator") {
    req.log.warn({ userId: actor.user.id }, "Denied user directory access");
    res.status(403).json({ error: "System administrator access is required." });
    return;
  }
  const users = await listSafeUsers();
  res.json(ListUsersResponse.parse(users.filter(user => !actor.demoPersona || isDemoFixtureUserId(user.id)).map(safeUserSummary)));
});

router.patch("/users/:userId/role", async (req, res): Promise<void> => {
  const actor = await getActiveUser(req);
  if (!actor) {
    res.status(401).json({ error: "Authentication is required." });
    return;
  }
  if (actor.user.role !== "system_administrator") {
    req.log.warn({ userId: actor.user.id }, "Denied user role change");
    res.status(403).json({ error: "System administrator access is required." });
    return;
  }
  const params = UpdateUserRoleParams.safeParse(req.params);
  const body = UpdateUserRoleBody.safeParse(req.body);
  if (!params.success || !body.success) {
    req.log.warn("Rejected invalid user role update");
    res.status(400).json({ error: "The role update contains invalid information." });
    return;
  }
  if (isDemoUserAccountId(params.data.userId)) {
    res.status(409).json({ error: "Seeded demo account roles are fixed." });
    return;
  }
  if (actor.demoPersona && !managementDemoUserIds.some(id => id === params.data.userId)) {
    res.status(403).json({ error: "Demo administrators can manage demonstration accounts only." });
    return;
  }
  const result = await updateRole(params.data.userId, body.data.role, actor.user.id);
  if (result.blockedLastAdmin) {
    res.status(409).json({ error: "At least one active system administrator must remain." });
    return;
  }
  const user = result.user;
  if (!user) {
    res.status(404).json({ error: "User not found." });
    return;
  }
  res.json(UpdateUserRoleResponse.parse(safeUserSummary(user)));
});

router.patch("/users/:userId/workspace-access", async (req, res): Promise<void> => {
  const actor = await getActiveUser(req);
  if (!actor) {
    res.status(401).json({ error: "Authentication is required." });
    return;
  }
  if (actor.user.role !== "system_administrator") {
    req.log.warn({ userId: actor.user.id }, "Denied workspace access change");
    res.status(403).json({ error: "System administrator access is required." });
    return;
  }
  const params = UpdateUserWorkspaceAccessParams.safeParse(req.params);
  const body = UpdateUserWorkspaceAccessBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "The workspace access update contains invalid information." });
    return;
  }
  if (isDemoUserAccountId(params.data.userId)) {
    res.status(409).json({ error: "Seeded demo account access is fixed." });
    return;
  }
  if (actor.demoPersona && !managementDemoUserIds.some(id => id === params.data.userId)) {
    res.status(403).json({ error: "Demo administrators can manage demonstration accounts only." });
    return;
  }
  const result = await updateWorkspaceStatus(
    params.data.userId,
    body.data.workspaceStatus,
    actor.user.id,
  );
  if (result.blockedLastAdmin) {
    res.status(409).json({ error: "At least one active system administrator must remain." });
    return;
  }
  if (!result.user) {
    res.status(404).json({ error: "User not found." });
    return;
  }
  res.json(UpdateUserWorkspaceAccessResponse.parse(safeUserSummary(result.user)));
});

router.delete("/users/me", async (req, res): Promise<void> => {
  const actor = await getActiveUser(req);
  if (!actor) {
    res.status(401).json({ error: "Authentication is required." });
    return;
  }
  if (actor.demoPersona) {
    res.status(403).json({ error: "Account closure is unavailable in demo mode." });
    return;
  }
  const result = await closeAccount(actor.user.id);
  if (result === "last-admin") {
    res.status(409).json({ error: "The final active system administrator cannot close their account." });
    return;
  }
  if (result === "not-found") {
    res.status(404).json({ error: "Account not found." });
    return;
  }
  res.clearCookie("tt-classic-role", { httpOnly: true, sameSite: "lax", signed: true });
  res.status(204).end();
});

export default router;
