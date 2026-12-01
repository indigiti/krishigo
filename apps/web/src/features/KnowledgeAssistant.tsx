import {customerMessage,customerStatus} from '../infrastructure/customerMessages';
import {useEffect,useState,type FormEvent} from 'react';
import {jsonStagingClient as api,type DemoIdentity} from '../infrastructure/jsonStagingClient';
import {href,loginHref} from './urlEngine';
export default function KnowledgeAssistant(){
 const [user,setUser]=useState<DemoIdentity>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [query,setQuery]=useState(''),[consent,setConsent]=useState(false),[result,setResult]=useState<Awaited<ReturnType<typeof api.knowledgeQuery>>|null>(null);
 async function task(fn:()=>Promise<void>){setBusy(true);setError('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Knowledge unavailable');}finally{setBusy(false);}}
 useEffect(()=>{void task(async()=>{try{await api.initialize();setUser((await api.identity()).identity);}finally{setReady(true);}});},[]);
 function submit(e:FormEvent){e.preventDefault();void task(async()=>{setResult(null);setResult(await api.knowledgeQuery(query));});}
 return <section className="surface-card workspace-form"><h1>Farming knowledge assistant</h1><p>Ask farming questions and explore helpful resources.</p>
 {!ready?<p role="status">Loading assistant…</p>:!user?<div className="kg-service-empty"><p>{error?'The farming assistant is temporarily unavailable. Please try again later.':'Sign in to ask a farming question.'}</p>{!error&&<a className="btn btn-primary" href={loginHref()}>Sign in</a>}{error&&<button className="btn btn-soft" disabled={busy} onClick={()=>void task(async()=>{await api.initialize();setUser((await api.identity()).identity);})}>Try again</button>}<a className="btn btn-soft" href={href('government-schemes')}>Government support resources</a></div>:<>{error&&<p role="alert">{customerMessage(error)}</p>}
 <form className="workspace-form" onSubmit={submit}><p className="tiny-disclaimer">Do not include private information. For diagnosis or treatment, consult a qualified agricultural expert.</p><label>Your farming question<textarea required minLength={3} maxLength={700} value={query} onChange={e=>{setQuery(e.target.value);setResult(null);setConsent(false);}}/></label><button disabled={busy} className="btn btn-primary">Find reviewed sources</button></form>
 {result&&<><p role="status">{customerStatus(result.status)}</p>{result.answer&&<article className="connected-record"><h2>AI-generated answer</h2><p>May contain errors; check the original sources and consult a qualified agricultural expert.</p><p style={{whiteSpace:'pre-wrap'}}>{result.answer}</p></article>}
 {!result.sources.length?<p>No matching resources. Try a different question.</p>:<><h2>Reviewed sources</h2>{result.sources.map((r,i)=><article key={r.guid} className="connected-record"><strong>[{i+1}] {r.title}</strong><p>{r.summary}</p><small>{r.source_date}</small> <a href={r.source_url} target="_blank" rel="noreferrer">Original source</a></article>)}
 {result.model_configured?<><label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> I agree to send this question and the reviewed source summaries to the configured external AI provider.</label><button disabled={busy||!consent} className="btn btn-soft" onClick={()=>void task(async()=>{setResult(await api.knowledgeQuery(query,true,true));setConsent(false);})}>Generate source-grounded answer</button></>:<p>Explore the related resources above.</p>}</>}
 </>}
 </>}</section>;
}
