import { Router, type IRouter } from "express";
import { ResetClassroomDemoResponse } from "@workspace/api-zod";
import { requireAuth } from "../middlewares/requireAuth";
import { getActiveUser } from "../lib/user-access";
import { isDemoAccessEnabled } from "../lib/demo-config";
import { classroomResetMessage, resetClassroomData } from "../lib/classroom-reset";
import { classroomRevisionHeader } from "../lib/classroom-coordination";

const router: IRouter = Router();
router.post("/classroom/reset", requireAuth, async (req, res): Promise<void> => {
  if (!isDemoAccessEnabled()) {
    res.status(404).json({ error: "Classroom demo mode is disabled." });
    return;
  }
  const actor = await getActiveUser(req);
  if (!actor) {
    res.status(401).json({ error: "Authentication is required." });
    return;
  }
  if (actor.user.role !== "system_administrator") {
    res.status(403).json({ error: "System administrator access is required." });
    return;
  }
  try {
    const revision = await resetClassroomData(actor.user.id);
    res.set(classroomRevisionHeader, revision);
    res.json(ResetClassroomDemoResponse.parse({ message: classroomResetMessage }));
  } catch {
    req.log.error("Classroom reset rolled back");
    res.status(503).json({ error: "Classroom demo could not be restored. No partial reset was saved. Please try again." });
  }
});
export default router;
