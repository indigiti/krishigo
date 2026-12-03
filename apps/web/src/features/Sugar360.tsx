import {useEffect,useMemo,useState} from 'react';
import {jsonStagingClient} from '../infrastructure/jsonStagingClient';
import {href} from './urlEngine';
import {usdTonne} from '../domain/sugarGeo';
const datasets=[['ex-mill','Ex-mill'],['wholesale','Wholesale'],['retail','Retail'],['spot','Spot'],['london','London white'],['new-york','New York raw']] as const;
type Dataset=typeof datasets[number][0];
type Report=Awaited<ReturnType<typeof jsonStagingClient.sugar360>>;
type Quote=Report['items'][number];
const money=new Intl.NumberFormat('en-IN',{maximumFractionDigits:3});
function PriceTrend({rows}:{rows:Quote[]}){
 const series=useMemo(()=>{const days=new Map<string,number>();for(const r of rows){if(days.has(r.report_date))return [];days.set(r.report_date,r.price);}return [...days].sort(([a],[b])=>a.localeCompare(b));},[rows]);
 if(series.length<2)return null;
 const low=Math.min(...series.map(r=>r[1])),high=Math.max(...series.map(r=>r[1]));
 const times=series.map(r=>Date.parse(r[0])),start=times[0],span=times[times.length-1]-start;
 const points=series.map((r,i)=>(12+(times[i]-start)/span*576)+','+(108-(r[1]-low)/Math.max(high-low,0.0001)*90)).join(' ');
 return <div><p>Selected comparable series · {series[0][0]} to {series[series.length-1][0]} · low {money.format(low)} · high {money.format(high)}</p><svg viewBox="0 0 600 120" role="img" aria-label="Historical price trend" style={{width:'100%',maxHeight:200}}><polyline points={points} stroke="currentColor" strokeWidth="2" fill="none"/></svg></div>;
}
export default function Sugar360(){
 const [dataset,setDataset]=useState<Dataset>('wholesale'),[report,setReport]=useState<Report|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[refresh,setRefresh]=useState(0),[market,setMarket]=useState(''),[day,setDay]=useState(''),[page,setPage]=useState(0);
 useEffect(()=>{let active=true;setReport(null);setError('');setMarket('');setDay('');setPage(0);setBusy(true);
 async function load(){try{const first=await jsonStagingClient.sugar360(dataset);if(!active)return;
 if(!Number.isInteger(first.count)||first.count<0||first.count>25000||first.items.length!==Math.min(first.count,200))throw Error('Invalid report');
 const items=[...first.items],cap=Math.min(first.count,5000);
 for(let offset=200;offset<cap;offset+=200){if(!active)return;const next=await jsonStagingClient.sugar360(dataset,offset);if(!first.snapshot_id||next.snapshot_id!==first.snapshot_id||next.count!==first.count||next.items.length!==Math.min(200,cap-offset))throw Error('Report changed; refresh');items.push(...next.items);}
 if(items.some(r=>r.dataset!==dataset||typeof r.market!=='string'||!Number.isFinite(r.price)||r.price<=0||!/^\d{4}-\d{2}-\d{2}$/.test(r.report_date)))throw Error('Invalid observation');
 if(active)setReport({...first,items});
 }catch(e){if(active)setError(e instanceof Error?e.message:'Market data unavailable');}finally{if(active)setBusy(false);}}
 void load();return()=>{active=false;};},[dataset,refresh]);
 const rows=report?.items??[],markets=[...new Set(rows.map(r=>r.market))].sort();
 const selected=rows.filter(r=>!market||r.market===market);
 const latest=selected.reduce((d,r)=>r.report_date>d?r.report_date:d,'');
 const shown=selected.filter(r=>r.report_date===(day||latest));
 const comparable=market&&new Set(selected.map(r=>[r.grade,r.season,r.unit,r.currency,r.tax_basis].join('|'))).size===1&&dataset!=='london'&&dataset!=='new-york';
 return <section className="surface-card kg-market-page" aria-label="Sugar360 market intelligence">
 <div className="kg-market-heading"><div><div className="section-eyebrow">MARKET INTELLIGENCE · SUGAR360</div><h1>Domestic and global sugar markets</h1><p>Reviewed historical observations, not live executable quotes.</p></div><button className="btn btn-soft" disabled={busy} onClick={()=>setRefresh(v=>v+1)}>Check data</button></div>
 <nav className="kg-source-tabs" aria-label="Sugar360 datasets">{datasets.map(([id,label])=><button key={id} type="button" className="btn btn-soft" aria-pressed={dataset===id} onClick={()=>setDataset(id)}>{label}</button>)}</nav>
 <p><a href={href('sugar-wholesale')}>Existing wholesale reports</a> · <a href={href('sugar-tenders')}>Existing tender explorer</a> · <a href={href('sugar-nearby')}>Nearby sugar mills &amp; rates</a></p>
 {busy&&<p role="status">Reading reviewed observations…</p>}{error&&<p role="alert">Report unavailable or not authorized. No sample prices substituted. {error==='licensed_market_not_configured'?'Publication permission required.':''}</p>}
 {report&&!rows.length&&<p role="status">Awaiting an approved Sugar360 import for this dataset.</p>}
 {report&&rows.length>0&&<>
 <p>{report.count} observations · {report.imported_at?'Imported '+report.imported_at:''}{rows.length<report.count?' · showing first 5,000 observations':''}</p>
 <div className="module-controls"><label>Market / contract<select value={market} onChange={e=>{setMarket(e.target.value);setDay('');setPage(0);}}><option value="">All</option>{markets.map(m=><option key={m}>{m}</option>)}</select></label><label>Observation date<select value={day} onChange={e=>{setDay(e.target.value);setPage(0);}}><option value="">Latest ({latest})</option>{[...new Set(selected.map(r=>r.report_date))].sort().reverse().map(d=><option key={d}>{d}</option>)}</select></label></div>
 {comparable&&<PriceTrend rows={selected}/>}
 {shown.length>0&&new Set(shown.map(r=>[r.grade,r.season,r.unit,r.currency,r.tax_basis].join('|'))).size===1&&<p>Comparable observations: lowest {money.format(Math.min(...shown.map(r=>r.price)))} · highest {money.format(Math.max(...shown.map(r=>r.price)))} · spread {money.format(Math.max(...shown.map(r=>r.price))-Math.min(...shown.map(r=>r.price)))} {shown[0].unit}</p>}
 {(dataset==='london'||dataset==='new-york')&&shown.length>0&&<div><h2>Forward curve · {day||latest}</h2>{[...shown].sort((a,b)=>(a.contract_month||'').localeCompare(b.contract_month||'')).map(r=><p key={r.guid}>{r.contract_month} · {money.format(r.price)} {r.unit} · {usdTonne(r.price,r.unit)===null?'—':money.format(usdTonne(r.price,r.unit)!)} USD/tonne</p>)}</div>}
 <p>{shown.length} quotations on {day||latest}. Units and tax basis shown as reported.</p>
 <div style={{overflowX:'auto'}}><table className="kg-market-table"><thead><tr><th>Market</th><th>Grade / season</th><th>Price</th><th>Tax basis</th><th>Details</th></tr></thead><tbody>{shown.slice(page*50,page*50+50).map(r=><tr key={r.guid}><td>{r.market}<br/><small>{r.state_zone} {r.mill_code}</small></td><td>{r.grade} {r.season}</td><td>{money.format(r.price)} {r.currency==='INR'?'INR / ':''}{r.unit}</td><td>{r.tax_basis}</td><td>{r.contract_month?<>Contract {r.contract_month} · volume {r.volume} · reported change {r.change_raw} (unit unverified)</>:r.mill_code?<>Payment {r.payment_date??'—'} · lifting {r.lifting_date??'—'}</>:'—'}</td></tr>)}</tbody></table></div>
 <button className="btn btn-soft" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</button> <button className="btn btn-soft" disabled={(page+1)*50>=shown.length} onClick={()=>setPage(p=>p+1)}>Next</button>
 </>}
 </section>;
}
