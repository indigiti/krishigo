import {useState} from 'react';
import {jsonStagingClient} from '../infrastructure/jsonStagingClient';
export default function MarketImports({staff,initialPartition='pune'}:{staff:boolean;initialPartition?:string}){
 const [partition,setPartition]=useState(initialPartition),[market,setMarket]=useState('');
 const [offset,setOffset]=useState(0),[result,setResult]=useState<Awaited<ReturnType<typeof jsonStagingClient.marketRates>>|null>(null);
 const [status,setStatus]=useState<Awaited<ReturnType<typeof jsonStagingClient.marketStatus>>|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const key=partition==='national'?market:partition;
 async function load(next:number){setBusy(true);setError('');setResult(null);setStatus(null);
 try{const data=await jsonStagingClient.marketRates(key,next);setResult(data);setOffset(next);
 if(staff)setStatus(await jsonStagingClient.marketStatus(key));}
 catch(e){setError(e instanceof Error?e.message:'market_data_unavailable');}finally{setBusy(false);}}
 return <section className="surface-card connected-results" aria-label="Market data imports">
 <h3>Data Import Engine</h3><p>Published source snapshots, not streaming quotes. Automatic sugar collection is not enabled.</p>
 <div className="module-controls"><label>Source<select value={partition} disabled={busy} onChange={e=>{setPartition(e.target.value);setResult(null);setStatus(null);setOffset(0);}}>
 <option value="pune">Pune APMC</option><option value="national">AGMARKNET</option><option value="sugar-wholesale">Sugar wholesale</option><option value="sugar-tenders">Sugar tenders</option></select></label>
 {partition==='national'&&<label>National market ID<input value={market} disabled={busy} onChange={e=>{setMarket(e.target.value);setResult(null);setStatus(null);}}/></label>}
 <button className="btn btn-soft" disabled={busy||!key} onClick={()=>load(0)}>Read imported data</button></div>
 {error&&<p role="alert">{error}</p>}{busy&&<p role="status">Reading snapshot…</p>}
 {status&&Object.entries(status.sources).map(([name,s])=><p key={name}>{name}: {s.status} · {s.attempted_at??'No attempt'}</p>)}
 {result&&<><p role="status">{result.status} · {result.count} records · Imported {result.imported_at??'not yet'}</p>
 {result.items.map((r,i)=><article className="connected-record" key={offset+i}><strong>{r.commodity} · {r.market}</strong><p>₹{r.price} / {r.unit} ({r.price_type}) · range ₹{r.min}–₹{r.max} · {r.report_date}{r.stale?' · Stale report':''}</p><small>{r.source}{r.grade?' · '+r.grade:''}{r.tax_basis?' · GST '+r.tax_basis:''}{r.tender_id?' · Tender '+r.tender_id:''}{r.payment_date?' · Pay '+r.payment_date:''}{r.lifting_date?' · Lift '+r.lifting_date:''}</small></article>)}
 <button className="btn btn-soft" disabled={busy||offset===0} onClick={()=>load(Math.max(0,offset-50))}>Previous</button>
 <button className="btn btn-soft" disabled={busy||offset+50>=result.count} onClick={()=>load(offset+50)}>Next</button></>}
 </section>;
}
