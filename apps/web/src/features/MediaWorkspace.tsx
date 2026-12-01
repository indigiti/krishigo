import {customerMessage} from '../infrastructure/customerMessages';
import {useEffect,useState,type FormEvent} from 'react';
import {jsonStagingClient as api,type DemoIdentity} from '../infrastructure/jsonStagingClient';
import {loginHref} from './urlEngine';
export default function MediaWorkspace(){
 const [user,setUser]=useState<DemoIdentity>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [data,setData]=useState<Awaited<ReturnType<typeof api.mediaList>>|null>(null),[file,setFile]=useState<File|null>(null),[confirm,setConfirm]=useState('');
 async function task(fn:()=>Promise<void>){setBusy(true);setError('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Private media unavailable');}finally{setBusy(false);}}
 async function refresh(){setData(await api.mediaList());}
 useEffect(()=>{void task(async()=>{try{await api.initialize();const r=await api.identity();setUser(r.identity);if(r.identity)await refresh();}finally{setReady(true);}});},[]);
 function upload(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!file)return;const form=e.currentTarget;void task(async()=>{if(file.size>5242880)throw Error('Maximum file size is 5 MB');await api.mediaUpload(file);setFile(null);form.reset();await refresh();});}
 return <section className="surface-card workspace-form"><h1>Private documents</h1><p>Owner-only PDF, JPEG and PNG files. Up to 5 MB each, 50 MB total and 30 files. File-type checks are not malware scanning; do not upload sensitive production documents during the protected pilot.</p>
 {error&&<p role="alert">{customerMessage(error)}</p>}{!ready?<p role="status">Checking account…</p>:!user?<p><a href={loginHref()}>Sign in</a> to view your files.</p>:<>
 <button disabled={busy} className="btn btn-soft" onClick={()=>void task(refresh)}>Refresh vault</button>
 {data&&<><p>{data.items.length} files · {(data.used_bytes/1048576).toFixed(2)} MB used</p><form className="workspace-form" onSubmit={upload}><label>Select a private file<input type="file" required accept="application/pdf,image/jpeg,image/png" onChange={e=>setFile(e.target.files?.[0]??null)}/></label><button disabled={busy||!file} className="btn btn-primary">Upload</button></form>
 {data.items.map(r=><article className="connected-record" key={r.guid}><strong>{r.name}</strong><p>{r.mime} · {(r.bytes/1024).toFixed(1)} KB</p><a href={api.mediaDownload(r.guid)} target="_blank" rel="noreferrer">Download file</a>
 {confirm===r.guid?<><p>Delete this private file?</p><button disabled={busy} onClick={()=>void task(async()=>{await api.mediaDelete(r.guid);setConfirm('');await refresh();})}>Confirm deletion</button><button disabled={busy} onClick={()=>setConfirm('')}>Cancel</button></>:<button disabled={busy} onClick={()=>setConfirm(r.guid)}>Delete</button>}</article>)}</>}
 </>}
 </section>;
}
