import { readFileSync,writeFileSync,renameSync } from "node:fs";
// A single Node server owns this volume. Only reservation times are persisted.
export function dailyBudget(file?:string,limit=20){
  let times:number[]=[];
  return (now=Date.now())=>{
    if(file){
      try { times=JSON.parse(readFileSync(file,"utf8")); }
      catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")return false; times=[]}
    }
    if(!Array.isArray(times)||!times.every(n=>Number.isSafeInteger(n)&&n>=0))return false;
    times=times.filter(t=>t>now-86400000);
    if(times.length>=limit)return false;
    times.push(now);
    if(file){
      writeFileSync(file+".new",JSON.stringify(times),{mode:0o600});
      renameSync(file+".new",file);
    }
    return true;
  }
}
