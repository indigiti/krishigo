import {useEffect,useMemo,useState} from 'react';
import {jsonStagingClient} from '../infrastructure/jsonStagingClient';
import {todayIST} from '../infrastructure/publishedMarketClient';
import {customerMessage} from '../infrastructure/customerMessages';
type Page=Awaited<ReturnType<typeof jsonStagingClient.marketRates>>;
type Tender=Page['items'][number];
const money=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
const fields=['report_date','market','mill_code','state_zone','grade','season','unit','rate_ex_gst','gst_amount','price','tax_basis','payment_date','lifting_date','source','tender_number'] as const;
const text=(v:unknown)=>v==null?'':String(v);
const csvCell=(v:unknown)=>'"'+(/^[\s]*[=+@-]/.test(text(v))?"'"+text(v):text(v)).replaceAll('"','""')+'"';
const xml=(v:unknown)=>text(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function save(rows:Tender[],excel:boolean){
 const values=[fields.map(String),...rows.map(r=>fields.map(k=>r[k]))];
 const csv=values.map(r=>r.map(csvCell).join(',')).join('\r\n');
 const sheet='<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Tender reports"><Table>'+values.map(row=>'<Row>'+row.map(v=>'<Cell><Data ss:Type="'+(typeof v==='number'?'Number':'String')+'">'+xml(v)+'</Data></Cell>').join('')+'</Row>').join('')+'</Table></Worksheet></Workbook>';
 const url=URL.createObjectURL(new Blob([excel?sheet:'\uFEFF'+csv],{type:excel?'application/xml':'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='krishigo-sugar-tenders.'+(excel?'xml':'csv');document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
}
const options=(rows:Tender[],key:keyof Tender)=>[...new Set(rows.map(r=>text(r[key])).filter(Boolean))].sort();
const dateOf=(rows:Tender[],today:string)=>rows.reduce((d,r)=>r.report_date<=today&&r.report_date>d?r.report_date:d,'')||today;
function valid(row:Tender):boolean{
 return !!row&&typeof row.market==='string'&&!!row.market&&typeof row.source==='string'&&!!row.source&&typeof row.unit==='string'&&!!row.unit&&typeof row.grade==='string'&&!!row.grade&&/^\d{4}-\d{2}-\d{2}$/.test(row.report_date)&&Number.isFinite(Date.parse(row.report_date))&&new Date(row.report_date).toISOString().slice(0,10)===row.report_date&&row.report_date<=todayIST()&&[row.price,row.min,row.max].every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0)&&row.min<=row.price&&row.price<=row.max&&['inclusive','exclusive'].includes(row.tax_basis??'')&&row.price_type==='quoted'&&(row.rate_ex_gst==null||row.gst_amount!=null&&Number.isFinite(row.rate_ex_gst)&&Number.isFinite(row.gst_amount)&&row.rate_ex_gst>=0&&row.gst_amount>=0&&row.tax_basis==='inclusive'&&Math.abs(row.rate_ex_gst+row.gst_amount-row.price)<=.011);
}
async function loadAll(history:boolean,active:()=>boolean){
 const first=await jsonStagingClient.marketRates('sugar-tenders',0,200,history);
 if(!Number.isInteger(first.count)||first.count<0||first.count>25000||!Array.isArray(first.items)||first.items.length!==Math.min(200,first.count))throw Error('market_data_unavailable');
 // Bounded client reads: display a disclosed subset if the archive exceeds 5,000 observations.
 const cap=Math.min(first.count,5000),rows=[...first.items];
 for(let offset=200;offset<cap;offset+=200){
  if(!active())throw Error('cancelled');
  const page=await jsonStagingClient.marketRates('sugar-tenders',offset,200,history);
  if(!first.snapshot_id||page.snapshot_id!==first.snapshot_id||page.count!==first.count||page.items.length!==Math.min(200,cap-offset))throw Error('market_data_unavailable');
  rows.push(...page.items);
 }
 if(rows.some(r=>!valid(r)))throw Error('market_data_unavailable');
 return {rows,limited:!!first.history_limited||cap<first.count,sync:first.sync,imported:first.imported_at};
}
export default function SugarTenderIntelligence(){
 const [data,setData]=useState<Awaited<ReturnType<typeof loadAll>>|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0),[history,setHistory]=useState(false);
 const [manual,setManual]=useState<string|null>(null),[state,setState]=useState(''),[mill,setMill]=useState(''),[grade,setGrade]=useState(''),[season,setSeason]=useState(''),[source,setSource]=useState(''),[query,setQuery]=useState(''),[page,setPage]=useState(1);
 const [threshold,setThreshold]=useState(''),[deadline,setDeadline]=useState(2);
 useEffect(()=>{
  let live=true;let timer:ReturnType<typeof setTimeout>|undefined;let attempts=0;
  const read=async(first=false)=>{
   if(first)setBusy(true);
   try{const next=await loadAll(history,()=>live);if(!live)return;setData(old=>next.rows.length||!old?.rows.length?next:old);setError(next.rows.length?'':'No approved tender observations have been imported yet.');
    if(attempts++<8)timer=setTimeout(()=>void read(),30000);
   }catch(e){if(live){setError(e instanceof Error?e.message:'market_data_unavailable');if(attempts++<5)timer=setTimeout(()=>void read(),30000);}}
   finally{if(live)setBusy(false);}
  };void read(true);return()=>{live=false;if(timer!==undefined)clearTimeout(timer);};
 },[history,revision]);
 const all=useMemo(()=>data?.rows??[],[data]);
 const filtered=useMemo(()=>all.filter(r=>(!state||r.state_zone===state)&&(!mill||r.market===mill)&&(!grade||r.grade===grade)&&(!season||r.season===season)&&(!source||r.source===source)&&(!query||[r.market,r.mill_code,r.tender_number,r.grade,r.state_zone].map(text).join(' ').toLowerCase().includes(query.trim().toLowerCase()))),[all,state,mill,grade,season,source,query]);
 const today=todayIST(),date=manual??dateOf(filtered,today);
 const rows=useMemo(()=>filtered.filter(r=>!date||r.report_date===date),[filtered,date]);
 useEffect(()=>setPage(1),[date,state,mill,grade,season,source,query]);
 const series=useMemo(()=>{if(!mill||!grade)return [];const group=filtered.filter(r=>r.tax_basis==='inclusive');const comparable=new Set(group.map(r=>[r.source,r.unit,r.season??''].join('|')));if(comparable.size!==1)return [];const days=new Map<string,number>();for(const r of group)days.set(r.report_date,Math.min(days.get(r.report_date)??Infinity,r.price));return [...days].sort(([a],[b])=>a.localeCompare(b));},[filtered,mill,grade]);
 const units=new Set(rows.map(r=>r.unit+'|'+r.tax_basis));
 const priceMatches=threshold!==''&&Number(threshold)>0&&Number.isFinite(Number(threshold))&&units.size===1?rows.filter(r=>r.price<=Number(threshold)):[];
 const deadlines=rows.filter(r=>[r.payment_date,r.lifting_date].some(d=>d&&d>=today&&(Date.parse(d)-Date.parse(today))/86400000<=deadline));
 const msg=error==='licensed_market_not_configured'?'Mill tender reports are not connected; consult the original publisher for current tenders.':error==='No approved tender observations have been imported yet.'?error:customerMessage(error);
 return <section className="surface-card kg-market-page" aria-label="Sugar tender intelligence">
 <div className="kg-market-heading"><div><div className="section-eyebrow">MARKET INTELLIGENCE · PUBLISHED TENDERS</div><h1>Indian sugar tender reports</h1><p>Actual mill quotations, not live executable offers. Currency INR; original quotation unit retained.</p></div><button className="btn btn-soft" disabled={busy} onClick={()=>setRevision(v=>v+1)}>Check data</button></div>
 <p><a href="https://www.chinimandi.com/sugar-tender-reports/" target="_blank" rel="noopener noreferrer">View original ChiniMandi report</a> · Public display requires approved data rights.</p>
 <div className="module-controls"><label>Observation date<input type="date" max={today} value={date} onChange={e=>setManual(e.target.value)}/></label><button className="btn btn-soft" onClick={()=>setManual(null)} disabled={manual===null}>Auto latest</button>
 <label><input type="checkbox" checked={history} onChange={e=>{setData(null);setHistory(e.target.checked);}}/> Include archived reports</label></div>
 <div className="module-controls">{([['State / zone','state_zone',state,setState],['Mill','market',mill,setMill],['Grade','grade',grade,setGrade],['Season','season',season,setSeason],['Provider','source',source,setSource]] as const).map(([label,key,value,setter])=><label key={key} htmlFor={'tender-filter-'+key}>{label}<select id={'tender-filter-'+key} aria-label={label} value={value} onChange={e=>setter(e.target.value)}><option value="">All</option>{options(all,key).map(v=><option key={v}>{v}</option>)}</select></label>)}<label>Search mill or tender<input maxLength={100} value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
 {busy&&<p role="status">Reading approved snapshots…</p>}{error&&<p role="alert">{msg}{data?.rows.length?' Showing previously loaded observations.':''}</p>}
 {data?.limited&&<p role="status">Archive or download limit reached; only the available bounded subset is displayed and exported.</p>}
 {data?.imported&&<p>Last import: {data.imported} · {data.sync?.state??'Published snapshot'}</p>}
 {manual===null&&date<today&&rows.length>0&&<p role="status">Today's report is not yet available. Showing {date}, the latest available observation date for these filters.</p>}
 <div className="kg-overview-cards"><div className="kg-metric"><small>Matching quotations</small><strong>{rows.length}</strong></div><div className="kg-metric"><small>Lowest quoted rate</small><strong>{rows.length&&units.size===1?'₹'+money.format(Math.min(...rows.map(r=>r.price))):'—'}</strong><small>{units.size===1?[...units][0]:'Select a comparable quotation unit and tax basis'}</small></div><div className="kg-metric"><small>Observation date</small><strong>{rows.length?date||'Multiple dates':'—'}</strong></div></div>
 <div className="module-controls"><button className="btn btn-soft" disabled={!rows.length} onClick={()=>save(rows,false)}>Export CSV</button><button className="btn btn-soft" disabled={!rows.length} onClick={()=>save(rows,true)}>Export Excel XML</button></div>
 {rows.length>0?<div className="kg-table-scroll" tabIndex={0} aria-label="Sugar tender rates"><table className="kg-rates-table"><thead><tr>{['Mill / code','State / grade / season','Report date','Ex-GST','GST','Quoted rate / unit','Payment','Lifting','Source'].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{rows.slice((page-1)*30,page*30).map((r,i)=><tr key={r.tender_id+'-'+i}><td><strong>{r.market}</strong><small>{r.mill_code??'—'} {r.tender_number??''}</small></td><td>{r.state_zone??'—'}<small>{r.grade} · {r.season??'—'}</small></td><td>{r.report_date}{r.stale?' · Older report':''}</td><td>{r.rate_ex_gst!=null?'₹'+money.format(r.rate_ex_gst):'—'}</td><td>{r.gst_amount!=null?'₹'+money.format(r.gst_amount):'—'}</td><td><strong>₹{money.format(r.price)}</strong><small>{r.unit} · {r.tax_basis}</small></td><td>{r.payment_date??'—'}</td><td>{r.lifting_date??'—'}</td><td>{r.source}</td></tr>)}</tbody></table></div>:<p>No verified tender rates match this selection. No sample prices are displayed.</p>}
 <div className="kg-market-pagination"><button className="btn btn-soft" disabled={page<=1} onClick={()=>setPage(v=>v-1)}>Previous</button><span>Page {page} of {Math.max(1,Math.ceil(rows.length/30))}</span><button className="btn btn-soft" disabled={page*30>=rows.length} onClick={()=>setPage(v=>v+1)}>Next</button></div>
 <h2>Historical mill prices</h2><p>Select one mill and grade, and include archived reports. The chart uses the lowest GST-inclusive quotation per day only when source, season and unit match.</p>
 {series.length>1?<div role="img" aria-label="Daily minimum quoted sugar price history"><svg viewBox="0 0 600 180" width="100%" style={{maxWidth:600}}><polyline fill="none" stroke="currentColor" strokeWidth="2" points={series.map(([,v],i)=>[20+i*560/(series.length-1),150-(v-Math.min(...series.map(x=>x[1])))*120/Math.max(1,Math.max(...series.map(x=>x[1]))-Math.min(...series.map(x=>x[1])))].join(',')).join(' ')}/></svg><p>{series[0][0]}: ₹{money.format(series[0][1])} · {series[series.length-1][0]}: ₹{money.format(series[series.length-1][1])}</p></div>:<p>Not enough comparable dated observations.</p>}
 <h2>On-screen alerts</h2><p>Evaluated against the selected report while this page is open; not background notifications.</p><div className="module-controls"><label>Price at or below (INR, selected unit and tax basis)<input type="number" min="0" value={threshold} onChange={e=>setThreshold(e.target.value)}/></label><label>Deadline within days<input type="number" min="0" max="30" value={deadline} onChange={e=>setDeadline(Math.max(0,Math.min(30,Number(e.target.value)||0)))}/></label></div>
 {threshold!==''&&units.size!==1&&<p>Select comparable units and tax basis before evaluating a price alert.</p>}
 <p role="status">{priceMatches.length} price matches · {deadlines.length} quotations with upcoming payment or lifting dates (verify with the mill).</p>
 </section>;
}
