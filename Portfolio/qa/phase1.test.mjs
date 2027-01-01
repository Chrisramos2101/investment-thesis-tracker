import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {spawnSync} from "node:child_process";
import {dailyBudget} from "../artifacts/api-server/src/lib/budget.ts";
import {syncProfile,verifiedLabel} from "../artifacts/api-server/src/lib/profile-sync.ts";
import {db,usersTable,pool} from "../lib/db/src/index.ts";

test("profile uses matching identity with username fallback",()=>{
  assert.equal(verifiedLabel("user_a",{id:"user_b",username:"Other"}),undefined);
  assert.equal(verifiedLabel("user_a",{id:"user_a",username:"user_a"}),undefined);
  assert.equal(verifiedLabel("user_a",{id:"user_a",username:"test@example.invalid"}),undefined);
  assert.equal(verifiedLabel("user_a",{id:"user_a",username:"sample"}),"sample");
  assert.equal(verifiedLabel("user_a",{id:"user_a",firstName:" Pat ",lastName:"Lee",username:"sample"}),"Pat Lee");
});
test("account display name persists and access is unchanged",async()=>{
  const id="user_phaseone";
  const [user]=await db.insert(usersTable).values({id,username:"phaseone",email:"phaseone@example.invalid",displayName:id,role:"individual_investor"}).returning();
  try {
    const updated=await syncProfile(user,async id=>({id,username:"newlabel"}));
    assert.deepEqual(updated,{...user,displayName:"newlabel"});
    const r=await pool.query("SELECT display_name FROM user_access_management.users WHERE user_id=$1",[id]);
    assert.equal(r.rows[0].display_name,"newlabel");
  } finally { await pool.query("DELETE FROM user_access_management.users WHERE user_id=$1",[id]); }
});
test("lookup failure, demo and suspended users retain their labels",async()=>{
  let calls=0;
  for(const [id,workspaceStatus] of [["demo-admin","active"],["user_b","suspended"],["user_c","active"]]){
    const u={id,workspaceStatus,displayName:"Original"};
    assert.equal(await syncProfile(u,async()=>{calls++;throw Error()}),u);
  }
  assert.equal(calls,1);
});
test("usage survives restart, rolls off and fails closed for invalid records",()=>{
  const dir=mkdtempSync(tmpdir()+"/budget-"),path=dir+"/usage";
  try{
    const reserve=dailyBudget(path);
    for(let i=0;i<20;i++)assert.equal(reserve(1000+i),true);
    assert.equal(dailyBudget(path)(2000),false);
    assert.equal(dailyBudget(path)(86401000),true);
    writeFileSync(path,"invalid");
    assert.equal(dailyBudget(path)(),false);
  }finally{rmSync(dir,{recursive:true})}
});
test("seeded eight-table recovery and corrupt backup rejection",()=>{
  const dir=mkdtempSync(tmpdir()+"/restore-"),path=dir+"/snapshot";
  const url=new URL(process.env.DATABASE_URL);
  assert.match(url.pathname,/^\/qa_[a-f0-9]+$/);
  const env={...process.env,PGHOST:"127.0.0.1",PGPORT:url.port,PGUSER:url.username,PGPASSWORD:url.password};
  const run=mode=>spawnSync(process.execPath,["artifacts/api-server/dist/snapshot.mjs",mode,path,url.pathname.slice(1)],{env,encoding:"utf8"});
  try{
    const result=run("save");
    assert.equal(result.status,0,result.stderr);
    assert.equal(run("verify").status,0);
    const snap=JSON.parse(readFileSync(path));snap.payload+=" ";
    writeFileSync(path,JSON.stringify(snap));
    assert.equal(run("verify").status,1);
  }finally{rmSync(dir,{recursive:true})}
});
test("budget exhaustion prevents an upstream call",async()=>{
 const {createMarketDataProvider}=await import("../artifacts/api-server/src/lib/market-data.ts");
 let calls=0,reason;
 const provider=createMarketDataProvider({apiKey:()=>"fixture",reserve:()=>false,fetcher:async()=>{calls++;throw Error()},onFailure:r=>reason=r});
 assert.equal((await provider.history("AMZN")).isMock,true);
 assert.equal(calls,0);
 assert.equal(reason,"rate_limited");
});
