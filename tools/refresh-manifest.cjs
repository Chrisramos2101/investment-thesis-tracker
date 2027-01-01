const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto'),cp=require('node:child_process');
process.chdir(path.resolve(__dirname,'..'));
const paths=cp.execFileSync('git',['ls-files','-z','--','Portfolio/'],{encoding:'utf8'}).split('\0').filter(Boolean);
if(!paths.includes('Portfolio/Dockerfile'))throw Error('Use a Git checkout with the source tracked');
const hashes={};
for(const p of paths){
 if(!fs.lstatSync(p).isFile()||!/^[a-zA-Z0-9_.@/-]+$/.test(p))throw Error('Review path '+p);
 hashes[p.slice('Portfolio/'.length)]=crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}
fs.writeFileSync('tools/manifest.json',JSON.stringify(hashes,null,2));
