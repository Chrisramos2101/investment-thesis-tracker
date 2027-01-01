// Local account data only. The recovery drill writes exclusively to a fresh database.
import pg from "pg";
import {randomBytes,createHash} from "node:crypto";
import {readFileSync,writeFileSync,existsSync} from "node:fs";
const tables=[
  "user_access_management.users",
  "investment_thesis_management.investment_theses",
  "user_access_management.thesis_permissions",
  "user_access_management.admin_user_audit_events",
  "investment_thesis_management.assumptions",
  "investment_thesis_management.risks",
  "investment_thesis_management.thesis_revisions",
  "research_management.research_evidence"
];
const schema=readFileSync(existsSync("qa/initial.sql")?"qa/initial.sql":"lib/db/drizzle/0000_initial.sql","utf8");
const hash=s=>createHash("sha256").update(s).digest("hex");
async function capture(client){
  const data={};
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  await client.query("SET LOCAL TIME ZONE 'UTC'");
  const list=await client.query("SELECT table_schema||'.'||table_name AS name FROM information_schema.tables WHERE table_type='BASE TABLE' AND table_schema=ANY($1::text[])",[tables.map(t=>t.split('.')[0])]);
  if(list.rowCount!==tables.length || list.rows.some(r=>!tables.includes(r.name)))throw Error("Schema mismatch");
  for(const table of tables){
    const result=await client.query("SELECT row_to_json(t)::text AS entry FROM "+table+" t ORDER BY row_to_json(t)::text COLLATE \"C\"");
    data[table]=result.rows.map(r=>r.entry);
  }
  await client.query("COMMIT");
  return JSON.stringify({version:1,schema:hash(schema),data});
}
async function run(){
  const [mode,path,source="postgres"]=process.argv.slice(2);
  if(process.env.PGHOST!=="127.0.0.1" || !/^(postgres|qa_[a-f0-9]+)$/.test(source)||!["save","verify"].includes(mode))throw Error();
  const admin=new pg.Client({database:source});
  await admin.connect();
  const name="restore_"+randomBytes(12).toString("hex");
  let created=false;
  try{
    let original;
    if(mode==="save"){
      original=await capture(admin);
      writeFileSync(path,JSON.stringify({payload:original,checksum:hash(original)}),{flag:"wx",mode:0o600});
    }
    const {payload,checksum}=JSON.parse(readFileSync(path,"utf8"));
    if(hash(payload)!==checksum || (original && original!==payload))throw Error();
    const {version,schema:signature,data}=JSON.parse(payload);
    if(version!==1 || signature!==hash(schema))throw Error();
    await admin.query("CREATE DATABASE "+name+" TEMPLATE template0");
    created=true;
    const scratch=new pg.Client({database:name});
    await scratch.connect();
    try {
      await scratch.query(schema);
      for(const t of tables){
        const rows=data[t];
        for(let i=0;i<rows.length;i+=250){
          await scratch.query("INSERT INTO "+t+" SELECT * FROM json_populate_recordset(NULL::"+t+",$1::json)",["["+rows.slice(i,i+250).join(",")+"]"]);
        }
      }
      if(await capture(scratch)!==payload)throw Error();
    } finally {await scratch.end()}
  } finally {
    try{if(created)await admin.query("DROP DATABASE "+name+" WITH (FORCE)")}finally{await admin.end()}
  }
  console.log("Backup restore verified across all 8 account tables.");
}
run().catch(e=>{console.error("Account backup verification failed", /^[A-Z0-9]{5}$/.test(e.code)?e.code:"");process.exitCode=1});
