export type ScenarioInputs={stock:number;price:number;change:number;days:number;interest:number;financed:number;storage:number};
export function inventoryScenario(i:ScenarioInputs){
 const {stock,price,change,days,interest,financed,storage}=i;
 if(!Object.values(i).every(Number.isFinite)||stock<=0||stock>1000000||price<=0||price>100000||price+change<=0||days<1||days>365||interest<0||interest>100||financed<0||financed>100||storage<0||storage>100000)return null;
 const q=stock*10,value=q*price,finance=value*(financed/100)*(interest/100)*days/365,other=q*storage,carry=finance+other,exposure=q*change;
 return {q,value,finance,other,carry,exposure,net:exposure-carry,breakEven:price+carry/q};
}
export type ExecutiveQuote={guid:string;dataset:string;report_date:string;market:string;grade:string;unit:string;currency:string;tax_basis:string;price:number;season?:string;mill_code?:string;state_zone?:string;contract_month?:string;payment_date?:string;lifting_date?:string;change_raw?:string;volume?:number};
export function quoteBasis(q:ExecutiveQuote){return JSON.stringify([q.grade,q.season??'',q.unit,q.currency,q.tax_basis,q.payment_date??'',q.lifting_date??''])}
export function latestCohorts(rows:ExecutiveQuote[]){
 const date=rows.reduce((d,r)=>r.report_date>d?r.report_date:d,'');
 const groups=new Map<string,ExecutiveQuote[]>();
 for(const r of rows.filter(r=>r.report_date===date)){const k=quoteBasis(r),g=groups.get(k)??[];g.push(r);groups.set(k,g)}
 return {date,groups:[...groups.entries()].sort((a,b)=>b[1].length-a[1].length)};
}
export function historicalBaseline(rows:ExecutiveQuote[],market:string,basis:string,horizon:number){
 if(!market||!basis||![7,30,90,180,365].includes(horizon))return null;
 const values=new Map<string,number>();const matching=rows.filter(r=>r.market===market&&quoteBasis(r)===basis);
 if(matching.some(r=>r.contract_month||r.dataset==='london'||r.dataset==='new-york'))return null;
 for(const r of matching){if(!/^\d{4}-\d{2}-\d{2}$/.test(r.report_date)||!Number.isFinite(Date.parse(r.report_date))||new Date(r.report_date).toISOString().slice(0,10)!==r.report_date||!Number.isFinite(r.price)||r.price<=0||values.has(r.report_date))return null;values.set(r.report_date,r.price);}
 const dates=[...values.keys()].sort();if(dates.length<2)return null;
 const last=dates[dates.length-1],forecast=values.get(last)!;
 let n=0,totalError=0,absPct=0;
 for(const date of dates){const future=new Date(date+'T00:00:00Z');future.setUTCDate(future.getUTCDate()+horizon);const actual=values.get(future.toISOString().slice(0,10));if(actual===undefined)continue;const err=Math.abs(actual-values.get(date)!);totalError+=err;absPct+=err/actual;n++;}
 return {date:last,forecast,observations:dates.length,testPairs:n,mae:n?totalError/n:null,mape:n?absPct/n*100:null,ready:dates.length>=60&&n>=30};
}
export function importReview(input:unknown):ExecutiveQuote[]{
 if(!input||typeof input!=='object')throw Error('Invalid review file');
 const d=input as {schema?:number;records?:Array<Record<string,unknown>>};
 if(d.schema!==1||!Array.isArray(d.records)||!d.records.length||d.records.length>25000)throw Error('Invalid review schema');
 const fields=['ex-mill','spot','wholesale','retail','london','new-york'];
 const required=(v:unknown)=>typeof v==='string'&&v.length>0&&v.length<=500;
 const optional=(v:unknown)=>v==null||typeof v==='string'&&v.length<=500;
 return d.records.map((r,i)=>{
  if(!r||!fields.includes(String(r.dataset))||!required(r.market)||!required(r.grade)||!required(r.unit)||typeof r.price!=='number'||!Number.isFinite(r.price)||r.price<=0||!['season','state','mill_code','tax','payment','lifting','contract','change'].every(k=>optional(r[k]))||(r.volume!=null&&(typeof r.volume!=='number'||!Number.isFinite(r.volume)||r.volume<0)))throw Error('Invalid review observation');
  const futures=r.dataset==='london'||r.dataset==='new-york';
  if(futures&&(!required(r.contract)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(r.contract))))throw Error('Missing contract month');
  if(!(futures&&r.date===null)&&(typeof r.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||!Number.isFinite(Date.parse(r.date))||new Date(r.date).toISOString().slice(0,10)!==r.date))throw Error('Invalid report date');
  return {guid:'local-review-'+i,dataset:String(r.dataset),report_date:typeof r.date==='string'?r.date:'',market:String(r.market),grade:String(r.grade),unit:String(r.unit),currency:futures?'USD':'INR',tax_basis:String(r.tax??'unknown'),price:r.price,season:String(r.season??''),mill_code:String(r.mill_code??''),state_zone:String(r.state??''),contract_month:futures?String(r.contract):undefined,payment_date:String(r.payment??''),lifting_date:String(r.lifting??''),change_raw:String(r.change??''),volume:typeof r.volume==='number'?r.volume:undefined};
 });
}
