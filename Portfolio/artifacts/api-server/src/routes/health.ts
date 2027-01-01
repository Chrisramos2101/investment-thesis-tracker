import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import { isDemoAccessEnabled } from "../lib/demo-config";

const router: IRouter = Router();

router.get(["/healthz", "/health"], (_req, res) => {
  const data = HealthCheckResponse.parse({ status: "ok", demoAccessEnabled: isDemoAccessEnabled() });
  res.set("Cache-Control", "no-store");
  res.json(data);
});

export default router;
