import { clerkClient } from "@clerk/express";
import { and, eq, isNull } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import type { AppUser } from "./user-access";

type Profile = {id:string;firstName?:string|null;lastName?:string|null;username?:string|null};
type Lookup = (id:string)=>Promise<Profile>;
const held = new Map<string,number>();
export function verifiedLabel(id:string,p:Profile) {
  if (p.id!==id) return;
  const full=[p.firstName,p.lastName].map(s=>s?.trim()).filter(Boolean).join(" ");
  const label=(full||p.username||"").trim().replace(/\s+/g," ");
  if(label && !/^user_/i.test(label) && !label.includes("@")) return Array.from(label).slice(0,64).join("");
  return undefined;
}
export async function syncProfile(user:AppUser,lookup:Lookup=id=>clerkClient.users.getUser(id)){
  const id=user.id;
  if(!id.startsWith("user_") || user.closedAt || user.workspaceStatus!=="active" || (held.get(id)??0)>Date.now()) return user;
  if(held.size>=512) held.delete(held.keys().next().value!);
  held.set(id,Date.now()+60000);
  let timer:ReturnType<typeof setTimeout>|undefined;
  try {
    const p=await Promise.race([lookup(id),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error("Timeout")),2500)})]);
    const displayName=verifiedLabel(id,p);
    if(!displayName) return user;
    if(displayName!==user.displayName){
      const [updated]=await db.update(usersTable).set({displayName}).where(and(eq(usersTable.id,id),
        eq(usersTable.workspaceStatus,"active"),isNull(usersTable.closedAt))).returning();
      if(!updated) return user;
      user=updated;
    }
    held.set(id,Date.now()+900000);
  } catch { /* Preserve the stored profile when the identity service is unavailable. */ }
  finally {clearTimeout(timer)}
  return user;
}
