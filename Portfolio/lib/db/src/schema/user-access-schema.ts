import { pgSchema } from "drizzle-orm/pg-core";

export const userAccess = pgSchema(process.env.TT_PORTFOLIO === "true" ? "pg_temp" : "user_access_management");
