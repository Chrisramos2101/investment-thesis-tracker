import test from 'node:test';
import assert from 'node:assert/strict';
import { withTicker, tickerOf, pulse, personLabel } from './ticker';

test('reads saved tickers without migrating rows',()=>{
 assert.equal(tickerOf('Amazon (AMZN)'),'AMZN');
 assert.equal(tickerOf('Example (ibm) '),'IBM');
 assert.equal(tickerOf('ServiceNow'),'NOW');
 assert.equal(tickerOf('Salesforce'),'CRM');
 assert.equal(tickerOf('Example LLC'),undefined);
 assert.equal(tickerOf('Example (ABC&X)'),undefined);
});
test('ticker entry replaces an existing suffix and respects the company field limit',()=>{
 assert.equal(withTicker('Amazon (AMZN)','amzn'),'Amazon (AMZN)');
 assert.equal(withTicker('Example (OLD)','new'),'Example (NEW)');
 assert.equal(withTicker('Example','BAD/'), '');
 assert.equal(withTicker('x'.repeat(140),'IBM'),'');
 assert.equal(withTicker('Other',''),'Other');
});
test('personal pulse deduplicates and skips archived theses, demos retain original list',()=>{
 const rows=['Amazon (AMZN)','Amazon','Example (IBM)','Example (SPY)','Example (QQQ)','Example (ABC)'].map((investmentName,i)=>({investmentName,status:i===3?'archived':'active',updatedAt:'2026-01-0'+(i+1)}));
 assert.deepEqual(pulse(rows,false).map(x=>x.symbol),['ABC','QQQ','IBM']);
 assert.equal(pulse(rows.slice(0,2),false).length,1);
 assert.deepEqual(pulse(rows,true).map(x=>x.symbol),['MSFT','CRM','NOW']);
});
test('bylines distinguish the signed-in author from others without exposing technical IDs',()=>{
 assert.equal(personLabel('user_a','user_a','A Name','user_a'),'A Name');
 assert.equal(personLabel('user_b','user_a','A Name','user_b'),'Researcher');
 assert.equal(personLabel('user_a','user_a',''),'You');
 assert.equal(personLabel('Clara Morgan','user_a','A Name'),'Clara Morgan');
});
