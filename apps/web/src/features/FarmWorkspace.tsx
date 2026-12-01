import {customerMessage} from '../infrastructure/customerMessages';
import {useEffect,useState,type FormEvent} from 'react';
import {jsonStagingClient,type DemoRecord,type DemoIdentity} from '../infrastructure/jsonStagingClient';

const empty={name:'',district:'',crop:'',area_sqm:''};
export default function FarmWorkspace(){
 const [identity,setIdentity]=useState<DemoIdentity>(null);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [login,setLogin]=useState({username:'',password:''});
 const [items,setItems]=useState<DemoRecord[]>([]);
 const [page,setPage]=useState(1),[total,setTotal]=useState(0);
 const [form,setForm]=useState(empty),[edit,setEdit]=useState<DemoRecord|null>(null);
 const [key,setKey]=useState(()=>crypto.randomUUID());
 const refresh=async(next=page)=>{const data=await jsonStagingClient.farmFields(next);setItems(data.items);setPage(data.page);setTotal(data.total);};
 async function run(action:()=>Promise<void>){setBusy(true);setError('');try{await action();}catch(e){setError(e instanceof Error?e.message:'Request failed');}finally{setBusy(false);}}
 useEffect(()=>{let active=true;void(async()=>{try{await jsonStagingClient.initialize();const r=await jsonStagingClient.identity();if(!active)return;setIdentity(r.identity);if(r.identity&&['farmer','fpo','admin'].includes(r.identity.role)){const data=await jsonStagingClient.farmFields();if(active){setItems(data.items);setPage(data.page);setTotal(data.total);}}}catch(e){if(active)setError(String(e));}finally{if(active)setReady(true);}})();return()=>{active=false};},[]);
 function signIn(e:FormEvent){e.preventDefault();void run(async()=>{const user=await jsonStagingClient.login(login.username,login.password);setLogin({username:'',password:''});setIdentity(user);if(user&&['farmer','fpo','admin'].includes(user.role))await refresh();});}
 function save(e:FormEvent){e.preventDefault();void run(async()=>{const data={...form,area_sqm:Number(form.area_sqm)};if(edit)await jsonStagingClient.updateFarmField(edit.guid??edit.id,{...data,revision:edit.fields.revision,status:'active'});else await jsonStagingClient.createFarmField(data,key);setForm(empty);setEdit(null);setKey(crypto.randomUUID());await refresh(1);});}
 function select(item:DemoRecord){setEdit(item);setForm({name:String(item.fields.name),district:String(item.fields.district),crop:String(item.fields.crop),area_sqm:String(item.fields.area_sqm)});}
 function archive(item:DemoRecord){void run(async()=>{await jsonStagingClient.updateFarmField(item.guid??item.id,{...item.fields,status:'archived'});if(edit?.id===item.id){setEdit(null);setForm(empty);}await refresh();});}
 return <section className="surface-card production-panel"><h1>My farm fields</h1><p>Private staging records. Not proof of ownership or verified farm advice. Do not enter real personal data during this pilot.</p>
 {error&&<p role="alert" className="module-warning">{customerMessage(error)}</p>}
 {!ready?<p role="status">Checking account…</p>:!identity?<form className="workspace-form" onSubmit={signIn}><label>Username<input autoComplete="username" required value={login.username} onChange={e=>setLogin({...login,username:e.target.value})}/></label><label>Password<input type="password" autoComplete="current-password" required value={login.password} onChange={e=>setLogin({...login,password:e.target.value})}/></label><button disabled={busy} className="btn btn-primary">Sign in</button></form>:<>
 <p>Signed in as {identity.name} · {identity.role}</p><button disabled={busy} className="btn btn-soft" onClick={()=>void run(async()=>{await jsonStagingClient.logout();setIdentity(null);setItems([]);setPage(1);setTotal(0);setForm(empty);setEdit(null);setKey(crypto.randomUUID());})}>Sign out</button>
 {['farmer','fpo','admin'].includes(identity.role)?<><form className="workspace-form" onSubmit={save}><h2>{edit?'Edit field':'Add field'}</h2>
 {(['name','district','crop','area_sqm'] as const).map(field=><label key={field}>{field==='area_sqm'?'Area (square metres)':field==='name'?'Field name':field==='district'?'District':'Crop'}<input required type={field==='area_sqm'?'number':'text'} min={field==='area_sqm'?1:undefined} max={field==='area_sqm'?100000000:undefined} maxLength={field==='name'?100:80} value={form[field]} onChange={e=>setForm({...form,[field]:e.target.value})}/></label>)}
 <button className="btn btn-primary" disabled={busy}>{edit?'Save changes':'Save field'}</button>{edit&&<button type="button" className="btn btn-soft" onClick={()=>{setEdit(null);setForm(empty);}}>Cancel edit</button>}</form>
 <h2>Your fields</h2><p>{total} records, including archived fields. Page {page} of {Math.max(1,Math.ceil(total/30))}.</p><div className="m3-actions"><button className="btn btn-soft" disabled={busy} onClick={()=>void run(()=>refresh())}>Refresh</button><button className="btn btn-soft" disabled={busy||page<=1} onClick={()=>void run(()=>refresh(page-1))}>Previous</button><button className="btn btn-soft" disabled={busy||page*30>=total} onClick={()=>void run(()=>refresh(page+1))}>Next</button></div>
 {items.length===0?<p>No field records yet.</p>:items.map(item=><article className="production-record" key={item.id}><strong>{item.fields.name}</strong><p>{item.fields.district} · {item.fields.crop} · {item.fields.area_sqm} m² · {item.fields.status}</p>{item.fields.status!=='archived'&&<div className="m3-actions"><button disabled={busy} className="btn btn-soft" onClick={()=>select(item)}>Edit</button><button disabled={busy} className="btn btn-soft" onClick={()=>archive(item)}>Archive</button></div>}</article>)}</>:<p>Farm workspace is restricted to farmer, FPO and administrator roles.</p>}
 </>}
 </section>;
}
