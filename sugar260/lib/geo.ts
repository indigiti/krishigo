import type {Quote} from './data';
export type Position={latitude:number;longitude:number};
export type MillLocation=Position&{mill_code:string;state:string;district:string;verified_date:string;source_url:string};
export type PricePin=Position&{id:string;name:string;price:number;max:number;count:number;grade:string;unit:string;tax:string;day:string;kind:'city'|'mill';district?:string};
export const cities:Record<string,Position>=Object.fromEntries(Object.entries({
 Delhi:[28.652,77.231],Kanpur:[26.465,80.35],Kolhapur:[16.705,74.243],Kolkata:[22.563,88.363],Muzaffarnagar:[29.473,77.704],Ahmedabad:[23.026,72.587],Bengaluru:[12.972,77.594],Chennai:[13.088,80.278],Guwahati:[26.176,91.763],Hyderabad:[17.384,78.456],Mumbai:[19.073,72.883],Raipur:[21.233,81.633],Ranchi:[23.348,85.339],Pune:[18.5204,73.8567]
}).map(([k,v])=>[k,{latitude:v[0],longitude:v[1]}]));
export const cityName=(name:string)=>Object.keys(cities).find(k=>k.toLowerCase()===name.trim().toLowerCase())??( /^(bangalore|banglore)$/i.test(name.trim())?'Bengaluru':name.trim());
export const norm=(s:string)=>s.trim().toUpperCase();
export const distance=(a:Position,b:Position)=>{const rad=Math.PI/180,h=Math.sin((b.latitude-a.latitude)*rad/2)**2+Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin((b.longitude-a.longitude)*rad/2)**2;return 6371.0088*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))))};
export function readLocations(raw:string):{locations:MillLocation[];skipped:number}{
 let items:unknown[];
 if(raw.trim().startsWith('{')||raw.trim().startsWith('[')){const d=JSON.parse(raw);items=Array.isArray(d)?d:d.records;}
 else{
  const table:string[][]=[];let row:string[]=[],cell='',quoted=false;
  for(let i=0;i<raw.length;i++){const c=raw[i];if(c==='"'){if(quoted&&raw[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){row.push(cell);cell='';}else if(c==='\n'&&!quoted){row.push(cell.replace(/\r$/,''));table.push(row);row=[];cell='';}else cell+=c;}
  if(quoted)throw Error('Unclosed CSV quote');if(row.length||cell){row.push(cell.replace(/\r$/,''));table.push(row);}
  const headers=table.shift()?.map(s=>s.replace(/^\uFEFF/,'').trim())??[];
  if(new Set(headers).size!==headers.length||!['mill_code','state','district','latitude','longitude','source_url','verified_date'].every(k=>headers.includes(k)))throw Error('Missing registry columns');
  items=table.filter(r=>r.some(Boolean)).map(r=>{if(r.length!==headers.length)throw Error('Incomplete CSV row');return Object.fromEntries(headers.map((h,i)=>[h,r[i]]))});
 }
 if(!Array.isArray(items)||items.length>10000)throw Error('Invalid registry');
 const map=new Map<string,MillLocation>();let skipped=0;
 for(const item of items){
  if(!item||typeof item!=='object')throw Error('Invalid registry row');
  const r=item as Record<string,unknown>;
  if(r.latitude===''||r.longitude===''||r.latitude==null||r.longitude==null){skipped++;continue;}
  const code=typeof r.mill_code==='string'?norm(r.mill_code):'',state=typeof r.state==='string'?r.state.trim():'',district=typeof r.district==='string'?r.district.trim():'';
  const latitude=Number(r.latitude),longitude=Number(r.longitude),verified=typeof r.verified_date==='string'?r.verified_date:'',url=typeof r.source_url==='string'?r.source_url:'';
  if(!/^[A-Z0-9]{1,20}$/.test(code)||!state||!district||state.length>100||district.length>100||!Number.isFinite(latitude)||!Number.isFinite(longitude)||latitude<6||latitude>38||longitude<68||longitude>98||!/^\d{4}-\d{2}-\d{2}$/.test(verified)||!Number.isFinite(Date.parse(verified))||new Date(verified).toISOString().slice(0,10)!==verified||verified>new Date().toISOString().slice(0,10)||!url.startsWith('https://')||url.length>1000)throw Error('Invalid or unreviewed coordinates');
  const parsed=new URL(url);if(parsed.username||parsed.password)throw Error('Invalid evidence URL');
  const loc={mill_code:code,state,district,latitude,longitude,verified_date:verified,source_url:url};
  const old=map.get(code);if(old&&JSON.stringify(old)!==JSON.stringify(loc))throw Error('Conflicting mill locations');
  map.set(code,loc);
 }
 return {locations:[...map.values()],skipped};
}
export function buildPins(rows:Quote[],all:Quote[],locations:MillLocation[]){
 const states=new Map<string,Set<string>>();
 for(const r of all){if(r.dataset!=='ex-mill'||!r.mill_code)continue;const code=norm(r.mill_code);const set=states.get(code)??new Set<string>();if(r.state)set.add(norm(r.state));states.set(code,set);}
 const lookup=new Map(locations.map(x=>[x.mill_code,x]));const pins=new Map<string,PricePin>();let excluded=0;
 for(const r of rows){
  const mill=r.dataset==='ex-mill',code=norm(r.mill_code??''),city=cityName(r.market),loc=mill?lookup.get(code):cities[city];
  if(!loc||(mill&&(!r.state||states.get(code)?.size!==1||norm((loc as MillLocation).state)!==norm(r.state)))){excluded++;continue;}
  const id=mill?code:city,old=pins.get(id),district=mill?(loc as MillLocation).district:undefined;
  if(old){old.price=Math.min(old.price,r.price);old.max=Math.max(old.max,r.price);old.count++;continue;}
  pins.set(id,{id,name:mill?r.market:city,latitude:loc.latitude,longitude:loc.longitude,price:r.price,max:r.price,count:1,grade:r.grade,unit:r.unit,tax:r.tax??'Unknown',day:r.date??'Unknown',kind:mill?'mill':'city',district});
 }
 return {pins:[...pins.values()],excluded};
}
