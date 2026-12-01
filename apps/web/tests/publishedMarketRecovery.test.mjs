import test from 'node:test';
import assert from 'node:assert/strict';
import {readPunePublished,readNationalDirectory,readNationalPublished} from '../src/infrastructure/publishedMarketClient.ts';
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
