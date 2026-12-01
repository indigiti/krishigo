import {customerMessage} from '../infrastructure/customerMessages';
import {useEffect,useState,type FormEvent} from 'react';
import {jsonStagingClient as api,type CivicKind,type CivicRecord,type DemoIdentity} from '../infrastructure/jsonStagingClient';
import {loginHref} from './urlEngine';
export default function CivicWorkspace({kind}:{kind:CivicKind}){
 const [user,setUser]=useState<DemoIdentity>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [scope,setScope]=useState('published'),[q,setQ]=useState(''),[data,setData]=useState<Awaited<ReturnType<typeof api.civicList>>|null>(null);
 const [publicConsent,setPublicConsent]=useState(false);
 const [form,setForm]=useState({title:'',district:'',description:'',nominee:''}),[key,setKey]=useState(()=>crypto.randomUUID()),[notes,setNotes]=useState<Record<string,string>>({});
 const staff=user?.role==='admin'||user?.role==='editor';
 async function task(fn:()=>Promise<void>){setBusy(true);setError('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Workspace unavailable');}finally{setBusy(false);}}
 async function load(s=scope,p=1){setData(await api.civicList(kind,s,p,q));}
 useEffect(()=>{void task(async()=>{try{try{await api.initialize();const r=await api.identity();setUser(r.identity);}catch{}await load('published');}finally{setReady(true);}});},[kind]);
 function save(e:FormEvent){e.preventDefault();void task(async()=>{await api.civicCreate(kind,{...form,public_consent:publicConsent},key);setPublicConsent(false);setForm({title:'',district:'',description:'',nominee:''});setKey(crypto.randomUUID());setScope('mine');await load('mine');});}
 function act(r:CivicRecord,action:string,extra:Record<string,unknown>={}){void task(async()=>{await api.civicAction(kind,r.guid,{action,revision:r.revision,...extra},crypto.randomUUID());await load();});}
 return <section className="surface-card workspace-form"><h1>{kind==='fpo'?'FPO and cooperative membership':'Farmer recognition'}</h1>
 <p>{kind==='fpo'?'Create and review an organization, request membership, approve or remove members. Organization registration and legal status are not independently verified.':'Nominate an account holder; only the nominee can consent before independent editorial approval. No award or verified identity is implied.'}</p>
 {error&&<p role="alert">{customerMessage(error)}</p>}{!ready?<p role="status">Checking account…</p>:<>{!user&&<a className="btn btn-primary" href={loginHref()}>Sign in to participate</a>}
 {user&&(kind==='fpo'?user.role==='fpo':!staff)&&<form className="workspace-form" onSubmit={save}><h2>{kind==='fpo'?'Submit organization':'Submit nomination'}</h2>
 <label>{kind==='fpo'?'Organization name':'Recognition title'}<input required maxLength={120} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
 <label>District<input required maxLength={80} value={form.district} onChange={e=>setForm({...form,district:e.target.value})}/></label>
 {kind==='recognition'&&<label>Nominee account username<input required maxLength={79} value={form.nominee} onChange={e=>setForm({...form,nominee:e.target.value})}/></label>}
 <label>{kind==='fpo'?'Purpose and activities':'Achievement description'}<textarea required maxLength={700} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>{kind==='fpo'&&<label><input type="checkbox" checked={publicConsent} onChange={e=>setPublicConsent(e.target.checked)}/> Allow public browsing after review.</label>}<button disabled={busy} className="btn btn-primary">{kind==='fpo'?'Submit for review':'Request nominee consent'}</button></form>}
 <form onSubmit={e=>{e.preventDefault();void task(()=>load());}}><label>View<select value={scope} onChange={e=>{setScope(e.target.value);setData(null);}}><option value="published">Published</option>{user&&<option value="mine">My records and requests</option>}{staff&&<option value="review">Pending review</option>}</select></label><label>Search<input value={q} maxLength={100} onChange={e=>setQ(e.target.value)}/></label><button disabled={busy} className="btn btn-soft">Refresh</button></form>
 {data&&<><p>{data.total} records</p>{data.items.map(r=><article className="connected-record" key={r.guid}><strong>{r.title}</strong><p>{r.district} · {r.status}</p><p>{r.description}</p>
 {kind==='fpo'&&<><p>Members: {r.member_count??0}{r.my_membership?' · Your membership: '+r.my_membership:''}</p>
 {!r.is_owner&&r.status==='published'&&['farmer','fpo'].includes(user?.role??'')&&!['member','pending'].includes(r.my_membership??'')&&<button disabled={busy} onClick={()=>act(r,'join')}>Request membership</button>}
 {!r.is_owner&&['member','pending'].includes(r.my_membership??'')&&<button disabled={busy} onClick={()=>act(r,'leave')}>Leave / cancel request</button>}
 {r.is_owner&&r.status==='published'&&r.members&&<><h3>Manage members</h3>{Object.entries(r.members).filter(([name])=>name!==user?.name).map(([name,m])=><div key={name}><span>{name} · {m.status} </span>{m.status==='pending'&&<><button disabled={busy} onClick={()=>act(r,'accept_member',{member:name})}>Accept</button><button disabled={busy} onClick={()=>act(r,'reject_member',{member:name})}>Reject</button></>}{m.status==='member'&&<button disabled={busy} onClick={()=>act(r,'remove_member',{member:name})}>Remove member</button>}</div>)}</>}
 </>}
 {kind==='recognition'&&r.is_nominee&&r.status==='awaiting_consent'&&<><p>Consent permits this submitted description to be displayed to signed-in readers if approved. Public visibility is a separate choice.</p><button disabled={busy} onClick={()=>act(r,'consent')}>Consent for signed-in readers</button><button disabled={busy} onClick={()=>act(r,'consent',{public_consent:true})}>Consent to public visibility</button><button disabled={busy} onClick={()=>act(r,'decline')}>Decline consent</button></>}
 {(r.is_owner||r.is_nominee)&&['awaiting_consent','pending_review','published'].includes(r.status)&&<button disabled={busy} onClick={()=>act(r,'withdraw')}>Withdraw</button>}
 {staff&&!r.is_owner&&!r.is_nominee&&r.status==='pending_review'&&<><label>Review reason<textarea required maxLength={300} value={notes[r.guid]??''} onChange={e=>setNotes({...notes,[r.guid]:e.target.value})}/></label><button disabled={busy||!notes[r.guid]?.trim()} onClick={()=>act(r,'approve',{reason:notes[r.guid]})}>Approve</button><button disabled={busy||!notes[r.guid]?.trim()} onClick={()=>act(r,'reject',{reason:notes[r.guid]})}>Reject</button></>}
 {r.review_note&&<p>Review: {r.review_note}</p>}</article>)}
 <button disabled={busy||data.page<=1} onClick={()=>void task(()=>load(scope,data.page-1))}>Previous</button><button disabled={busy||data.page*data.limit>=data.total} onClick={()=>void task(()=>load(scope,data.page+1))}>Next</button></>}
 </>}
 </section>;
}
