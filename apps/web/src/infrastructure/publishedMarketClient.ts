/** Independent public, read-only data layer. The sibling KrushiWorld application
 * owns acquisition and publication; no account cookies or credentials are invented.
 * Requests remain on this origin and use only its documented public GET routes.
 */
const ROOT='/krushiworld/api/v1';
export type PublishedRate={commodity:string;market:string;market_id:string;price:number;min:number;max:number;unit:string;price_type:'average'|'modal';report_date:string;stale:boolean;source:string;variety:string;grade:string};
export type PublishedReport={status:'published_snapshot'|'awaiting_import';count:number;items:PublishedRate[];refreshDue:boolean};
export type PublishedMarket={id:string;name:string;state:string;district:string;records:number};
type Obj=Record<string,unknown>;
const object=(x:unknown):Obj=>{if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Invalid published market response');return x as Obj;};
function str(x:unknown,required=true):string{
 if((x===undefined||x===null||x==='')&&!required)return '';
 if(typeof x!=='string'||!x.trim()||x.length>240||/[\u0000-\u001f]/.test(x))throw Error('Invalid market label');
 return x.trim();
}
function number(x:unknown):number{
 if(typeof x!=='number'&&(typeof x!=='string'||!/^\d{1,12}(?:\.\d{1,6})?$/.test(x)))throw Error('Invalid published price');
 const n=Number(x);if(!Number.isFinite(n)||n<0||n>1e12)throw Error('Invalid published price');return n;
}
function todayIST(){const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>p.find(x=>x.type===k)?.value).join('-');}
function reportDate(value:unknown){const d=str(value);if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d||d>todayIST())throw Error('Invalid published date');return d;}
function marketId(x:unknown){const id=str(x);if(!/^[a-z0-9-]{1,110}$/.test(id))throw Error('Invalid market identifier');return id;}
async function read(path:string,signal?:AbortSignal){
 const timeout=AbortSignal.timeout(15000);
 const res=await fetch(ROOT+path,{method:'GET',credentials:'same-origin',redirect:'error',cache:'no-store',signal:signal?AbortSignal.any([signal,timeout]):timeout,headers:{Accept:'application/json'}});
 if(!res.ok||!res.headers.get('content-type')?.toLowerCase().includes('application/json'))throw Error('Published KrushiWorld service unavailable');
 const reader=res.body?.getReader();if(!reader)throw Error('Missing published report');
 const decoder=new TextDecoder();let size=0,raw='';
 try{for(;;){const x=await reader.read();if(x.done)break;size+=x.value.byteLength;if(size>16*1024*1024)throw Error('Published report exceeds size limit');raw+=decoder.decode(x.value,{stream:true});}raw+=decoder.decode();}
 finally{await reader.cancel().catch(()=>{});}
 const body=object(JSON.parse(raw));if(body.ok!==true)throw Error('Source report unavailable');return body;
}
export function normalizePublished(body:unknown,selected?:string):PublishedReport{
 const root=object(body);if(root.ok!==true)throw Error('Source report unavailable');
 const data=object(root.data);
 const rows=data.records;
 if(!Array.isArray(rows)||rows.length>25000)throw Error('Invalid published record count');
 const count=selected?data.count:object(data.meta).records;
 if(count!==rows.length)throw Error('Incomplete source response');
 if(selected&&rows.length>=2000)throw Error('Market report may be truncated');
 const items:PublishedRate[]=rows.map(value=>{
  const r=object(value),id=marketId(r.market_id);
  if(selected&&id!==selected)throw Error('Mismatched market');
  const national=selected?.startsWith('agmarknet-')??false;
  const date=reportDate(r.date),min=number(r.min),max=number(r.max),price=number(r.average),unit=str(r.unit);
  if(min>price||price>max||national&&(r.price_type!=='modal'||unit!=='quintal'))throw Error('Invalid published price range or unit');
  if(!national&&r.price_type!==undefined&&r.price_type!==null&&r.price_type!=='average')throw Error('Unexpected Pune price semantics');
  return {market_id:id,market:str(r.market_name||r.market_name_en),commodity:str(r.name_en||r.source_name||r.name_mr),variety:str(r.variety,false),grade:str(r.grade,false),unit,price_type:national?'modal':'average',price,min,max,report_date:date,stale:(Date.parse(todayIST())-Date.parse(date))/86400000>1,source:national?'AGMARKNET via KrushiWorld':'Pune APMC via KrushiWorld'};
 });
 return {status:items.length?'published_snapshot':'awaiting_import',count:items.length,items,refreshDue:root.fallback_due===true||items.length===0};
}
export async function readPunePublished(signal?:AbortSignal){return normalizePublished(await read('/latest',signal));}
export async function readNationalPublished(id:string,signal?:AbortSignal){
 if(!/^agmarknet-[a-z0-9-]{1,100}$/.test(id))throw Error('Invalid national market');
 return normalizePublished(await read('/mandis/'+id+'/rates?limit=2000',signal),id);
}
export async function readNationalDirectory(signal?:AbortSignal):Promise<PublishedMarket[]>{
 const data=object((await read('/markets',signal)).data);
 if(!Array.isArray(data.markets)||data.markets.length>25000||data.count!==data.markets.length)throw Error('Invalid market directory');
 return data.markets.map(v=>object(v)).filter(v=>typeof v.market_id==='string'&&v.market_id.startsWith('agmarknet-')).map(v=>({id:marketId(v.market_id),name:str(v.name_en||v.name),state:str(v.state,false),district:str(v.district,false),records:number(v.records??0)}));
}
