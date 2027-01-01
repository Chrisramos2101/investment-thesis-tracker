import rateLimit from "express-rate-limit";
import { Router, type IRouter } from "express";
import { AddResearchBody, AddResearchParams, AddResearchResponse } from "@workspace/api-zod";
import { parseResearchUrl, researchUrlError } from "@workspace/api-zod/research-url";
import { getActiveUser } from "../lib/user-access";
import { authorizeThesis } from "../lib/thesis-authorization";
import { addResearch } from "../lib/research-management";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();
router.use(requireAuth);

const researchLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({ error: "Too many research submissions. Please try again later." });
  },
});

router.post(
  "/theses/:thesisId/research",
  researchLimiter,
  async (req, res): Promise<void> => {
    const actor = await getActiveUser(req);
    if (!actor) {
      res.status(401).json({ error: "Authentication is required." });
      return;
    }
    const sourceUrl = parseResearchUrl(req.body?.sourceUrl);
    if (!sourceUrl.success) {
      res.status(400).json({ error: researchUrlError });
      return;
    }
    const params = AddResearchParams.safeParse(req.params);
    const body = AddResearchBody.safeParse({ ...req.body, sourceUrl: sourceUrl.url });
    if (!params.success || !body.success) {
      req.log.warn("Rejected invalid research submission");
      res.status(400).json({ error: "The research entry contains invalid information." });
      return;
    }
    const access = await authorizeThesis(
      actor.user.id,
      params.data.thesisId,
      "contribute",
    );
    if (access.kind === "not-found") {
      req.log.warn(
        { userId: actor.user.id, thesisId: params.data.thesisId },
        "Unauthorized research access attempt",
      );
      res.status(404).json({ error: "Thesis not found." });
      return;
    }
    if (access.kind === "forbidden") {
      req.log.warn(
        { userId: actor.user.id, thesisId: params.data.thesisId },
        "Research contribution denied without contribute access",
      );
      res.status(403).json({ error: "Contribute permission is required for this thesis." });
      return;
    }
    const evidence = await addResearch(
      params.data.thesisId,
      actor.user.id,
      actor.user.displayName,
      body.data,
    );
    res.status(201).json(
      AddResearchResponse.parse({
        id: evidence.id,
        thesisId: evidence.thesisId,
        addedByUserId: evidence.addedByUserId ?? actor.user.id,
        addedByName: evidence.addedByName,
        sourceType: evidence.sourceType,
        title: evidence.title,
        sourceUrl: evidence.sourceUrl,
        summary: evidence.summary,
        dateAdded: evidence.dateAdded,
      }),
    );
  },
);

export default router;
