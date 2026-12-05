import test from 'node:test';
import assert from 'node:assert/strict';
import {inventoryScenario,latestCohorts,historicalBaseline,importReview,quoteBasis} from '../src/domain/sugarExecutive.ts';
const quote=(overrides={})=>({guid:'a',dataset:'spot',market:'Delhi',report_date:'2025-01-01',grade:'M30',currency:'INR',unit:'quintal',tax_basis:'exclusive',price:5200,...overrides});
test('inventory exposure and cost are separate; no invalid negative price accepted',()=>{
 const i={stock:25000,price:5200,change:150,days:30,interest:12,financed:100,storage:15};
 const r=inventoryScenario(i);assert.equal(r.value,1300000000);assert.equal(r.exposure,37500000);assert.equal(r.net,r.exposure-r.carry);assert.ok(r.breakEven>5200);assert.equal(inventoryScenario({...i,change:-6000}),null);
 assert.equal(inventoryScenario({...i,financed:0}).finance,0);
});
test('market snapshot does not mix tax, grade, terms or dates',()=>{
 const a=quote(),b=quote({guid:'b',tax_basis:'inclusive'}),c=quote({guid:'c',grade:'S30'}),d=quote({guid:'d',report_date:'2024-12-31'}),e=quote({guid:'e',payment_date:'2025-01-02'});
 const r=latestCohorts([a,b,c,d,e]);assert.equal(r.date,'2025-01-01');assert.equal(r.groups.length,4);assert.ok(r.groups.every(x=>x[1].length===1));
});
test('baseline uses exact dates, refuses duplicate series and does not invent samples',()=>{
 const a=quote(),b=quote({guid:'b',report_date:'2025-01-08',price:5300}),c=quote({guid:'c',report_date:'2025-01-16',price:5400});
 const r=historicalBaseline([a,b,c],'Delhi',quoteBasis(a),7);assert.equal(r.testPairs,1);assert.equal(r.mae,100);assert.equal(r.ready,false);
 assert.equal(historicalBaseline([a,a,b],'Delhi',quoteBasis(a),7),null);
});
test('local JSON review validates and preserves unknown futures dates',()=>{
 const data={schema:1,records:[{dataset:'spot',market:'Delhi',grade:'M30',unit:'INR/q (assumed)',price:5200,date:'2025-01-01'},{dataset:'london',market:'Mar',grade:'white',unit:'USD/tonne',price:500,date:null,contract:'2027-03'}]};
 const r=importReview(data);assert.equal(r.length,2);assert.equal(r[1].report_date,'');assert.equal(r[1].contract_month,'2027-03');assert.throws(()=>importReview({schema:1,records:[{...data.records[0],date:'2025-02-31'}]}));
});