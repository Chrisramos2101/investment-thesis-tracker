import { getAuth } from "@clerk/express";
import type { Request, Response, NextFunction } from "express";
import { getActiveUser, getUserById, isAppRole } from "../lib/user-access";
import { isDemoAccessEnabled } from "../lib/demo-config";
import { guardClassroomWrite } from "../lib/classroom-coordination";

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const auth = process.env.TT_PORTFOLIO === "true" ? {userId: null} : getAuth(req);
  const demoAccess =
    isDemoAccessEnabled() &&
    isAppRole(req.signedCookies?.["tt-classic-role"]);
  if (!auth.userId && !demoAccess) {
    res.status(401).json({ error: "Authentication is required." });
    return;
  }
  const active = await getActiveUser(req);
  if (!active) {
    const signedInUser = auth.userId ? await getUserById(auth.userId) : null;
    if (signedInUser?.workspaceStatus === "suspended") {
      res.status(403).json({ error: "Workspace access is suspended." });
      return;
    }
    res.status(401).json({ error: "Authentication is required." });
    return;
  }
  await guardClassroomWrite(req, res, next, active.demoPersona);
}
