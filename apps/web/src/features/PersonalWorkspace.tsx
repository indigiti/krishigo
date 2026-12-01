import {customerMessage} from '../infrastructure/customerMessages';
import {useEffect,useState,type FormEvent} from 'react';
import {jsonStagingClient as api,type DemoRecord,type DemoIdentity} from '../infrastructure/jsonStagingClient';
import {href,loginHref} from './urlEngine';
type Mode='personal-search'|'notifications'|'farm-activity';
export default function PersonalWorkspace({mode}:{mode:Mode}){
 const [identity,setIdentity]=useState<DemoIdentity>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [query,setQuery]=useState(''),[results,setResults]=useState<Awaited<ReturnType<typeof api.personalSearch>>|null>(null);
 const [updates,setUpdates]=useState<Awaited<ReturnType<typeof api.personalNotifications>>|null>(null);
 const [plots,setPlots]=useState<DemoRecord[]>([]),[activity,setActivity]=useState<Awaited<ReturnType<typeof api.farmActivity>>|null>(null);
 const [form,setForm]=useState({field_guid:'',date:'',kind:'sowing',note:'',cost:'0'}),[key,setKey]=useState(()=>crypto.randomUUID());
 async function task(fn:()=>Promise<void>){setBusy(true);setError('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Request unavailable');}finally{setBusy(false);}}
 async function refresh(page=1){setActivity(await api.farmActivity(page));}
 useEffect(()=>{void task(async()=>{try{await api.initialize();const r=await api.identity();setIdentity(r.identity);if(!r.identity)return;
 if(mode==='notifications')setUpdates(await api.personalNotifications());
 if(mode==='farm-activity'&&['farmer','fpo','admin'].includes(r.identity.role)){
  const all:DemoRecord[]=[];for(let page=1;page<=17;page++){const data=await api.farmFields(page);all.push(...data.items);if(page*data.limit>=data.total)break;}
  setPlots(all.filter(p=>p.fields.status!=='archived'&&p.guid));await refresh();
 }}finally{setReady(true);}});},[mode]);
 function save(e:FormEvent){e.preventDefault();void task(async()=>{const cost=Number(form.cost);if(!Number.isFinite(cost)||cost<0)throw Error('Invalid expense');
 await api.saveFarmActivity({field_guid:form.field_guid,date:form.date,kind:form.kind,note:form.note,cost_paise:Math.round(cost*100)},key);
 setForm({...form,note:'',cost:'0'});setKey(crypto.randomUUID());await refresh();});}
 return <section className="surface-card workspace-form"><h1>{mode==='personal-search'?'Search my records':mode==='notifications'?'Review updates':'Farm activity journal'}</h1>
 {error&&<p role="alert">{customerMessage(error)}</p>}{!ready?<p role="status">Loading account…</p>:!identity?<p><a href={loginHref()}>Sign in</a> to access your private records.</p>:<>
 {mode==='personal-search'&&<><form onSubmit={e=>{e.preventDefault();void task(async()=>setResults(await api.personalSearch(query)));}}><label>Search private records<input required minLength={2} maxLength={100} value={query} onChange={e=>setQuery(e.target.value)}/></label><button disabled={busy} className="btn btn-primary">Search</button></form>
 {results&&<><p>{results.items.length} matching records{results.truncated?' · result limit reached':''}</p>{results.items.map(r=><article className="connected-record" key={r.guid}><strong>{r.domain}</strong><p>{Object.values(r.fields).join(' · ')}</p><small>{r.status} · {r.created_at}</small></article>)}</>}</>}
 {mode==='notifications'&&<><p>Recent persisted review outcomes. No external delivery or unread tracking.</p><button className="btn btn-soft" disabled={busy} onClick={()=>void task(async()=>setUpdates(await api.personalNotifications()))}>Refresh updates</button>{updates&&(!updates.items.length?<p>No review updates.</p>:updates.items.map(r=><article className="connected-record" key={r.guid}><strong>{r.domain}</strong><p>{r.status} · {r.created_at}</p></article>))}</>}
 {mode==='farm-activity'&&(!['farmer','fpo','admin'].includes(identity.role)?<p>Farmer or FPO access required.</p>:<>
 <p>Record your farm work, expenses and observations. These are user-entered records, not verified agronomic recommendations.</p>
 {!plots.length?<p>No active fields. <a href={href('farm')}>Add a field</a> first.</p>:<form className="workspace-form" onSubmit={save}>
 <label>Field<select required value={form.field_guid} onChange={e=>setForm({...form,field_guid:e.target.value})}><option value="">Choose a field</option>{plots.map(p=><option key={p.guid} value={p.guid}>{p.fields.name}</option>)}</select></label>
 <label>Date<input required type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/></label>
 <label>Activity<select value={form.kind} onChange={e=>setForm({...form,kind:e.target.value})}>{['sowing','irrigation','fertilizer','inspection','harvest','expense','other'].map(k=><option key={k}>{k}</option>)}</select></label>
 <label>Notes<textarea required maxLength={700} value={form.note} onChange={e=>setForm({...form,note:e.target.value})}/></label><label>Expense (INR)<input required type="number" min="0" max="10000000" step=".01" value={form.cost} onChange={e=>setForm({...form,cost:e.target.value})}/></label><button disabled={busy} className="btn btn-primary">Save activity</button></form>}
 {activity&&<><h2>Recorded activities ({activity.total})</h2>{activity.items.map(r=><article className="connected-record" key={r.guid}><strong>{r.fields.kind} · {r.fields.date}</strong><p>{r.fields.note}</p><small>₹{Number(r.fields.cost_paise)/100}</small></article>)}<button disabled={busy||activity.page<=1} onClick={()=>void task(()=>refresh(activity.page-1))}>Previous</button><button disabled={busy||activity.page*activity.limit>=activity.total} onClick={()=>void task(()=>refresh(activity.page+1))}>Next</button></>}</>)}
 </>}
 </section>;
}
