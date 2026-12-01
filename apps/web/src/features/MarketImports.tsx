import {loginHref} from './urlEngine';
import {customerMessage,customerStatus} from '../infrastructure/customerMessages';
import {useEffect,useState} from 'react';
import {jsonStagingClient} from '../infrastructure/jsonStagingClient';
type Result=Awaited<ReturnType<typeof jsonStagingClient.marketRates>>;
const syncLabels:Record<string,string>={not_configured:'Waiting for reports',scheduler_unavailable:'Refresh temporarily unavailable',queued:'Refresh queued',syncing:'Background synchronization running',retry_cooldown:'Source failed — retry scheduled',due:'Refresh due',scheduled:'Background scheduler active'};
export default function MarketImports({staff,initialPartition='pune'}:{staff:boolean;initialPartition?:string}){
 const [partition,setPartition]=useState(initialPartition),[market,setMarket]=useState(''),[offset,setOffset]=useState(0),[revision,setRevision]=useState(0);
 const [result,setResult]=useState<Result|null>(null),[status,setStatus]=useState<Awaited<ReturnType<typeof jsonStagingClient.marketStatus>>|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const key=partition==='national'?market:partition;
 useEffect(()=>{
  let active=true;let timer:ReturnType<typeof setTimeout>|undefined;let attempts=0;
  setResult(null);setStatus(null);setError('');
  if(!/^(pune|sugar-wholesale|sugar-tenders|agmarknet-[a-z0-9-]{1,100})$/.test(key)){setBusy(false);return;}
  const read=async(first=false)=>{
   if(first)setBusy(true);
   try{
    const data=await jsonStagingClient.marketRates(key,offset);
    if(!active)return;
    setResult(data);setError('');
    if(staff&&first){try{const s=await jsonStagingClient.marketStatus(key);if(active)setStatus(s);}catch{/* rates remain visible even if status fails */}}
    const state=data.sync?.state;
    // Only bounded background polling for a due/queued/running refresh. Never clear last good data on failure.
    if(data.sync?.enabled&&['queued','syncing','due','scheduler_unavailable'].includes(state??'')&&attempts++<20&&active)timer=setTimeout(()=>void read(),15000);
   }catch(e){if(active)setError(e instanceof Error?e.message:'market_data_unavailable');}
   finally{if(active)setBusy(false);}
  };
  void read(true);return()=>{active=false;if(timer!==undefined)clearTimeout(timer);};
 },[key,offset,revision,staff]);
 return <section className="surface-card connected-results" aria-label="Market data imports">
 <h3>Market reports</h3><p>Published source snapshots, not streaming quotes. Existing prices stay visible while the configured server worker refreshes them.</p>{partition.startsWith('sugar-')&&<p><a href={partition==='sugar-wholesale'?'https://www.chinimandi.com/wholesale-sugar-prices/':'https://www.chinimandi.com/sugar-tender-reports/'} target="_blank" rel="noopener noreferrer">View original ChiniMandi report</a> · Local prices require an authorized provider feed or approved import.</p>}
 <div className="module-controls"><label>Source<select value={partition} disabled={busy} onChange={e=>{setPartition(e.target.value);setOffset(0);}}>
 <option value="pune">Pune APMC</option><option value="national">AGMARKNET</option><option value="sugar-wholesale">Sugar wholesale</option><option value="sugar-tenders">Sugar tenders</option></select></label>
 {partition==='national'&&<label>National market ID<input value={market} disabled={busy} onChange={e=>{setMarket(e.target.value);setOffset(0);}}/></label>}
 <button className="btn btn-soft" disabled={busy||!key} onClick={()=>setRevision(v=>v+1)}>Check data</button></div>
 {error&&<p role="alert">{error==='licensed_market_not_configured'?'Authorized sugar data delivery or public display permission has not been configured.':error==='unauthorized'?<>Restricted reports require an account. <a href={loginHref()}>Sign in</a></>:error==='protected_staging_api_inactive'||error==='protected_runtime_required'?'The market service is not activated. You can visit the original source above for sugar reports.':customerMessage(error)}{result?' · Showing last loaded report':''}</p>}{busy&&<p role="status">Reading snapshot…</p>}
 {result?.sync&&<div role="status"><strong>{syncLabels[result.sync.state]??result.sync.state}</strong>{staff&&<p>Last checked: {result.sync.last_checked_at??'Never'} · {result.sync.last_result??'No completed attempt'}{result.sync.heartbeat_at?' · Scheduler heartbeat: '+result.sync.heartbeat_at:''}</p>}</div>}
 {status&&Object.entries(status.sources).map(([name,s])=><p key={name}>{name}: {s.status} · {s.attempted_at??'No attempt'}</p>)}
 {result&&<><p role="status">{customerStatus(result.status)} · {result.count} records · Imported {result.imported_at??'not yet'}</p>
 {!result.items.length&&<p>No verified report is available. No sample prices are displayed.</p>}
 {result.items.map((r,i)=><article className="connected-record" key={offset+i}><strong>{r.commodity} · {r.market}</strong><p>₹{r.price} / {r.unit} ({r.price_type}) · range ₹{r.min}–₹{r.max} · {r.report_date}{r.stale?' · Stale report':''}</p><small>{r.source}{r.grade?' · '+r.grade:''}{r.tax_basis?' · GST '+r.tax_basis:''}{r.tender_number?' · Tender '+r.tender_number:r.tender_id&&!r.tender_id.startsWith('report-')?' · Tender '+r.tender_id:''}{r.mill_code?' · Mill '+r.mill_code:''}{r.state_zone?' · '+r.state_zone:''}{r.season?' · Season '+r.season:''}{r.rate_ex_gst!==undefined?' · Ex-GST ₹'+r.rate_ex_gst:''}{r.gst_amount!==undefined?' · GST ₹'+r.gst_amount:''}{r.payment_date?' · Pay '+r.payment_date:''}{r.lifting_date?' · Lift '+r.lifting_date:''}</small></article>)}
 <button className="btn btn-soft" disabled={busy||offset===0} onClick={()=>setOffset(Math.max(0,offset-50))}>Previous</button>
 <button className="btn btn-soft" disabled={busy||offset+50>=result.count} onClick={()=>setOffset(offset+50)}>Next</button></>}
 </section>;
}
