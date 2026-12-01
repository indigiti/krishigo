import { lazy, Suspense, useEffect, useState } from 'react';
import { Sprout, Menu, X, ArrowRight, ShieldCheck } from 'lucide-react';
import registry from '../config/module-registry.json';
import type { DemoDomain } from '../infrastructure/jsonStagingClient';
import './connectedJsonApp.css';

const Farm = lazy(() => import('./FarmWorkspace'));
const Domain = lazy(() => import('./ConnectedDomainPanel'));
const Mandi = lazy(() => import('./LiveMandiExplorer'));
const Inputs = lazy(() => import('./ConnectedAgriInputs'));
const Operations = lazy(() => import('./JsonOperations'));
const Controls = lazy(() => import('./SharedModuleControlPanel'));
const Drafts = lazy(() => import('./ConnectedModuleDrafts'));
const domains: Partial<Record<number,DemoDomain>> = {2:'marketplace',3:'buyers',4:'community',5:'editorial',13:'services',21:'plant'};
const core = [1,2,3,4,5,11,13,21];
const routes = new Set(['home','farm','operations','admin',...registry.modules.map(m=>m.key)]);
function currentRoute() {
 const key = window.location.hash.slice(1);
 return routes.has(key) ? key : 'home';
}
function navigate(key:string) { window.location.hash = key; }
function depth(id:number) { return id===1?'Source feed · configuration required':core.includes(id)?'Protected pilot workflow':'Private draft only'; }

/** Separate release entry point: no fixture-backed dashboard, examples or memory workflows. */
export default function ConnectedJsonApp(){
 const [route,setRoute]=useState(currentRoute);
 const [open,setOpen]=useState(false);
 useEffect(()=>{
  const onHash=()=>{setRoute(currentRoute());setOpen(false);window.scrollTo(0,0);};
  window.addEventListener('hashchange',onHash);
  return ()=>window.removeEventListener('hashchange',onHash);
 },[]);
 const mod=registry.modules.find(m=>m.key===route);
 const domain=mod?domains[mod.id]:undefined;
 return <div className="kg-connected app-shell">
  <aside className={'kg-connected-nav'+(open?' is-open':'')} aria-label="Main navigation">
   <a href="#home" className="kg-connected-brand"><Sprout size={25}/> KrishiGo</a>
   <p className="kg-connected-nav-label">Core workspaces</p>
   <nav><a href="#farm" aria-current={route==='farm'?'page':undefined}>My farm</a>{registry.modules.filter(m=>core.includes(m.id)).map(m=><a key={m.id} href={'#'+m.key} aria-current={route===m.key?'page':undefined}>{m.name}</a>)}</nav>
   <p className="kg-connected-nav-label">Other workspaces · draft only</p>
   <nav>{registry.modules.filter(m=>!core.includes(m.id)).map(m=><a key={m.id} href={'#'+m.key} aria-current={route===m.key?'page':undefined}>{m.name}</a>)}</nav>
   <p className="kg-connected-nav-label">Operations</p>
   <nav><a href="#operations">Protected records</a><a href="#admin">Module controls</a></nav>
  </aside>
  {open&&<button className="kg-connected-backdrop" aria-label="Close navigation" onClick={()=>setOpen(false)}/>}
  <div className="kg-connected-main">
   <header className="kg-connected-header"><button className="icon-button kg-connected-menu" aria-label={open?'Close navigation':'Open navigation'} aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?<X/>:<Menu/>}</button><strong>{mod?.name??(route==='home'?'Home':route==='admin'?'Administration':route==='farm'?'My farm':'Protected records')}</strong><span>JSON staging</span></header>
   <main className="kg-connected-content">
    <div className="kg-connected-notice" role="note"><ShieldCheck size={19}/><span>Protected pilot. No database or fictional market dashboard. Pilot records are not verified commerce; external services require separate approval.</span></div>
    <Suspense fallback={<p role="status">Loading workspace…</p>}>
    {route==='home'&&<><div className="kg-connected-intro"><h1>Your agricultural workspace</h1><p>Access source-backed market information and protected JSON pilot records. Unfinished services are explicitly identified.</p></div>
     <h2>My farm</h2><button className="surface-card kg-connected-tile" onClick={()=>navigate('farm')}><strong>Manage fields</strong><small>Private persistent farm records</small><ArrowRight size={18}/></button><h2>Core workspaces</h2><div className="kg-connected-grid">{registry.modules.filter(m=>core.includes(m.id)).map(m=><button key={m.id} onClick={()=>navigate(m.key)} className="surface-card kg-connected-tile"><strong>{m.name}</strong><small>{depth(m.id)}</small><ArrowRight size={18}/></button>)}</div>
     <h2>Other modules</h2><p>These modules currently support private research or planning drafts only, not external service delivery.</p>
     <div className="kg-connected-grid">{registry.modules.filter(m=>!core.includes(m.id)).map(m=><button key={m.id} onClick={()=>navigate(m.key)} className="surface-card kg-connected-tile"><strong>{m.name}</strong><small>{depth(m.id)}</small><ArrowRight size={18}/></button>)}</div>
    </>}
    {route==='farm'&&<Farm/>}
    {route==='operations'&&<Operations/>}
    {route==='admin'&&<Controls/>}
    {mod&&<section key={mod.key}><p className="kg-connected-depth">{depth(mod.id)}</p>
      {mod.id===1?<Mandi/>:mod.id===11?<Inputs/>:domain?<Domain domain={domain}/>:<><h1>{mod.name}</h1><p>Private planning only. The operational service is not connected.</p><Drafts moduleId={mod.id}/></>}
    </section>}
    </Suspense>
   </main>
  </div>
 </div>;
}
