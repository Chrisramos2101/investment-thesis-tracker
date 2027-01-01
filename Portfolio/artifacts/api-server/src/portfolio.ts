import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import express, { type RequestHandler } from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import pinoHttp from "pino-http";
import { visitorDatabase } from "@workspace/db";
import { seedDemoData } from "./lib/seed";
import { isAppRole } from "./lib/user-access";
import { logger } from "./lib/logger";
import router from "./routes";

const origin = process.env.PUBLIC_ORIGIN ?? "";
const secret = process.env.SESSION_SECRET ?? "";
if (
  process.env.TT_PORTFOLIO !== "true" ||
  process.env.CLASSROOM_DEMO_ENABLED !== "true" ||
  ((process.env.ALPHA_VANTAGE_API_KEY || process.env.CLERK_SECRET_KEY || process.env.CLERK_PUBLISHABLE_KEY || process.env.ACCOUNT_DATABASE_URL) && !origin.startsWith("http://127.0.0.1:")) ||
  secret.length < 32 ||
  new URL(origin).origin !== origin ||
  !(origin.startsWith("https://") || /^http:\/\/127\.0\.0\.1:\d+$/.test(origin))
)
  throw Error("Invalid demo configuration");

type Session = {
  db: Awaited<ReturnType<typeof visitorDatabase>>;
  tail: Promise<void>;
  expires: number;
  busy: number;
};
const sessions = new Map<string, Session>();
let pending = 0;
const duration = 20 * 60 * 1000;
function drop(id: string) {
  const s = sessions.get(id);
  if (s) {
    sessions.delete(id);
    void s.db.close();
  }
}
setInterval(() => {
  for (const [id, s] of sessions)
    if (!s.busy && s.expires < Date.now()) drop(id);
}, 30000).unref();
const options = {
  httpOnly: true,
  signed: true,
  sameSite: "strict" as const,
  secure: origin.startsWith("https:"),
  path: "/",
};
const visit: RequestHandler = async (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (!["GET", "HEAD"].includes(req.method) && req.get("origin") !== origin) {
    res.status(403).json({ error: "Use the demo website." });
    return;
  }
  if (["/health", "/healthz"].includes(req.path)) {
    next();
    return;
  }
  if(req.get("X-TT-Workspace")!==undefined && req.get("X-TT-Workspace")!=="account"){res.sendStatus(400);return;}
  if(req.get("X-TT-Workspace")==="account" && !req.path.startsWith("/auth/demo-")){
    if(!accountRouter){res.sendStatus(401);return;}
    await accountRouter(req,res,next);return;
  }
  let id: string = req.signedCookies["tt-classic-visitor"];
  let s = sessions.get(id);
  if (s && s.expires <= Date.now()) {
    if (!s.busy) drop(id);
    s = undefined;
  }
  if (req.path === "/auth/demo-exit") {
    if (s) drop(id);
    res.clearCookie("tt-classic-visitor", options);
    next();
    return;
  }
  if (!s) {
    if (
      req.method !== "POST" ||
      req.path !== "/auth/demo-role" ||
      !isAppRole(req.body?.role)
    ) {
      res.status(401).json({ error: "Choose a demo role to begin." });
      return;
    }
    if (sessions.size + pending >= 8) {
      res.status(503).json({ error: "All demo sessions are in use." });
      return;
    }
    pending++;
    id = randomUUID();
    try {
      const key = id;
      const db = await visitorDatabase(() => drop(key));
      try {
        await db.run(seedDemoData);
      } catch (e) {
        await db.close();
        throw e;
      }
      if (res.destroyed) {
        await db.close();
        return;
      }
      s = {
        db,
        tail: Promise.resolve(),
        expires: Date.now() + duration,
        busy: 0,
      };
      sessions.set(id, s);
      res.cookie("tt-classic-visitor", id, { ...options, maxAge: duration });
    } finally {
      pending--;
    }
  }
  const slot = s;
  if (slot.busy >= 24) {
    res.sendStatus(429);
    return;
  }
  slot.busy++;
  const prev = slot.tail;
  let release!: () => void;
  slot.tail = new Promise<void>((r) => {
    release = r;
  });
  await prev;
  if (res.destroyed || sessions.get(id) !== slot) {
    slot.busy--;
    release();
    if (!res.destroyed) res.sendStatus(401);
    return;
  }
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    // Navigation cancels outstanding reads. Keep this browser session alive.
    if (!res.writableFinished && !["GET","HEAD"].includes(req.method)) drop(id);
    slot.busy--;
    release();
  };
  res.once("finish", finish);
  res.once("close", finish);
  slot.db.run(() => next());
};

let accountRouter: RequestHandler|undefined;
export function attachAccounts(handler:RequestHandler){ accountRouter=handler; }
export const app = express();
app.use((req,res,next)=>{
 if(process.env.TT_CONTAINER==="true" && req.get("host")!==new URL(origin).host){res.sendStatus(403);return;}
 next();
});
app.get("/config.js" ,(_req,res)=>{
  res.type("application/javascript").set("Cache-Control","no-store").send("window.ttKey="+JSON.stringify(accountRouter ? process.env.CLERK_PUBLISHABLE_KEY : null)+";");
});
if (process.env.TRUST_ONE_PROXY === "true") app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(
  helmet({
    crossOriginOpenerPolicy: {policy:"same-origin-allow-popups"},
    strictTransportSecurity: origin.startsWith("https:"),
    contentSecurityPolicy: {
      directives: {
        "upgrade-insecure-requests": origin.startsWith("https:") ? [] : null,
        ...(process.env.CLERK_PUBLISHABLE_KEY ? {
          "script-src":["'self'","https://*.clerk.accounts.dev","https://*.clerk.com","https://challenges.cloudflare.com","blob:"],
          "connect-src":["'self'","https://*.clerk.accounts.dev","https://*.clerk.com","https://clerk-telemetry.com"],
          "worker-src":["'self'","blob:"],
          "frame-src":["'self'","https://*.clerk.accounts.dev","https://*.clerk.com","https://challenges.cloudflare.com"],
          "img-src":["'self'","data:","https:","blob:"]
        }:{}),
        "frame-ancestors": ["'none'"],
        "style-src": [
          "'self'",
          "'unsafe-inline'",
          "https://fonts.googleapis.com",
        ],
        "font-src": ["'self'", "data:", "https://fonts.gstatic.com"],
      },
    },
  }),
);
app.use(
  "/api",
  rateLimit({ windowMs: 60000, limit: 160 }),
  rateLimit({windowMs:60000,limit:45,skip:req=>["GET","HEAD"].includes(req.method),standardHeaders:true,legacyHeaders:false}),
  rateLimit({windowMs:60000,limit:16,skip:req=>!/^\/auth\/demo-role\/?$/i.test(req.path),standardHeaders:true,legacyHeaders:false}),
  pinoHttp({ logger, autoLogging: false,serializers:{req:r=>({id:r.id,method:r.method}),res:r=>({statusCode:r.statusCode})} }),
  express.json({ limit: "64kb" }),
  cookieParser(secret),
  visit,
  router,
  (_req, res) => {
    res.sendStatus(404);
  },
);
const web = resolve("artifacts/thesis-tracker/dist/public");
app.use(express.static(web));
app.get(/.*/, (_req, res) => res.sendFile(resolve(web, "index.html")));
app.use(((err, req, res, _next) => {
  const status=[400,413,415].includes(err?.status)?err.status:500;
  if(status===500) logger.error("Request failed");
  if (!res.headersSent)
    res
      .status(status)
      .json({ error: status===413?"Request too large.":status===500?"Request failed.":"Invalid request." });
}) as express.ErrorRequestHandler);
