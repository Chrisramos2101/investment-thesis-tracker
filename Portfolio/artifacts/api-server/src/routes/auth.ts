import { Router, type IRouter } from "express";
import {
  GetCurrentUserResponse,
  SwitchDemoRoleBody,
  SwitchDemoRoleResponse,
} from "@workspace/api-zod";
import { getActiveUser, profileForUser, selectDemoUser } from "../lib/user-access";
import { requireAuth } from "../middlewares/requireAuth";
import { isDemoAccessEnabled } from "../lib/demo-config";
import { classroomRevisionHeader, getClassroomRevision } from "../lib/classroom-coordination";

const router: IRouter = Router();

router.post("/auth/demo-role", async (req, res): Promise<void> => {
  if (!isDemoAccessEnabled()) {
    res.status(404).json({ error: "Not found." });
    return;
  }
  const body = SwitchDemoRoleBody.safeParse(req.body);
  if (!body.success) {
    req.log.warn("Rejected invalid demo role switch");
    res.status(400).json({ error: "The requested demo role is invalid." });
    return;
  }
  const role = body.data.role;
  if (role) {
    res.cookie("tt-classic-role", role, {
      signed: true,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.TT_PORTFOLIO === "true" ? process.env.PUBLIC_ORIGIN?.startsWith("https:") : process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 8 * 60 * 60 * 1000,
    });
  } else {
    res.clearCookie("tt-classic-role", {
      signed: true,
      httpOnly: true,
      sameSite: "lax",
      path: "/",
    });
  }
  const active = await selectDemoUser(req, role);
  if (!active) {
    res.status(role ? 404 : 401).json({
      error: role
        ? "The demo profile is unavailable."
        : "Authentication is required to return to the signed-in account.",
    });
    return;
  }
  res.json(
    SwitchDemoRoleResponse.parse(
      profileForUser(active.user, true, active.demoPersona),
    ),
  );
});

router.post("/auth/demo-exit", (_req, res): void => {
  if (!isDemoAccessEnabled()) {
    res.status(404).json({ error: "Not found." });
    return;
  }
  res.clearCookie("tt-classic-role", {
    signed: true,
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });
  res.sendStatus(204);
});

router.use(requireAuth);

import {syncProfile} from "../lib/profile-sync";
router.get("/auth/me", async (req, res): Promise<void> => {
  const active = await getActiveUser(req);
  if (!active) {
    res.status(401).json({ error: "Authentication is required." });
    return;
  }
  if (!active.demoMode && !active.demoPersona) active.user = await syncProfile(active.user);
  if (active.demoPersona) res.set(classroomRevisionHeader, await getClassroomRevision());
  res.json(
    GetCurrentUserResponse.parse(
      profileForUser(active.user, active.demoMode, active.demoPersona),
    ),
  );
});

export default router;
