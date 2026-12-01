import {customerMessage} from '../infrastructure/customerMessages';
import {useEffect,useState,type FormEvent} from 'react';
import {jsonStagingClient as api,type CropSeries,type DemoIdentity} from '../infrastructure/jsonStagingClient';
import {href} from './urlEngine';
export default function CropHistoryWorkspace(){
 const [user,setUser]=useState<DemoIdentity>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [partition,setPartition]=useState('pune'),[q,setQ]=useState(''),[days,setDays]=useState('30'),[selected,setSelected]=useState<CropSeries|null>(null);
 const [series,setSeries]=useState<Awaited<ReturnType<typeof api.cropSeries>>|null>(null),[history,setHistory]=useState<Awaited<ReturnType<typeof api.cropHistory>>|null>(null);
 async function task(fn:()=>Promise<void>){setBusy(true);setError('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Price history unavailable');}finally{setBusy(false);}}
 async function search(page=1){setSelected(null);setHistory(null);setSeries(await api.cropSeries(partition,q,page));}
 async function read(r:CropSeries){setSelected(r);setHistory(null);setHistory(await api.cropHistory(partition,r.id,days));}
 useEffect(()=>{void task(async()=>{try{await api.initialize();setUser((await api.identity()).identity);}finally{setReady(true);}});},[]);
 const points=history?.items??[],low=points.length?Math.min(...points.map(p=>p.min)):0,high=points.length?Math.max(...points.map(p=>p.max)):0;
 const span=Math.max(high-low,1),start=Date.parse(history?.from??''),end=Date.parse(history?.to??'');
 const x=(date:string)=>36+((Date.parse(date)-start)/Math.max(end-start,86400000))*304;
 const y=(price:number)=>12+(high-price)/span*120;
 return <section className="surface-card workspace-form"><h1>Crop price intelligence</h1><p>Compare actual imported physical-market reports for one crop, market, variety, grade and quotation unit. No synthetic backfill, predictions or interpolation over missing reports.</p>
 {error&&<p role="alert">{customerMessage(error)}</p>}{!ready?<p role="status">Checking account…</p>:!user?<p><a href={href('account')}>Sign in</a> to read available reports.</p>:<>
 <form className="workspace-form" onSubmit={(e:FormEvent)=>{e.preventDefault();void task(()=>search());}}>
 <label>Imported market partition<input required maxLength={110} value={partition} onChange={e=>{setPartition(e.target.value);setSeries(null);setHistory(null);setSelected(null);}}/></label><p>Use pune or an existing authorized agmarknet market partition.</p>
 <label>Crop or market search<input maxLength={100} value={q} onChange={e=>setQ(e.target.value)}/></label><button disabled={busy} className="btn btn-primary">Find price series</button></form>
 <label>Report window<select value={days} onChange={e=>{setDays(e.target.value);setHistory(null);}}><option value="7">7 days</option><option value="30">30 days</option><option value="90">90 days</option></select></label>
 {series&&<><p>{series.total} matching series · {series.status}</p>{series.items.map(r=><article className="connected-record" key={r.id}><strong>{r.commodity} · {r.market}</strong><p>{[r.variety,r.grade,r.unit,r.price_type,r.source].filter(Boolean).join(' · ')}</p><button disabled={busy} onClick={()=>void task(()=>read(r))}>Read history</button></article>)}
 <button disabled={busy||(series.page??1)<=1} onClick={()=>void task(()=>search((series.page??1)-1))}>Previous</button><button disabled={busy||(series.page??1)*50>=series.total} onClick={()=>void task(()=>search((series.page??1)+1))}>Next</button></>}
 {selected&&<><h2>{selected.commodity} · {selected.market}</h2><p>{selected.currency}/{selected.unit} · {selected.price_type} · {selected.source}</p>{!history?<button disabled={busy} onClick={()=>void task(()=>read(selected))}>Load selected history</button>:<>
 <p>{history.total} dated reports · {history.snapshots_read??0} snapshots inspected{history.scan_limited?' · scan limit reached, history may be incomplete':''}</p>
 {!points.length?<p>No observed reports in this date window.</p>:<>
 <svg viewBox="0 0 360 155" width="100%" role="img" aria-label="Observed price points and reported minimum and maximum ranges">
 <path d="M36 12V132H340" stroke="currentColor" fill="none" opacity=".5"/><text x="3" y="12" fontSize="9" fill="currentColor">{high}</text><text x="3" y="132" fontSize="9" fill="currentColor">{low}</text>
 {points.map(p=><g key={p.date}><line x1={x(p.date)} x2={x(p.date)} y1={y(p.min)} y2={y(p.max)} stroke="currentColor" opacity=".4"/><circle cx={x(p.date)} cy={y(p.price)} r="3" fill="currentColor"><title>{p.date}: {p.price}</title></circle></g>)}
 <text x="36" y="147" fontSize="9" fill="currentColor">{history.from}</text><text x="340" y="147" textAnchor="end" fontSize="9" fill="currentColor">{history.to}</text></svg>
 {points.map(p=><article className="connected-record" key={p.date}><strong>{p.date} · {p.price}</strong><p>Min {p.min} · Max {p.max}{p.revised_report?' · Report revised':''}</p></article>)}</>}
 </>}</>}
 </>}
 </section>;
}
