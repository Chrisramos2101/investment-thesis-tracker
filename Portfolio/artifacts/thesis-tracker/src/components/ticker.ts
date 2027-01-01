const known = new Map(Object.entries({
  microsoft:'MSFT',salesforce:'CRM',servicenow:'NOW',amazon:'AMZN',
  apple:'AAPL',nvidia:'NVDA',tesla:'TSLA',costco:'COST'
}));
const suffix=/\(([a-z]{1,5})\)$/i;
const ticker=/^[A-Z]{1,5}$/;
export function tickerOf(company:string){
  const text=company.trim();
  return text.match(suffix)?.[1]?.toUpperCase() ?? known.get(text.toLowerCase())
    ?? (text.startsWith('$') && ticker.test(text.slice(1)) ? text.slice(1) :
      [...known.values()].includes(text) ? text : undefined);
}
export function withTicker(company:string,input:string){
  const symbol=input.trim().toUpperCase();
  if(symbol && !ticker.test(symbol))return '';
  const name=company.trim();
  const base=name.replace(suffix,'').trim();
  const result=symbol ? base+' ('+symbol+')' : name;
  return base && result.length<=140 ? result : '';
}
export function pulse(theses:ReadonlyArray<{investmentName:string;status:string;updatedAt:string}>,demo:boolean){
  const entries=new Map<string,string>();
  if(demo)for(const [symbol,label] of [['MSFT','Microsoft'],['CRM','Salesforce'],['NOW','ServiceNow']] as const)entries.set(symbol,label);
  for(const t of [...theses].sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt))){
    if(entries.size===3)break;
    const symbol=tickerOf(t.investmentName);
    if(symbol && t.status!=='archived' && !entries.has(symbol))
      entries.set(symbol,t.investmentName.trim().replace(suffix,'').trim() || symbol);
  }
  return Array.from(entries,([symbol,label])=>({symbol,label}));
}
export function personLabel(raw:string,viewer?:string,mine?:string,id?:string){
  if(viewer && (id ?? raw)===viewer)return mine || 'You';
  return !raw || /^user_/i.test(raw) || raw.includes('@') ? 'Researcher' : raw;
}
