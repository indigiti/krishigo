import {customerMessage} from '../infrastructure/customerMessages';
import {useEffect,useState} from 'react';
import {loginHref} from './urlEngine';
import {jsonStagingClient} from '../infrastructure/jsonStagingClient';
export default function CommodityMarkets({initialExchange='mcx'}:{initialExchange?:string}={}){
 const [registry,setRegistry]=useState<Awaited<ReturnType<typeof jsonStagingClient.commodityRegistry>>|null>(null);
 const [exchange,setExchange]=useState(initialExchange),[commodity,setCommodity]=useState(''),[date,setDate]=useState('');
 const [result,setResult]=useState<Awaited<ReturnType<typeof jsonStagingClient.commodityRates>>|null>(null);
 const [offset,setOffset]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function load(next:number){setBusy(true);setError('');setResult(null);
 try{if(!registry)setRegistry(await jsonStagingClient.commodityRegistry());setResult(await jsonStagingClient.commodityRates(exchange,commodity,date,next));setOffset(next);}
 catch(e){setError(e instanceof Error?e.message:'commodity_data_unavailable');}finally{setBusy(false);}}
 useEffect(()=>{void load(0);},[exchange,commodity,date]);
 return <section className="surface-card connected-results" aria-label="Global commodity markets">
 <h3>Global commodity markets</h3><p>End-of-day futures reports, with prices in their original currency and quotation unit.</p>{exchange==='mcx'&&<p><a href="https://www.mcxindia.com/market-data/bhavcopy" target="_blank" rel="noopener noreferrer">MCX official daily Bhavcopy</a> · Local reports require approved data imports and redistribution rights.</p>}
 <div className="module-controls">
 <label>Exchange<select value={exchange} disabled={busy} onChange={e=>{setExchange(e.target.value);setResult(null);}}>{registry?registry.exchanges.map(x=><option key={x.id} value={x.id}>{x.name} · {x.region}</option>):<option value={initialExchange}>{initialExchange.toUpperCase()}</option>}</select></label>
 <label>Commodity<select value={commodity} disabled={busy} onChange={e=>{setCommodity(e.target.value);setResult(null);}}><option value="">All commodities</option>{registry?.commodities.map(x=><option key={x.id} value={x.id}>{x.id}</option>)}</select></label>
 <label>Historical trading date<input type="date" value={date} disabled={busy} onChange={e=>{setDate(e.target.value);setResult(null);}}/></label>
 <button className="btn btn-soft" disabled={busy} onClick={()=>load(0)}>{registry?'Read prices':'Load exchange registry'}</button></div>
 {error&&<p role="alert">{error==='licensed_market_not_configured'?'Authorized exchange report delivery or public display permission has not been configured.':error==='unauthorized'?<>Restricted reports require an account. <a href={loginHref()}>Sign in</a></>:error==='protected_staging_api_inactive'||error==='protected_runtime_required'?'The market service is not activated. Visit the original exchange report for available data.':customerMessage(error)}</p>}{busy&&<p role="status">Reading approved snapshot…</p>}
 {result&&<><p role="status">{result.status} · {result.count} contracts · {result.trade_date??'No report'}{result.report_age_days!=null?' · '+result.report_age_days+' days old':''}</p>
 {result.count===0&&<p>No approved contract report is available for this selection.</p>}{result.items.map(r=><article className="connected-record" key={r.contract_id}><strong>{r.commodity} · {r.symbol} · expiry {r.expiry}</strong><p>Close {r.close??'—'} · Settlement {r.settlement??'—'} {r.currency} / {r.quote_unit}</p><small>Open {r.open??'—'} · High {r.high??'—'} · Low {r.low??'—'} · Volume {r.volume??'—'} · Open interest {r.open_interest??'—'}</small></article>)}
 <button className="btn btn-soft" disabled={busy||offset===0} onClick={()=>load(Math.max(0,offset-50))}>Previous</button>
 <button className="btn btn-soft" disabled={busy||offset+50>=result.count} onClick={()=>load(offset+50)}>Next</button></>}
 </section>;
}
