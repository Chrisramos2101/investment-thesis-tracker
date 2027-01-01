import {Router} from "express";
import {clerkMiddleware} from "@clerk/express";
import {pool} from "@workspace/db";
import router from "./routes";
import {isDemoAccessEnabled} from "./lib/demo-config";
export async function checkAccounts(){
 if(isDemoAccessEnabled()) throw Error("Demo access on account router");
 await pool.query("select 1 from user_access_management.users limit 0");
}
export const accounts=Router();
accounts.use(clerkMiddleware({publishableKey:process.env.CLERK_PUBLISHABLE_KEY!,secretKey:process.env.CLERK_SECRET_KEY!,authorizedParties:[process.env.PUBLIC_ORIGIN!]}));
accounts.use(router);
accounts.use((_req,res)=>{res.sendStatus(404)});
