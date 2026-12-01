import {useEffect,useState} from 'react';
import {Activity,Settings,RefreshCw,ShieldCheck} from 'lucide-react';
import {jsonStagingClient as api,type DemoIdentity} from '../infrastructure/jsonStagingClient';
import {customerMessage} from '../infrastructure/customerMessages';
import {href,loginHref} from './urlEngine';
import registry from '../config/module-registry.json';
export default function AdminCentre(){
 const [user,setUser]=useState<DemoIdentity>(null),[ready,setReady]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [health,setHealth]=useState<Awaited<ReturnType<typeof api.serviceReadiness>>|null>(null);
 const [accounts,setAccounts]=useState<Awaited<ReturnType<typeof api.accounts>>|null>(null);
 async function load(){setHealth(await api.serviceReadiness());}
 useEffect(()=>{let active=true;void(async()=>{try{await api.initialize();const r=await api.identity();if(!active)return;setUser(r.identity);if(r.identity?.role==='admin'){await load();setAccounts(await api.accounts());}}catch(e){if(active)setError(e instanceof Error?e.message:'admin_service_unavailable');}finally{if(active)setReady(true);}})();return()=>{active=false;};},[]);
 async function task(fn:()=>Promise<void>){setBusy(true);setError('');setNotice('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'admin_service_unavailable');try{await load();}catch{/* preserve last snapshot */}}finally{setBusy(false);}}
 const links=[['account-admin','User management'],['admin','Module controls'],['operations','Imports and operational health'],['buy-sell-marketplace','Produce offer review'],...registry.modules.filter(m=>[5,7,8,9,10,12,13,15,16,17,19,22,24].includes(m.id)).map(m=>[m.key,m.name])];
 return <section className="surface-card workspace-form"><h1>Administration</h1>
 {!ready?<p role="status">Checking access…</p>:user?.role!=='admin'?<><p>{error?customerMessage(error):'Administrator access is required.'}</p><a className="btn btn-primary" href={loginHref()}>Sign in</a></>:<>
 <p><ShieldCheck size={17}/> Signed in as {user.name} · Administrator</p>{error&&<p role="alert" className="kg-form-alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {accounts&&<p>{accounts.accounts.length} accounts · {accounts.accounts.filter(a=>a.active).length} active · {accounts.accounts.filter(a=>!a.active).length} pending or suspended</p>}
 <div className="kg-section-head"><div><h2>Service activation &amp; readiness</h2><p>Configuration checks only. Provider connectivity, data freshness and scheduler execution are not verified here.</p></div><button className="btn btn-soft" disabled={busy} onClick={()=>void task(load)}><RefreshCw size={16}/> Refresh</button></div>
 {health&&<div className="kg-admin-services">{health.services.map(s=><article key={s.name} className="connected-record"><div className="kg-section-head"><div><strong><Activity size={16}/> {s.name}</strong><p>{s.configured?'Host settings present':'Host configuration required'}{s.module_enabled!==null?' · Module '+(s.module_enabled?'enabled':'disabled'):''}</p></div>{s.module!==null&&<button className="btn btn-soft" disabled={busy||!health.configured} onClick={()=>void task(async()=>{await api.changeServiceModule(s.module!,!s.module_enabled,health.revision);await load();setNotice('Module setting saved. Host configuration is unchanged.');})}>{s.module_enabled?'Disable module':'Enable module'}</button>}</div>{!s.configured&&<details><summary>Required server settings</summary><ul>{s.settings.map(k=><li key={k}><code>{k}</code></li>)}</ul><p>Configure these on the private host, not in the browser. Credentials are never displayed.</p></details>}</article>)}</div>}
 <p className="tiny-disclaimer">Module switches use the shared JSON registry and existing dependency checks. Enabling a module does not activate external providers or override security gates. Changes can affect dependent modules.</p>
 <h2><Settings size={20}/> Management</h2><div className="kg-connected-grid">{links.map(([key,name])=><a key={key} href={href(key)} className="surface-card kg-connected-tile"><strong>{name}</strong></a>)}</div>
 </>}</section>;
}
