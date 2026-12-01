import {useEffect,useMemo,useState} from 'react';
import {AlertCircle,ArrowRight,ChartNoAxesCombined,Download,MapPin,RefreshCw,Search,ShieldCheck} from 'lucide-react';
import {readPunePublished,readNationalDirectory,readNationalPublished,todayIST,latestObservationDate,type PublishedMarket,type PublishedReport,type PublishedRate} from '../infrastructure/publishedMarketClient';
import {href} from './urlEngine';
const fmt=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
function csv(rows:PublishedRate[]){
 const escape=(v:string|number)=>{const s=String(v);return '"'+(/^[\s]*[=+@-]/.test(s)?"'"+s:s).replaceAll('"','""')+'"';};
 const keys=['report_date','market','commodity','variety','grade','min','max','price','unit','price_type','source'] as const;
 const url=URL.createObjectURL(new Blob([[keys.join(','),...rows.map(r=>keys.map(k=>escape(r[k])).join(','))].join('\r\n')],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='krishigo-published-mandi.csv';document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
}
export default function PublishedMandi({national=false}:{national?:boolean}){
 const [directory,setDirectory]=useState<PublishedMarket[]>([]),[directoryError,setDirectoryError]=useState(''),[district,setDistrict]=useState(''),[state,setState]=useState('Maharashtra'),[market,setMarket]=useState(''),[query,setQuery]=useState(''),[manualDate,setManualDate]=useState<string|null>(null),[puneMarket,setPuneMarket]=useState(''),[page,setPage]=useState(1),[retry,setRetry]=useState(0);
 const [data,setData]=useState<PublishedReport|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{if(!national)return;const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;let tries=0;setDirectoryError('');
  async function load(){try{const v=await readNationalDirectory(controller.signal);if(controller.signal.aborted)return;setDirectory(old=>v.length||!old.length?v:old);setDirectoryError('');if(!v.length&&tries++<8)timer=setTimeout(()=>void load(),20000);}catch{if(!controller.signal.aborted){setDirectoryError('National market directory is unavailable. Retry to check the source.');if(tries++<3)timer=setTimeout(()=>void load(),20000);}}}
  void load();return()=>{controller.abort();if(timer!==undefined)clearTimeout(timer);};},[national,retry]);
 useEffect(()=>{setData(null);setError('');},[national,market]);
 useEffect(()=>{
  const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;let attempts=0;
  if(national&&!market){setData(null);setBusy(false);return;}
  setError('');
  async function load(first=false){
   if(first)setBusy(true);
   try{const report=await(national?readNationalPublished(market,controller.signal):readPunePublished(controller.signal));if(controller.signal.aborted)return;setData(old=>report.count||!old?.count?report:old);setError(!report.count?'Source has not published a report yet.':'');
    if((report.refreshDue||report.items.some(row=>row.report_date<todayIST()))&&attempts++<8)timer=setTimeout(()=>void load(),20000);
   }catch(e){if(!controller.signal.aborted){setError(e instanceof Error&&e.message==='market_runtime_unavailable'?'Market collection service is unavailable. Existing prices, if any, remain visible.':'The source did not return a valid market report. Existing prices, if any, remain visible.');if(attempts++<5)timer=setTimeout(()=>void load(),20000);}}
   finally{if(!controller.signal.aborted)setBusy(false);}
  }
  void load(true);return()=>{controller.abort();if(timer!==undefined)clearTimeout(timer);};
 },[national,market,retry]);
 const states=useMemo(()=>[...new Set(directory.map(r=>r.state).filter(Boolean))].sort(),[directory]);
 const districts=useMemo(()=>[...new Set(directory.filter(r=>!state||r.state===state).map(r=>r.district).filter(Boolean))].sort(),[directory,state]);
 const markets=useMemo(()=>directory.filter(r=>(!state||r.state===state)&&(!district||r.district===district)),[directory,state,district]);
 const puneMarkets=useMemo(()=>[...new Set(data?.items.map(r=>r.market)??[])].sort(),[data]);
 const today=todayIST();
 const marketRows=useMemo(()=>(data?.items??[]).filter(r=>!puneMarket||r.market===puneMarket),[data,puneMarket]);
 const date=manualDate??latestObservationDate(marketRows,today);
 const filtered=useMemo(()=>marketRows.filter(r=>(!date||r.report_date===date)&&(!query||[r.commodity,r.market,r.variety,r.grade].join(' ').toLocaleLowerCase().includes(query.toLocaleLowerCase().trim()))),[marketRows,date,query]);
 useEffect(()=>{setPage(1);},[query,date,puneMarket,market]);
 const lastDate=filtered.reduce((d,r)=>r.report_date>d?r.report_date:d,'');
 return <section className="kg-market-page" aria-label="Published mandi rates">
 <div className="kg-market-heading"><div><div className="section-eyebrow">MARKET INTELLIGENCE · PUBLISHED REPORTS</div><h1>{national?'National mandi prices':'Pune APMC mandi prices'}</h1><p>Actual reported wholesale prices. Compare crops, markets and source observation dates.</p></div><button className="btn btn-soft" disabled={busy} onClick={()=>setRetry(v=>v+1)}><RefreshCw size={17}/> Refresh data</button></div>
 <nav className="kg-source-tabs" aria-label="Mandi sources"><a href={href('mandi-pune')} aria-current={!national?'page':undefined}><MapPin size={17}/> Pune APMC</a><a href={href('mandi-india')} aria-current={national?'page':undefined}><ChartNoAxesCombined size={17}/> National mandi rates</a></nav>
 <div className="kg-market-source"><ShieldCheck size={19}/><div><strong>{national?'AGMARKNET / data.gov.in':'Pune APMC'}</strong><small>Published read-only data · no KrishiGo account required</small></div><a href={national?"https://data.gov.in/":"https://apmcpune.in/"} target="_blank" rel="noreferrer">Source <ArrowRight size={15}/></a></div>
 <div className="surface-card kg-market-filters">
 {national&&<><label>State<select value={state} onChange={e=>{setState(e.target.value);setDistrict('');setMarket('');}}><option value="">All states</option>{!states.includes(state)&&state&&<option>{state}</option>}{states.map(x=><option key={x}>{x}</option>)}</select></label><label>District<select value={district} onChange={e=>{setDistrict(e.target.value);setMarket('');}}><option value="">All districts</option>{districts.map(x=><option key={x}>{x}</option>)}</select></label><label>Market<select value={market} onChange={e=>setMarket(e.target.value)}><option value="">Choose a mandi</option>{markets.map(x=><option key={x.id} value={x.id}>{x.name} · {x.records} records</option>)}</select></label></>}
 {!national&&<label>Market<select value={puneMarket} onChange={e=>setPuneMarket(e.target.value)}><option value="">All Pune markets</option>{puneMarkets.map(x=><option key={x}>{x}</option>)}</select></label>}
 <label>Search commodity<div className="kg-search-field"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Crop, variety or market" maxLength={100}/></div></label><label>Observation date<input type="date" max={today} value={date} onChange={e=>setManualDate(e.target.value)}/></label><button type="button" className="btn btn-soft" onClick={()=>setManualDate(null)} disabled={manualDate===null}>Auto latest</button>
 </div>
 {directoryError&&<p className="kg-market-warning" role="alert">{directoryError}</p>}
 {error&&<div className="kg-market-warning" role="alert"><AlertCircle size={20}/><span>{error} Automatic rechecks are limited.</span></div>}
 {busy&&<p role="status" className="kg-market-warning">Reading published market reports…</p>}
 {national&&!market&&!directoryError&&<div className="surface-card kg-empty"><MapPin size={34}/><strong>Select a market to view its published rates</strong><p>{directory.length?directory.length.toLocaleString('en-IN')+' national markets in the source directory.':'Loading available national markets…'}</p></div>}
 {manualDate===null&&date<today&&marketRows.length>0&&<p className="kg-market-warning" role="status">Today's report is not yet available for this selection. Showing the latest published report: {date}. Automatic refresh checks for newer observations.</p>}
 {data?.rejectedCount? <p className="kg-market-warning" role="status">{data.rejectedCount} source rows excluded because they did not pass price, date or unit validation.</p>:null}
 {data?.delivery==='krushiworld'&&<p className="kg-market-warning" role="status">Showing validated published observations via KrushiWorld while the native collection recovers. Original report dates and price units are preserved.</p>}
 {data&&<><div className="kg-overview-cards"><div className="surface-card kg-metric"><small>Matching records</small><strong>{filtered.length.toLocaleString('en-IN')}</strong><p>From published source report</p></div><div className="surface-card kg-metric"><small>Latest observation</small><strong>{lastDate||'Unavailable'}</strong><p>Original report date, not fetch time</p></div><div className="surface-card kg-metric"><small>Price basis</small><strong>{national?'Modal':'Average'}</strong><p>INR · unit shown on each row</p></div></div>
 <div className="surface-card kg-market-table-card"><div className="kg-section-head"><div><h2>Market rates</h2><p>{filtered.length} records · {filtered.filter(r=>r.stale).length} older than one day</p></div><button className="btn btn-soft" disabled={!filtered.length} onClick={()=>csv(filtered)}><Download size={17}/> Export CSV</button></div>
 {filtered.length?<div className="kg-table-scroll" tabIndex={0} aria-label="Scrollable market rates"><table className="kg-rates-table"><thead><tr><th>Commodity / variety</th><th>Market / date</th><th>Minimum</th><th>Maximum</th><th>{national?'Modal':'Average'}</th><th>Unit</th></tr></thead><tbody>{filtered.slice((page-1)*30,page*30).map((r,i)=><tr key={r.market_id+'-'+r.commodity+'-'+r.report_date+'-'+i}><td><strong>{r.commodity}</strong><small>{[r.variety,r.grade].filter(Boolean).join(' · ')||'Not specified'}</small></td><td>{r.market}<small>{r.report_date}{r.stale?' · Older report':''}</small><small>{r.source}</small></td><td>₹{fmt.format(r.min)}</td><td>₹{fmt.format(r.max)}</td><td className="kg-price">₹{fmt.format(r.price)}</td><td>{r.unit}</td></tr>)}</tbody></table></div>:<div className="kg-empty"><ChartNoAxesCombined size={28}/><strong>No matching published rates</strong><p>No sample prices have been inserted.</p></div>}
 <div className="kg-market-pagination"><button className="btn btn-soft" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page} of {Math.max(1,Math.ceil(filtered.length/30))}</span><button className="btn btn-soft" disabled={page*30>=filtered.length} onClick={()=>setPage(p=>p+1)}>Next</button></div></div></>}
 <p className="kg-market-footnote">Prices are observations, not live exchange bids. Pune averages and national modal rates are kept separate. Source availability and synchronization are managed by KrishiGo.</p>
 </section>;
}
