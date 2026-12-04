import {useEffect,useState} from 'react';
import {jsonStagingClient} from '../infrastructure/jsonStagingClient';
import {href} from './urlEngine';
const choices=['ex-mill','wholesale','retail','spot','london','new-york','locations'];
type Job=Awaited<ReturnType<typeof jsonStagingClient.sugar360ImportStatus>>;
const metadata=(d:string)=>d==='london'?['USD/tonne','not-applicable']:d==='new-york'?['US-cent/lb','not-applicable']:d==='retail'?['kg','inclusive']:d==='spot'?['quintal','unknown']:['quintal','inclusive'];
export default function Sugar360Admin(){
 const [dataset,setDataset]=useState('ex-mill'),[text,setText]=useState(''),[unit,setUnit]=useState('quintal'),[tax,setTax]=useState('inclusive'),[date,setDate]=useState(''),[publish,setPublish]=useState(false),[verified,setVerified]=useState(false),[job,setJob]=useState<Job|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let active=true;setJob(null);setError('');async function read(){try{const data=await jsonStagingClient.sugar360ImportStatus(dataset);if(active)setJob(data);}catch{if(active)setError('Cannot read import inbox; administrator session and private runtime are required.');}}void read();const timer=setInterval(()=>void read(),10000);return()=>{active=false;clearInterval(timer);};},[dataset]);
 const queued=job?.status==='queued_preview'||job?.status==='queued_approval';
 async function submit(action:string){setBusy(true);setError('');try{
 const body=action==='preview'?{action,dataset,text,unit,tax,quote_date:date,public:publish}:{action,dataset,id:job?.id,sha256:job?.result?.sha256};
 const result=await jsonStagingClient.sugar360ImportAction(body);setJob(result);if(action==='preview'){setText('');setVerified(false);}
 }catch(e){setError(e instanceof Error?e.message:'Import request failed');}finally{setBusy(false);}}
 return <section className="surface-card kg-market-page" aria-label="Sugar360 import administration"><h1>Sugar360 import administration</h1><p>Private administrator inbox. The installed server cron validates and previews the report, then applies your explicit approval. No browser request launches a shell command.</p><p><a href={href('sugar')}>Market explorer</a></p>
 <div className="module-controls"><label>Dataset<select disabled={busy} value={dataset} onChange={e=>{const d=e.target.value;setDataset(d);const [u,t]=metadata(d);setUnit(u);setTax(t);setText('');setDate('');setVerified(false);setPublish(false);}}>{choices.map(d=><option key={d}>{d}</option>)}</select></label>
 {dataset!=='locations'&&<><label>Confirmed unit<select value={unit} onChange={e=>{setUnit(e.target.value);setVerified(false);}}>{['quintal','kg','tonne','50kg','USD/tonne','US-cent/lb'].map(u=><option key={u}>{u}</option>)}</select></label><label>Tax basis<select value={tax} onChange={e=>{setTax(e.target.value);setVerified(false);}}>{['inclusive','exclusive','unknown','not-applicable'].map(t=><option key={t}>{t}</option>)}</select></label><label>Futures quotation date<input type="date" value={date} onChange={e=>{setDate(e.target.value);setVerified(false);}}/></label></>}
 </div>
 <p>{dataset==='locations'?'Upload reviewed CSV columns: mill_code,name,state,district,latitude,longitude,source_url,verified_date. Coordinates must identify the factory, not a city centre.':'Paste one original TSV or Markdown table with headers. Confirm quotation units and source authorization before submitting. Futures require a verified quotation date.'}</p>
 <label>Load local file<input type="file" accept=".tsv,.txt,.csv,.md" disabled={busy||queued} onChange={async e=>{const f=e.target.files?.[0];if(!f)return;if(f.size>1000000){setError('File exceeds 1 MB');return;}try{setText(await f.text());setVerified(false);}catch{setError('Cannot read file');}}}/></label>
 <label>Report content<textarea rows={10} style={{width:'100%'}} value={text} disabled={busy||queued} onChange={e=>{setText(e.target.value);setVerified(false);}}/></label>
 <label><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/> I reviewed the source, identity, metadata and authorization.</label>
 {dataset!=='locations'&&<label><input type="checkbox" checked={publish} onChange={e=>{setPublish(e.target.checked);setVerified(false);}}/> Authorize public display only where source rights allow it (server gate also required).</label>}
 <div className="module-controls"><button className="btn btn-primary" disabled={busy||queued||!verified||!text.trim()||((dataset==='london'||dataset==='new-york')&&!date)} onClick={()=>void submit('preview')}>Queue validation</button>
 {job?.status==='previewed'&&<button className="btn btn-primary" disabled={busy} onClick={()=>void submit('approve')}>Approve exact preview</button>}
 {job?.id&&['previewed','queued_preview','queued_approval','failed'].includes(job.status)&&<button className="btn btn-soft" disabled={busy} onClick={()=>void submit('cancel')}>Cancel job</button>}</div>
 {error&&<p role="alert">{error}</p>}
 {job&&<div role="status"><h2>Import status: {job.status}</h2>{job.result&&<p>{job.result.count} records in resulting dataset. {job.result.conflicting_mill_states?.length?'Conflicting mill states: '+job.result.conflicting_mill_states.join(', '):''}</p>}{job.error&&<p>{job.error}</p>}{queued&&<p>Waiting for the configured server cron worker. No import is claimed until status is imported.</p>}</div>}
 </section>;
}
