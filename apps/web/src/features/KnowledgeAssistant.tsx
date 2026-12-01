import {useEffect,useState,type FormEvent} from 'react';
import {jsonStagingClient as api,type DemoIdentity} from '../infrastructure/jsonStagingClient';
import {href} from './urlEngine';
export default function KnowledgeAssistant(){
 const [user,setUser]=useState<DemoIdentity>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [query,setQuery]=useState(''),[consent,setConsent]=useState(false),[result,setResult]=useState<Awaited<ReturnType<typeof api.knowledgeQuery>>|null>(null);
 async function task(fn:()=>Promise<void>){setBusy(true);setError('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Knowledge unavailable');}finally{setBusy(false);}}
 useEffect(()=>{void task(async()=>{try{await api.initialize();setUser((await api.identity()).identity);}finally{setReady(true);}});},[]);
 function submit(e:FormEvent){e.preventDefault();void task(async()=>{setResult(null);setResult(await api.knowledgeQuery(query));});}
 return <section className="surface-card workspace-form"><h1>Farming knowledge assistant</h1><p>Find independently reviewed knowledge, schemes and learning resources. Optional generated answers use those source summaries. Do not submit private personal or farm data. This is not a diagnostic or treatment service.</p>
 {error&&<p role="alert">{error}</p>}{!ready?<p role="status">Checking account…</p>:!user?<p><a href={href('account')}>Sign in</a> to continue.</p>:<>
 <form className="workspace-form" onSubmit={submit}><label>Your farming question<textarea required minLength={3} maxLength={700} value={query} onChange={e=>{setQuery(e.target.value);setResult(null);setConsent(false);}}/></label><button disabled={busy} className="btn btn-primary">Find reviewed sources</button></form>
 {result&&<><p role="status">{result.status.replaceAll('_',' ')}</p>{result.answer&&<article className="connected-record"><h2>AI-generated answer</h2><p>May contain errors; check the original sources and consult a qualified agricultural expert.</p><p style={{whiteSpace:'pre-wrap'}}>{result.answer}</p></article>}
 {!result.sources.length?<p>No matching reviewed sources. No answer has been invented.</p>:<><h2>Reviewed sources</h2>{result.sources.map((r,i)=><article key={r.guid} className="connected-record"><strong>[{i+1}] {r.title}</strong><p>{r.summary}</p><small>{r.source_date}</small> <a href={r.source_url} target="_blank" rel="noreferrer">Original source</a></article>)}
 {result.model_configured?<><label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> I agree to send this question and the reviewed source summaries to the configured external AI provider.</label><button disabled={busy||!consent} className="btn btn-soft" onClick={()=>void task(async()=>{setResult(await api.knowledgeQuery(query,true,true));setConsent(false);})}>Generate source-grounded answer</button></>:<p>External AI provider is not configured. Local source retrieval remains available.</p>}</>}
 </>}
 </>}</section>;
}
