const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const files=JSON.parse(fs.readFileSync(path.join(__dirname,'tools/manifest.json'),'utf8'));
const root=path.join(__dirname,'Portfolio');
function walk(dir=''){
 for(const item of fs.readdirSync(path.join(root,dir),{withFileTypes:true})){
  const key=dir+item.name;
  if(item.isSymbolicLink())throw Error('Link refused: '+key);
  if(key==='.git'&&item.isDirectory())continue;
  if(item.isDirectory())walk(key+'/');
  else if(!Object.hasOwn(files,key))throw Error('Unlisted file: '+key);
 }
}
walk();
for(const [name,expected] of Object.entries(files)){
 if(!/^[A-Za-z0-9_./@-]+$/.test(name)||name.split('/').includes('..')||name.startsWith('/'))throw Error('Invalid path');
 const actual=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex');
 if(actual!==expected)throw Error('Changed file: '+name)
}
console.log(Object.keys(files).length+' portfolio files verified.');
module.exports=Object.keys(files);
