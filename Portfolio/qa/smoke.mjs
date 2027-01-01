import assert from "node:assert/strict";
const origin=new URL(process.argv[2]||"http://127.0.0.1:5181").origin;
const api=origin+'/api';
const home=await fetch(origin);
assert.match(await home.text(),/Thesis Tracker/);
assert.equal((await fetch(api+'/auth/me')).status,401);
const login=await fetch(api+'/auth/demo-role',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({role:'individual_investor'})});
assert.equal(login.status,200);
const cookie=login.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
const headers={cookie,origin};
try{
 const me=await fetch(api+'/auth/me',{headers});
 assert.equal((await me.json()).role,'individual_investor');
 assert.equal((await fetch(api+'/users',{headers})).status,403);
 for(const symbol of (process.argv.includes('--prices') ? ['MSFT','CRM','NOW'] : [])){
 const response=await fetch(api+'/market-data/'+symbol+'/history',{headers});
 if(response.status===503){console.log(symbol,'price unavailable');continue}
 assert.equal(response.status,200);
 const h=await response.json();
 assert.equal(h.isMock,false); assert.equal(h.provider,'Alpha Vantage');assert.equal(h.symbol,symbol);
 assert.equal(h.prices.at(-1).close,h.latestClose);assert.equal(h.prices.at(-1).date,h.latestDate);
 if(h.prices.length>1)assert.ok(Math.abs((h.latestClose/h.prices.at(-2).close-1)*100-h.dailyChangePercent)<0.0051);
 console.log(symbol,h.latestDate,h.latestClose,h.dailyChangePercent);
 }
}finally{assert.equal((await fetch(api+'/auth/demo-exit',{headers,method:'POST'})).status,204)}
assert.equal((await fetch(api+'/auth/me',{headers})).status,401);
console.log('Demo login, access restrictions, logout passed.');
