import {customerMessage} from '../infrastructure/customerMessages';
import {useState} from 'react';
import {jsonStagingClient} from '../infrastructure/jsonStagingClient';
export default function CommodityMarkets({initialExchange='mcx'}:{initialExchange?:string}={}){
 const [registry,setRegistry]=useState<Awaited<ReturnType<typeof jsonStagingClient.commodityRegistry>>|null>(null);
 const [exchange,setExchange]=useState(initialExchange),[commodity,setCommodity]=useState(''),[date,setDate]=useState('');
 const [result,setResult]=useState<Awaited<ReturnType<typeof jsonStagingClient.commodityRates>>|null>(null);
 const [offset,setOffset]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function load(next:number){setBusy(true);setError('');setResult(null);
 try{if(!registry)setRegistry(await jsonStagingClient.commodityRegistry());setResult(await jsonStagingClient.commodityRates(exchange,commodity,date,next));setOffset(next);}
 catch(e){setError(e instanceof Error?e.message:'commodity_data_unavailable');}finally{setBusy(false);}}
 return <section className="surface-card connected-results" aria-label="Global commodity markets">
 <h3>Global commodity markets</h3><p>End-of-day futures reports, with prices in their original currency and quotation unit.</p>
 <div className="module-controls">
 <label>Exchange<select value={exchange} disabled={busy} onChange={e=>{setExchange(e.target.value);setResult(null);}}>{registry?registry.exchanges.map(x=><option key={x.id} value={x.id}>{x.name} · {x.region}</option>):<option value={initialExchange}>{initialExchange.toUpperCase()}</option>}</select></label>
 <label>Commodity<select value={commodity} disabled={busy} onChange={e=>{setCommodity(e.target.value);setResult(null);}}><option value="">All commodities</option>{registry?.commodities.map(x=><option key={x.id} value={x.id}>{x.id}</option>)}</select></label>
 <label>Historical trading date<input type="date" value={date} disabled={busy} onChange={e=>{setDate(e.target.value);setResult(null);}}/></label>
 <button className="btn btn-soft" disabled={busy} onClick={()=>load(0)}>{registry?'Read prices':'Load exchange registry'}</button></div>
 {error&&<p role="alert">{customerMessage(error)}</p>}{busy&&<p role="status">Reading approved snapshot…</p>}
 {result&&<><p role="status">{result.status} · {result.count} contracts · {result.trade_date??'No report'}{result.report_age_days!=null?' · '+result.report_age_days+' days old':''}</p>
 {result.items.map(r=><article className="connected-record" key={r.contract_id}><strong>{r.commodity} · {r.symbol} · expiry {r.expiry}</strong><p>Close {r.close??'—'} · Settlement {r.settlement??'—'} {r.currency} / {r.quote_unit}</p><small>Open {r.open??'—'} · High {r.high??'—'} · Low {r.low??'—'} · Volume {r.volume??'—'} · Open interest {r.open_interest??'—'}</small></article>)}
 <button className="btn btn-soft" disabled={busy||offset===0} onClick={()=>load(Math.max(0,offset-50))}>Previous</button>
 <button className="btn btn-soft" disabled={busy||offset+50>=result.count} onClick={()=>load(offset+50)}>Next</button></>}
 </section>;
}
