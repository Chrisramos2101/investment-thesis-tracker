import test from "node:test";
import assert from "node:assert/strict";
import { app } from "../artifacts/api-server/src/portfolio.ts";
test("two browsers, role switching, cross-origin rejection, reset, revision and exit", async () => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const root = "http://127.0.0.1:" + server.address().port + "/api";
  function browser() {
    const jar = new Map();
    return async (
      path,
      body,
      status = 200,
      origin = process.env.PUBLIC_ORIGIN,
    ) => {
      const res = await fetch(root + path, {
        method: body ? "POST" : "GET",
        headers: {
          origin,
          "content-type": "application/json",
          "x-classroom-revision": "original",
          cookie: [...jar.values()].join("; "),
        },
        body: JSON.stringify(body),
      });
      for (const v of res.headers.getSetCookie())
        jar.set(v.split("=")[0], v.split(";")[0]);
      const txt = await res.text();
      assert.equal(res.status, status, path + " " + txt.slice(0, 150));
      return txt ? JSON.parse(txt) : {};
    };
  }
  const a = browser(),
    b = browser(),
    login = "/auth/demo-role",
    investor = { role: "individual_investor" };
  try {
    await a("/auth/me", undefined, 401);
    await a(login, investor, 403, "https://example.org");
    await Promise.all([a(login, investor), b(login, investor)]);
    for(const symbol of ["MSFT","CRM","NOW"]){await a("/market-data/"+symbol+"/history",undefined,503);await a("/market/"+symbol,undefined,503);}
    const sample = {
      investmentName: "Sample",
      title: "Visitor A only",
      reasoning: "This is a synthetic demonstration.",
      status: "active",
      assumptions: [],
      risks: [],
    };
    const id = (await a("/theses", sample, 201)).id;
    assert.ok(id);
    await a("/theses/" + id);
    await b("/theses/" + id, undefined, 404);
    await b("/classroom/reset", {}, 403);
    await b(login, { role: "system_administrator" });
    await b("/classroom/reset", {});
    await a("/theses/" + id);
    await a(login, { role: "system_administrator" });
    await a("/classroom/reset", {});
    await a(login, investor);
    await a("/theses/" + id, undefined, 404);
    await a("/theses", sample, 409);
    await a("/auth/demo-exit", {}, 204);
    await a("/auth/me", undefined, 401);
    await b("/auth/demo-exit", {}, 204);
  } finally {
    server.close();
  }
});
test("reject ambiguous workspace and redact malformed or oversized bodies",async()=>{
 const server=app.listen(0,"127.0.0.1");
 await new Promise(r=>server.once("listening",r));
 try {
   const root="http://127.0.0.1:"+server.address().port+"/api";
   assert.equal((await fetch(root+"/auth/me",{headers:{"X-TT-Workspace":"unknown"}})).status,400);
   assert.equal((await fetch(root+"/auth/me",{headers:{"X-TT-Workspace":"account"}})).status,401);
   const send=body=>fetch(root+"/auth/demo-role",{method:"POST",body,headers:{origin:process.env.PUBLIC_ORIGIN,"content-type":"application/json"}});
   for(const [body,status] of [['{"sensitive":',400],['{"sensitive":"'+"x".repeat(66000)+'"}',413]]){
     const r=await send(body);assert.equal(r.status,status);assert.doesNotMatch(await r.text(),/sensitive/);
   }
   for(let i=0;i<17;i++){if((await send("{}")).status===429)return}
   assert.fail("Missing rate limit");
 }finally{server.close()}
});
