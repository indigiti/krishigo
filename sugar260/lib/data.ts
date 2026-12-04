export const labels={'ex-mill':'Ex-mill',wholesale:'Wholesale',retail:'Retail',spot:'Spot',london:'London white','new-york':'New York raw'} as const;
export type Dataset=keyof typeof labels;
export const datasets=Object.keys(labels) as Dataset[];
export type Quote={dataset:Dataset;market:string;grade:string;unit:string;price:number;date:string|null;season?:string;state?:string;mill_code?:string;tax?:string;lifting?:string;payment?:string;contract?:string;change?:string;volume?:number};
export type ReviewData={schema:1;records:Quote[];label?:string;notes?:string[]};
const text=(v:unknown):v is string=>typeof v==='string'&&v.length<=500;
const validDay=(v:unknown)=>v===null||typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export function validate(input:unknown):ReviewData{
 if(!input||typeof input!=='object')throw Error('Invalid dataset');
 const d=input as ReviewData;
 if(d.schema!==1||!Array.isArray(d.records)||d.records.length<1||d.records.length>25000||(d.label!==undefined&&!text(d.label))||(d.notes!==undefined&&(!Array.isArray(d.notes)||d.notes.length>100||!d.notes.every(text))))throw Error('Invalid dataset');
 if(!d.records.every(r=>r&&datasets.includes(r.dataset)&&text(r.market)&&text(r.grade)&&text(r.unit)&&Number.isFinite(r.price)&&r.price>0&&validDay(r.date)&&(['season','state','mill_code','tax','lifting','payment','contract','change'] as const).every(k=>r[k]==null||text(r[k]))&&(!['london','new-york'].includes(r.dataset)||typeof r.contract==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(r.contract))&&(r.volume==null||Number.isFinite(r.volume)&&r.volume>=0)))throw Error('Invalid quotation');
 return d;
}
export const uniq=(a:(string|null|undefined)[])=>[...new Set(a.filter((x):x is string=>!!x))].sort();
export const comparable=(rows:Quote[])=>rows.length>0&&new Set(rows.map(r=>JSON.stringify([r.grade,r.unit,r.season||'',r.tax||'']))).size===1;
export function series(rows:Quote[],futures:boolean,market:string):[string,number][]{
 if(!comparable(rows)||(!futures&&!market))return [];
 const map=new Map<string,number>();for(const r of rows){const key=futures?r.contract:r.date;if(!key)continue;if(futures&&map.has(key))return [];map.set(key,Math.min(map.get(key)??Infinity,r.price))}
 return [...map].sort(([a],[b])=>a.localeCompare(b));
}
