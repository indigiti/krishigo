import { lazy, Suspense, useEffect, useState } from 'react';
import { Sprout, Menu, X, ArrowRight, ShieldCheck } from 'lucide-react';
import registry from '../config/module-registry.json';
import type { DemoDomain } from '../infrastructure/jsonStagingClient';
import './connectedJsonApp.css';
import {moduleName,navCopy,type NavigationLanguage} from './connectedNavigation';
import {href,currentRoute,navigate,canonicalize} from './urlEngine';
import RouteBoundary from './RouteBoundary';

const Assistant = lazy(() => import('./KnowledgeAssistant'));
const History = lazy(() => import('./CropHistoryWorkspace'));
const Civic = lazy(() => import('./CivicWorkspace'));
const AdminCentre = lazy(() => import('./AdminCentre'));
const Board = lazy(() => import('./ServiceBoardWorkspace'));
const Weather = lazy(() => import('./WeatherWorkspace'));
const Media = lazy(() => import('./MediaWorkspace'));
const Content = lazy(() => import('./EditorialWorkspace'));
const Trade = lazy(() => import('./TradeWorkspace'));
const Personal = lazy(() => import('./PersonalWorkspace'));
const Account = lazy(() => import('./AccountWorkspace'));
const Farm = lazy(() => import('./FarmWorkspace'));
const Domain = lazy(() => import('./ConnectedDomainPanel'));
const Mandi = lazy(() => import('./LiveMandiExplorer'));
const Inputs = lazy(() => import('./ConnectedAgriInputs'));
const Operations = lazy(() => import('./JsonOperations'));
const Controls = lazy(() => import('./SharedModuleControlPanel'));
const Drafts = lazy(() => import('./ConnectedModuleDrafts'));
const domains: Partial<Record<number,DemoDomain>> = {2:'marketplace',3:'buyers',4:'community',5:'editorial',13:'services',21:'plant'};
const boards=[9,10,12,13,15,17,19,22,24];
const core = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25];
const contentKinds={5:'news',7:'knowledge',8:'schemes',16:'learning',23:'finance'} as const;
function depth(id:number) { return id===1?'Source feed · configuration required':id===2||id===3?'User-entered offers · approval required':id===6?'Model forecast · provider activation required':id===14?'FPO membership and review':id===25?'Consent-based recognition':id===20?'Historical imported market observations':id===18?'Source retrieval and configured AI':boards.includes(id)?'Moderated listings · activation required':id in contentKinds?'Source-attributed editorial library':core.includes(id)?'Protected pilot workflow':'Private draft only'; }

/** Separate release entry point: no fixture-backed dashboard, examples or memory workflows. */
export default function ConnectedJsonApp(){
 const [route,setRoute]=useState(currentRoute);
 const [open,setOpen]=useState(false);
 const [language,setLanguage]=useState<NavigationLanguage>('en');
 const [query,setQuery]=useState('');
 const labels=navCopy[language];
 const name=(m:{id:number;name:string})=>moduleName(language,m.id,m.name);
 const visible=registry.modules.filter(m=>[m.name,name(m),m.key].some(s=>s.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())));
 useEffect(()=>{
  canonicalize();
  const onHash=()=>{canonicalize();setRoute(currentRoute());setOpen(false);window.scrollTo(0,0);};
  window.addEventListener('hashchange',onHash);window.addEventListener('popstate',onHash);
  return ()=>{window.removeEventListener('hashchange',onHash);window.removeEventListener('popstate',onHash);};
 },[]);
 const mod=registry.modules.find(m=>m.key===route);
 const domain=mod?domains[mod.id]:undefined;
 return <div className="kg-connected app-shell">
  <aside className={'kg-connected-nav'+(open?' is-open':'')} aria-label="Main navigation">
   <a href={href('home')} className="kg-connected-brand"><Sprout size={25}/> KrishiGo</a>
   <p className="kg-connected-nav-label">{labels.core}</p>
   <nav><a href={href('account')}>My account</a><a href={href('personal-search')}>Search my records</a><a href={href('notifications')}>Review updates</a><a href={href('media')}>Private documents</a><a href={href('farm-activity')}>Farm activity</a><a href={href('farm')} aria-current={route==='farm'?'page':undefined}>{labels.farm}</a>{registry.modules.filter(m=>core.includes(m.id)).map(m=><a key={m.id} href={href(m.key)} aria-current={route===m.key?'page':undefined}>{name(m)}</a>)}</nav>
   <p className="kg-connected-nav-label">{labels.other}</p>
   <nav>{registry.modules.filter(m=>!core.includes(m.id)).map(m=><a key={m.id} href={href(m.key)} aria-current={route===m.key?'page':undefined}>{name(m)}</a>)}</nav>
   <p className="kg-connected-nav-label">{labels.operations}</p>
   <nav><a href={href('commodities')}>Commodity markets</a><a href={href('sugar')}>Sugar intelligence</a><a href={href('operations')}>{labels.records}</a><a href={href('admin-centre')}>Administration</a><a href={href('admin')}>{labels.admin}</a><a href={href('account-admin')}>User management</a></nav>
  </aside>
  {open&&<button className="kg-connected-backdrop" aria-label="Close navigation" onClick={()=>setOpen(false)}/>}
  <div className="kg-connected-main">
   <header className="kg-connected-header"><button className="icon-button kg-connected-menu" aria-label={open?'Close navigation':'Open navigation'} aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?<X/>:<Menu/>}</button><strong>{mod?name(mod):route==='home'?labels.home:route==='admin'?labels.admin:route==='farm'?labels.farm:labels.records}</strong><label>{labels.language} <select aria-label="Navigation language" value={language} onChange={e=>setLanguage(e.target.value as NavigationLanguage)}><option value="en">English</option><option value="mr">मराठी</option><option value="hi">हिन्दी</option></select></label><span>JSON staging</span></header>
   <main className="kg-connected-content">
    <div className="kg-connected-notice" role="note"><ShieldCheck size={19}/><span>Protected pilot. No database or fictional market dashboard. Pilot records are not verified commerce; external services require separate approval.</span></div>
    <RouteBoundary key={route}><Suspense fallback={<p role="status">Loading workspace…</p>}>
    {route==='home'&&<><div className="kg-connected-intro"><h1>Your agricultural workspace</h1><p>Access source-backed market information and protected JSON pilot records. Unfinished services are explicitly identified.</p></div>
     <label>{labels.search}<input aria-label="Find a module" value={query} onChange={e=>setQuery(e.target.value)} placeholder={labels.search}/></label><a className="btn btn-soft" href={href('account')}>Sign in / create account</a><h2>{labels.farm}</h2><button className="surface-card kg-connected-tile" onClick={()=>navigate('farm')}><strong>Manage fields</strong><small>Private persistent farm records</small><ArrowRight size={18}/></button><h2>{labels.core}</h2><div className="kg-connected-grid">{visible.filter(m=>core.includes(m.id)).map(m=><button key={m.id} onClick={()=>navigate(m.key)} className="surface-card kg-connected-tile"><strong>{name(m)}</strong><small>{depth(m.id)}</small><ArrowRight size={18}/></button>)}</div>
     <h2>{labels.other}</h2><p>These modules currently support private research or planning drafts only, not external service delivery.</p>
     <div className="kg-connected-grid">{visible.filter(m=>!core.includes(m.id)).map(m=><button key={m.id} onClick={()=>navigate(m.key)} className="surface-card kg-connected-tile"><strong>{name(m)}</strong><small>{depth(m.id)}</small><ArrowRight size={18}/></button>)}</div>
    {visible.length===0&&<p role="status">No matching modules.</p>}
    </>}
    {route==='not-found'&&<section><h1>Page not found</h1><a href={href('home')}>Return to KrishiGo</a></section>}
    {route==='media'&&<Media/>}
    {['personal-search','notifications','farm-activity'].includes(route)&&<Personal mode={route as 'personal-search'|'notifications'|'farm-activity'}/>}
    {(route==='account'||route==='account-admin')&&<Account admin={route==='account-admin'}/>}
    {route==='farm'&&<Farm/>}
    {route==='mandi-pune'&&<Operations key={route} initialTab="market" initialPartition="pune"/>}
    {route==='mandi-india'&&<Mandi/>}
    {['commodities','commodity-mcx','commodity-ncdex','commodity-global'].includes(route)&&<Operations key={route} initialTab="commodities" initialExchange={route==='commodity-ncdex'?'ncdex':route==='commodity-global'?'cbot':'mcx'}/>}
    {['sugar','sugar-wholesale','sugar-tenders'].includes(route)&&<><nav aria-label="Sugar markets"><a href={href('sugar-wholesale')}>Wholesale prices</a> · <a href={href('sugar-tenders')}>Tender reports</a></nav><Operations key={route} initialTab="market" initialPartition={route==='sugar-tenders'?'sugar-tenders':'sugar-wholesale'}/></>}
    {route==='operations'&&<Operations/>}
    {route==='admin-centre'&&<AdminCentre/>}
    {route==='admin'&&<Controls/>}
    {mod&&<section key={mod.key}><p className="kg-connected-depth">{depth(mod.id)}</p>
      {mod.id===1?<><nav aria-label="Mandi sources"><a href={href('mandi-pune')}>Pune APMC</a> · <a href={href('mandi-india')}>National mandi rates</a></nav><Mandi/></>:mod.id===2||mod.id===3?<Trade/>:mod.id===6?<Weather/>:mod.id===18?<Assistant/>:mod.id===20?<History/>:mod.id===14||mod.id===25?<Civic kind={mod.id===14?'fpo':'recognition'}/>:boards.includes(mod.id)?<Board id={mod.id}/>:mod.id in contentKinds?<Content kind={contentKinds[mod.id as keyof typeof contentKinds]}/>:mod.id===11?<Inputs/>:domain?<Domain domain={domain}/>:<><h1>{mod.name}</h1><p>Private planning only. The operational service is not connected.</p><Drafts moduleId={mod.id}/></>}
    </section>}
    </Suspense></RouteBoundary>
   </main>
  </div>
 </div>;
}
