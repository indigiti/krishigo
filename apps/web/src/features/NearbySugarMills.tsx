import {lazy,Suspense,useEffect,useMemo,useState} from 'react';
import {jsonStagingClient} from '../infrastructure/jsonStagingClient';
import {distanceKm,gradeKey,landedEstimate,quintalPrice,validCoordinates,type Coordinates} from '../domain/sugarGeo';
import {href} from './urlEngine';
const MillMap=lazy(()=>import('./SugarMillMap'));
type Quote=Awaited<ReturnType<typeof jsonStagingClient.sugar360>>['items'][number];
const origins=[{name:'Pune',latitude:18.5204,longitude:73.8567},{name:'Kolhapur',latitude:16.705,longitude:74.2433},{name:'Nashik',latitude:19.9975,longitude:73.7898},{name:'Solapur',latitude:17.6599,longitude:75.9064},{name:'Ahmednagar',latitude:19.0952,longitude:74.7496},{name:'Belagavi',latitude:15.8497,longitude:74.4977}];
const savedThreshold=()=>{try{return localStorage.getItem('kg-sugar360-threshold')||'';}catch{return '';}};
const fmt=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
export default function NearbySugarMills(){
 const [quotes,setQuotes]=useState<Quote[]>([]),[busy,setBusy]=useState(true),[error,setError]=useState(''),[limited,setLimited]=useState(false),[refresh,setRefresh]=useState(0);
 const [origin,setOrigin]=useState<Coordinates>(origins[0]),[city,setCity]=useState('Pune'),[locError,setLocError]=useState(''),[radius,setRadius]=useState(100),[grade,setGrade]=useState('M30'),[season,setSeason]=useState(''),[day,setDay]=useState(''),[district,setDistrict]=useState(''),[sort,setSort]=useState('distance'),[factor,setFactor]=useState('1.25'),[freight,setFreight]=useState(''),[other,setOther]=useState('0'),[map,setMap]=useState(false),[selected,setSelected]=useState(''),[maxPrice,setMaxPrice]=useState(savedThreshold),[roadKm,setRoadKm]=useState<Record<string,string>>({});
 useEffect(()=>{try{localStorage.setItem('kg-sugar360-threshold',maxPrice);}catch{}},[maxPrice]);
 useEffect(()=>{setRoadKm({});},[origin.latitude,origin.longitude]);
 useEffect(()=>{let active=true;setBusy(true);setError('');async function load(){try{const first=await jsonStagingClient.sugar360('ex-mill');const cap=Math.min(first.count,5000);if(!Number.isInteger(first.count)||first.count<0||first.count>25000||first.items.length!==Math.min(first.count,200))throw Error();
 const items=[...first.items];for(let offset=200;offset<cap;offset+=200){if(!active)return;const next=await jsonStagingClient.sugar360('ex-mill',offset);if(!first.snapshot_id||next.snapshot_id!==first.snapshot_id||next.count!==first.count||next.items.length!==Math.min(200,cap-offset))throw Error();items.push(...next.items);}
 if(items.some(r=>r.dataset!=='ex-mill'||!r.mill_code||!Number.isFinite(r.price)||r.price<=0||!/^\d{4}-\d{2}-\d{2}$/.test(r.report_date)))throw Error();
 if(active){setQuotes(items);setLimited(first.count>cap);}
 }catch{if(active)setError('Authorized mill quotations are unavailable.');}finally{if(active)setBusy(false);}}void load();return()=>{active=false;};},[refresh]);
 const seasons=[...new Set(quotes.map(q=>q.season).filter((s):s is string=>!!s))].sort().reverse();
 const activeSeason=season||seasons[0]||'';
 const candidates=quotes.filter(q=>q.season===activeSeason&&gradeKey(q.grade)===grade&&q.currency==='INR'&&q.tax_basis==='inclusive');
 const latest=candidates.reduce((d,q)=>q.report_date>d?q.report_date:d,'');
 const activeDay=day||latest;
 const dated=candidates.filter(q=>q.report_date===activeDay);
 const mapped=dated.filter(q=>q.location&&validCoordinates(q.location));
 const districts=[...new Set(mapped.map(q=>q.location!.district))].sort();
 const rows=useMemo(()=>{const mills=new Map<string,{quote:Quote;distance:number;price:number;landed:number|null}>();
 for(const q of mapped){const loc=q.location!;if(district&&loc.district!==district)continue;
  const price=quintalPrice(q.price,q.unit),distance=distanceKm(origin,loc);if(price===null||distance>radius)continue;
  const old=mills.get(q.mill_code!);if(old&&(old.price<price||(old.price===price&&old.quote.guid<q.guid)))continue;
  const entered=roadKm[q.mill_code!]??'';const route=entered.trim()!==''&&Number.isFinite(Number(entered))&&Number(entered)>=distance?Number(entered):null;
  const landed=freight.trim()===''||factor.trim()===''||other.trim()===''?null:landedEstimate(price,route??distance,route===null?Number(factor):1,Number(freight),Number(other));
  mills.set(q.mill_code!,{quote:q,distance,price,landed});
 }
 return [...mills.values()].sort((a,b)=>sort==='price'?a.price-b.price:sort==='landed'?(a.landed??Infinity)-(b.landed??Infinity)||a.distance-b.distance:a.distance-b.distance);
 },[mapped,origin,radius,district,freight,factor,other,sort,roadKm]);
 const markers=useMemo(()=>rows.map(r=>({latitude:r.quote.location!.latitude,longitude:r.quote.location!.longitude,code:r.quote.mill_code!,name:r.quote.market,label:'₹'+fmt.format(r.price)+'/q'})),[rows]);
 const profile=selected?quotes.filter(q=>q.mill_code===selected&&q.season===activeSeason&&gradeKey(q.grade)===grade&&q.tax_basis==='inclusive'&&q.currency==='INR'&&quintalPrice(q.price,q.unit)!==null):[];
 const threshold=maxPrice.trim()!==''&&Number.isFinite(Number(maxPrice))&&Number(maxPrice)>0?Number(maxPrice):null;
 function locate(){setLocError('');if(!navigator.geolocation){setLocError('Location unavailable; select a city.');return;}navigator.geolocation.getCurrentPosition(p=>{setOrigin({latitude:p.coords.latitude,longitude:p.coords.longitude});setCity('current');setMap(false);},()=>setLocError('Location denied or unavailable; select a city.'),{enableHighAccuracy:false,timeout:10000,maximumAge:300000});}
 return <section className="surface-card kg-market-page" aria-label="Nearby sugar mills">
 <div className="kg-market-heading"><div><div className="section-eyebrow">SUGAR360 · GEOGRAPHIC INTELLIGENCE</div><h1>Nearby sugar mills and rates</h1><p>Compare verified mill locations and same-date, same-grade, same-season quotations. Not executable offers.</p></div><button className="btn btn-soft" disabled={busy} onClick={()=>setRefresh(v=>v+1)}>Refresh quotes</button></div>
 <p><a href={href('sugar')}>Sugar360 overview</a> · <a href={href('sugar-tenders')}>Tender reports</a></p>
 <div className="module-controls"><label>Origin city<select value={city} onChange={e=>{const c=origins.find(x=>x.name===e.target.value);if(c){setCity(c.name);setOrigin(c);setMap(false);}}}>{origins.map(c=><option key={c.name}>{c.name}</option>)}{city==='current'&&<option value="current">Current location</option>}</select></label><button className="btn btn-soft" onClick={locate}>Use my location</button><label>Radius<select value={radius} onChange={e=>setRadius(Number(e.target.value))}>{[25,50,100,150,250,500].map(n=><option key={n} value={n}>{n} km</option>)}</select></label>
 <label>Grade<select value={grade} onChange={e=>{setGrade(e.target.value);setDay('');setDistrict('');setSelected('');}}>{[...new Set(['M30','S30',...quotes.map(q=>gradeKey(q.grade))])].map(g=><option key={g}>{g}</option>)}</select></label>
 <label>Season<select value={activeSeason} onChange={e=>{setSeason(e.target.value);setDay('');setDistrict('');setSelected('');}}>{seasons.map(s=><option key={s}>{s}</option>)}</select></label>
 <label>Report date<select value={day} onChange={e=>{setDay(e.target.value);setDistrict('');}}><option value="">Latest ({latest||'none'})</option>{[...new Set(candidates.map(q=>q.report_date))].sort().reverse().map(d=><option key={d}>{d}</option>)}</select></label>
 <label>District<select value={district} onChange={e=>setDistrict(e.target.value)}><option value="">All districts</option>{districts.map(d=><option key={d}>{d}</option>)}</select></label>
 <label>Sort<select value={sort} onChange={e=>setSort(e.target.value)}><option value="distance">Nearest</option><option value="price">Lowest quote</option><option value="landed">Lowest estimated landed cost</option></select></label></div>
 <p>Location remains in browser memory. No location is sent to KrishiGo. Loading the optional external map discloses the viewed area; opening directions sends the selected origin and destination to the external routing service.</p>{locError&&<p role="alert">{locError}</p>}
 <details><summary>Procurement cost estimate and on-screen price threshold</summary><div className="module-controls"><label>Road distance multiplier<input type="number" min="1" step=".05" value={factor} onChange={e=>setFactor(e.target.value)}/></label><label>Freight ₹ per tonne-km<input type="number" min="0" value={freight} onChange={e=>setFreight(e.target.value)}/></label><label>Other costs ₹ per quintal<input type="number" min="0" value={other} onChange={e=>setOther(e.target.value)}/></label><label>Maximum quote ₹/quintal<input type="number" min="0" value={maxPrice} onChange={e=>setMaxPrice(e.target.value)}/></label></div><p>Estimated road distance = straight-line distance × multiplier. Open directions explicitly and enter a confirmed road distance to replace the estimate. No verified truck route, freight tariff, or tax-credit treatment is inferred.</p></details>
 {busy&&<p role="status">Reading approved quotes…</p>}{error&&<p role="alert">{error} Previously loaded observations, if any, retain their dates.</p>}{limited&&<p>Only the first 5,000 observations are loaded; coverage is partial.</p>}
 <p>{rows.length} nearby mills · {new Set(dated.filter(q=>!q.location).map(q=>q.mill_code)).size} mills with unmatched locations excluded · {activeDay||'No report'}</p>
 {threshold!==null&&<p role="status">{rows.filter(r=>r.price<=threshold).length} mills at or below your threshold (saved on this browser; checked only while using this page).</p>}
 {!rows.length&&!busy&&<p>No verified mill locations with matching authorized rates in this selection. Import reviewed locations and quotations or expand the radius.</p>}
 {rows.length>0&&<><h2>District summary</h2><div className="module-controls">{[...new Set(rows.map(r=>r.quote.location!.district))].sort().map(d=>{const group=rows.filter(r=>r.quote.location!.district===d);return <button key={d} className="btn btn-soft" onClick={()=>setDistrict(d)}>{d}: {group.length} mills · from ₹{fmt.format(Math.min(...group.map(r=>r.price)))}/q</button>;})}</div><button className="btn btn-soft" onClick={()=>setMap(v=>!v)}>{map?'Hide map':'Load OpenStreetMap'}</button>{map&&<Suspense fallback={<p>Loading map…</p>}><MillMap origin={origin} mills={markers} onSelect={setSelected}/></Suspense>}
 <div style={{overflowX:'auto'}}><table className="kg-market-table"><thead><tr><th>Mill / district</th><th>Straight-line km</th><th>Lowest quote ₹/q</th><th>Est. landed ₹/q</th><th>Road distance</th><th>Location</th></tr></thead><tbody>{rows.map(r=>{const q=r.quote,l=q.location!;return <tr key={q.mill_code}><td><button className="btn btn-soft" onClick={()=>setSelected(q.mill_code!)}>{q.market}</button><br/><small>{l.district} · {q.mill_code}</small></td><td>{fmt.format(r.distance)}</td><td>{fmt.format(r.price)}</td><td>{r.landed===null?'—':fmt.format(r.landed)}</td><td><a target="_blank" rel="noopener noreferrer" href={'https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route='+encodeURIComponent(origin.latitude+','+origin.longitude+';'+l.latitude+','+l.longitude)}>Directions (external)</a><br/><label>Confirmed road km<input type="number" min={r.distance} step=".1" value={roadKm[q.mill_code!]??''} onChange={e=>setRoadKm(v=>({...v,[q.mill_code!]:e.target.value}))}/></label>{roadKm[q.mill_code!]&&Number(roadKm[q.mill_code!])<r.distance&&<small>Below straight-line distance; estimate used.</small>}</td><td><a target="_blank" rel="noopener noreferrer" href={'https://www.openstreetmap.org/?mlat='+l.latitude+'&mlon='+l.longitude+'#map=15/'+l.latitude+'/'+l.longitude}>Open map</a><br/><small>Reviewed {l.verified_date}</small></td></tr>;})}</tbody></table></div></>}
 {selected&&<section><h2>Mill profile · {profile[0]?.market||selected}</h2><button className="btn btn-soft" onClick={()=>setSelected('')}>Close profile</button><p>Matching historical observations; multiple quotations per date remain separate.</p>{profile.slice(0,100).map(q=><p key={q.guid}>{q.report_date} · {fmt.format(q.price)} {q.unit} · lifting {q.lifting_date||'—'}</p>)}{profile.length>100&&<p>Showing first 100 quotations.</p>}</section>}
 </section>;
}
