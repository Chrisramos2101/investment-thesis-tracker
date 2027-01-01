// A single local handoff over stdin to docker exec. No secrets baked into image metadata.
import {existsSync,readFileSync,unlinkSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
const file='/tmp/classic.config';
for(let n=0;n<240&&!existsSync(file);n++)await delay(500);
const raw=readFileSync(file,'utf8');
unlinkSync(file);
let keys;
try {keys=JSON.parse(raw)} catch {throw Error("Invalid local configuration")}
if(!keys || typeof keys!=="object" || Array.isArray(keys))throw Error("Invalid settings");
for(const k of ['CLERK_PUBLISHABLE_KEY','CLERK_SECRET_KEY','ALPHA_VANTAGE_API_KEY']){
 if(keys[k] && (typeof keys[k]!=="string" || !/^[A-Za-z0-9_=\-]+$/.test(keys[k]))) throw Error("Invalid local key format");
 if(keys[k])process.env[k]=keys[k];
}
process.env.CLERK_TELEMETRY_DISABLED='1';
await import('../artifacts/api-server/dist/serve.mjs');
