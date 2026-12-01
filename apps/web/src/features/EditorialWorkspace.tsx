import {useEffect,useState,type FormEvent} from 'react';
import {jsonStagingClient as api,type ContentKind,type DemoIdentity} from '../infrastructure/jsonStagingClient';
import {href} from './urlEngine';
const names={news:'Agriculture news',knowledge:'Farming knowledge',schemes:'Government schemes',learning:'Learning resources'};
export default function EditorialWorkspace({kind}:{kind:ContentKind}){
 const [user,setUser]=useState<DemoIdentity>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [scope,setScope]=useState('published'),[data,setData]=useState<Awaited<ReturnType<typeof api.contentList>>|null>(null);
 const [form,setForm]=useState({title:'',summary:'',source_url:'',source_date:''}),[key,setKey]=useState(()=>crypto.randomUUID()),[reasons,setReasons]=useState<Record<string,string>>({});
 const staff=user?.role==='editor'||user?.role==='admin';
 async function task(fn:()=>Promise<void>){setBusy(true);setError('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Content unavailable');}finally{setBusy(false);}}
 async function load(s=scope,p=1){setData(await api.contentList(kind,s,p));}
 useEffect(()=>{void task(async()=>{try{await api.initialize();const r=await api.identity();setUser(r.identity);if(r.identity)await load('published');}finally{setReady(true);}});},[kind]);
 function save(e:FormEvent){e.preventDefault();void task(async()=>{await api.contentCreate(kind,form,key);setForm({title:'',summary:'',source_url:'',source_date:''});setKey(crypto.randomUUID());setScope('mine');await load('mine');});}
 return <section className="surface-card workspace-form"><h1>{names[kind]}</h1><p>Source-attributed submissions. Publication requires a different editor's approval; links are not independently machine-verified.</p>
 {error&&<p role="alert">{error}</p>}{!ready?<p role="status">Checking account…</p>:!user?<p><a href={href('account')}>Sign in</a> to read the library.</p>:<>
 {staff&&<form className="workspace-form" onSubmit={save}><h2>Submit source-attributed item</h2><label>Title<input required maxLength={150} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label><label>Summary<textarea required maxLength={700} value={form.summary} onChange={e=>setForm({...form,summary:e.target.value})}/></label><label>Original source URL<input type="url" required maxLength={500} value={form.source_url} onChange={e=>setForm({...form,source_url:e.target.value})}/></label><label>Source publication date<input type="date" required value={form.source_date} onChange={e=>setForm({...form,source_date:e.target.value})}/></label><button disabled={busy} className="btn btn-primary">Submit for review</button></form>}
 {staff&&<label>View<select value={scope} onChange={e=>{setScope(e.target.value);setData(null);}}><option value="published">Published</option><option value="mine">My submissions</option><option value="review">Pending review</option></select></label>}
 <button disabled={busy} className="btn btn-soft" onClick={()=>void task(()=>load())}>Refresh library</button>
 {data&&<>{data.items.length===0?<p>No matching records in this view.</p>:data.items.map(r=><article key={r.guid} className="connected-record"><strong>{r.fields.title}</strong><p>{r.fields.summary}</p><small>{r.fields.source_date} · {r.status}</small> <a href={r.fields.source_url} target="_blank" rel="noreferrer">Original source</a>
 {scope==='review'&&<><label>Review evidence / reason<textarea maxLength={300} value={reasons[r.guid]??''} onChange={e=>setReasons({...reasons,[r.guid]:e.target.value})}/></label>{['approve','reject'].map(d=><button key={d} disabled={busy||(reasons[r.guid]??'').trim().length<10} onClick={()=>void task(async()=>{await api.contentReview(kind,r.guid,d,reasons[r.guid]);await load();})}>{d}</button>)}</>}</article>)}
 {data.page!==undefined&&data.total!==undefined&&<><button disabled={busy||data.page<=1} onClick={()=>void task(()=>load(scope,(data.page??1)-1))}>Previous</button><button disabled={busy||(data.page??1)*30>=data.total} onClick={()=>void task(()=>load(scope,(data.page??1)+1))}>Next</button></>}</>}
 </>}
 </section>;
}
