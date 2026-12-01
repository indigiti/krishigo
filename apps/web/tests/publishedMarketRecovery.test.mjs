import test from 'node:test';
import assert from 'node:assert/strict';
import {readPunePublished,readNationalDirectory,readNationalPublished,latestObservationDate} from '../src/infrastructure/publishedMarketClient.ts';
const row={market_id:'main-market-yard',market_name:'Main Market Yard',name_en:'CI Onion',unit:'quintal',date:'2025-01-01',min:100,max:200,average:150,price_type:'average',source:'Pune APMC'};
const national={...row,market_id:'agmarknet-pune-test',price_type:'modal',source:'AGMARKNET / data.gov.in'};
const report=(rows)=>({ok:true,data:{meta:{records:rows.length},count:rows.length,records:rows}});
const dir=(rows)=>({ok:true,data:{count:rows.length,markets:rows}});
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
test('public recovery uses only fixed sibling endpoints without credentials',async t=>{
 const seen=[]; t.mock.method(globalThis,'fetch',async (url,opts)=>{seen.push(url);assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');return url.startsWith('/krishigo/')?response({error:'unavailable'},503):response(report([row]));});
 const out=await readPunePublished();assert.equal(out.count,1);assert.equal(out.delivery,'krushiworld');assert.equal(out.items[0].report_date,'2025-01-01');assert.deepEqual(seen,['/krishigo/api/v1/public-markets/latest','/krushiworld/api/v1/latest']);
});
test('nonempty native observations take priority',async t=>{
 t.mock.method(globalThis,'fetch',async url=>{assert.ok(url.startsWith('/krishigo/'));return response(report([row]));});
 const out=await readPunePublished();assert.equal(out.count,1);assert.equal(out.delivery,undefined);
});
test('empty native directory and selected national market recover, rejecting Pune directory entries',async t=>{
 t.mock.method(globalThis,'fetch',async url=>url.endsWith('/markets')?response(dir(url.startsWith('/krishigo/')?[]:[{market_id:'main-market-yard',name_en:'Pune',records:1},{market_id:national.market_id,name_en:'Pune',state:'Maharashtra',district:'Pune',records:1}])):response(report(url.startsWith('/krishigo/')?[]:[national])));
 const markets=await readNationalDirectory();assert.equal(markets.length,1);assert.equal(markets[0].id,national.market_id);
 const rates=await readNationalPublished(national.market_id);assert.equal(rates.items[0].price_type,'modal');assert.equal(rates.delivery,'krushiworld');
});
test('invalid recovery data cannot become displayed prices',async t=>{
 t.mock.method(globalThis,'fetch',async url=>url.startsWith('/krishigo/')?response({error:'unavailable'},503):response(report([{...row,average:999}])));
 await assert.rejects(readPunePublished(),/market_runtime_unavailable/);
});
test('native empty result remains empty when sibling is unavailable',async t=>{
 t.mock.method(globalThis,'fetch',async url=>url.startsWith('/krishigo/')?response(report([])):response({},503));
 const out=await readPunePublished();assert.equal(out.count,0);assert.equal(out.status,'awaiting_import');
});

test('mixed Pune sibling report retains valid legacy Marathi-unit records and counts rejected rows',async t=>{
 const legacy={market_id:'main-market-yard',market_name_en:'Main Market Yard',name_en:'Tomato',name_mr:'टोमॅटो',unit:'किलो',date:'2025-01-02',min:10,max:30,average:20};
 t.mock.method(globalThis,'fetch',async url=>url.startsWith('/krishigo/')?response({error:'market_storage_or_configuration_unavailable'},503):response(report([legacy,{...legacy,average:100},row])));
 const out=await readPunePublished();assert.equal(out.count,2);assert.equal(out.rejectedCount,1);assert.equal(out.delivery,'krushiworld');assert.equal(out.items[0].unit,'किलो');assert.equal(out.items[0].price,20);
});
test('auto observation date prefers today then most recent earlier date, ignoring future and empty results',()=>{
 const today='2026-12-01';
 const obs=(report_date)=>({report_date});
 assert.equal(latestObservationDate([obs('2026-11-30'),obs(today)],today),today);
 assert.equal(latestObservationDate([obs('2026-11-27'),obs('2026-11-30'),obs('2026-12-02')],today),'2026-11-30');
 assert.equal(latestObservationDate([obs('2026-11-27')],today),'2026-11-27');
 assert.equal(latestObservationDate([],today),today);
});
