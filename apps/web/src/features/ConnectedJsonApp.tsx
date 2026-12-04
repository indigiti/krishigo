import { lazy, Suspense, useEffect, useState } from 'react';
import { Sprout, Menu, X, ArrowRight, ShieldCheck, Home, ShoppingBag, Users, ChartNoAxesCombined, ClipboardList, BriefcaseBusiness, FlaskConical, NotebookPen, LayoutGrid, UserRound, Search, Bell, FileText, CloudSun, BookOpen, Landmark, Tractor, Truck, Warehouse, Sparkles, Leaf, Globe, Award, Newspaper, Building2, HeartPulse, CircleDollarSign, Settings, Sun, Moon, ChevronRight, ChevronDown, CalendarDays } from 'lucide-react';
import {jsonStagingClient as api,type DemoIdentity,type CityWeather} from '../infrastructure/jsonStagingClient';
import PlantArtwork from './ConnectedPlantArtwork';
import {readPunePublished,type PublishedReport} from '../infrastructure/publishedMarketClient';
import registry from '../config/module-registry.json';
import type { DemoDomain } from '../infrastructure/jsonStagingClient';
import './connectedJsonApp.css';
import {moduleName,navCopy,type NavigationLanguage} from './connectedNavigation';
import SourceDirectory from './SourceDirectory';
import CityWeatherCard from './CityWeather';
import {href,currentRoute,navigate,canonicalize,loginHref} from './urlEngine';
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
const Community = lazy(() => import('./CommunityWorkspace'));
const Mandi = lazy(() => import('./LiveMandiExplorer'));
const Inputs = lazy(() => import('./ConnectedAgriInputs'));
const Operations = lazy(() => import('./JsonOperations'));
const Sugar360Admin = lazy(() => import('./Sugar360Admin'));
const PublishedMandi = lazy(() => import('./PublishedMandi'));
const MarketReports = lazy(() => import('./MarketImports'));
const SugarTenderReports = lazy(() => import('./SugarTenderIntelligence'));
const Sugar360 = lazy(() => import('./Sugar360'));
const NearbySugarMills = lazy(() => import('./NearbySugarMills'));
const CommodityReports = lazy(() => import('./CommodityMarkets'));
const Controls = lazy(() => import('./SharedModuleControlPanel'));
const domains: Partial<Record<number,DemoDomain>> = {4:'community',21:'plant'};
const boards=[9,10,12,13,15,17,19,22,24];
const contentKinds={5:'news',7:'knowledge',8:'schemes',16:'learning',23:'finance'} as const;
const icons=[ChartNoAxesCombined,ShoppingBag,ClipboardList,Users,Newspaper,CloudSun,BookOpen,Landmark,Tractor,Tractor,FlaskConical,Truck,BriefcaseBusiness,Users,Building2,BookOpen,Warehouse,Sparkles,Leaf,ChartNoAxesCombined,HeartPulse,BriefcaseBusiness,CircleDollarSign,Globe,Award];
const primary=[18,2,4,1,3,13,11,21];
type Theme='forest'|'sand'|'night';
function initialTheme():Theme{try{const v=localStorage.getItem('kg-product-theme');return v==='sand'||v==='night'?v:'forest';}catch{return 'forest';}}
function initialPreview():boolean{try{return sessionStorage.getItem('kg-ui-preview')==='1';}catch{return false;}}
function depth(id:number) { return id===1?'Market prices and reports':id===2||id===3?'User-entered offers · approval required':id===6?'Local weather forecasts':id===14?'FPO membership and review':id===25?'Consent-based recognition':id===20?'Historical imported market observations':id===18?'Farming questions and resources':boards.includes(id)?'Find listings and services':id in contentKinds?'Source-attributed editorial library':'Explore this workspace'; }

/** Separate release entry point: no fixture-backed dashboard, examples or memory workflows. */
export default function ConnectedJsonApp(){
 const [route,setRoute]=useState(currentRoute);
 const [open,setOpen]=useState(false);
 useEffect(()=>{if(!open)return;const close=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close);},[open]);
 const [language,setLanguage]=useState<NavigationLanguage>('en');
 const [query,setQuery]=useState('');
 const [theme,setTheme]=useState<Theme>(initialTheme);
 const [identity,setIdentity]=useState<DemoIdentity>(null);
 const [connection,setConnection]=useState<'checking'|'ready'|'unavailable'>('checking');
 const [allNav,setAllNav]=useState(false);
 const [preview,setPreview]=useState(initialPreview);
 const [retry,setRetry]=useState(0);
 const [market,setMarket]=useState<PublishedReport|null>(null);
 const [marketState,setMarketState]=useState<'checking'|'ready'|'unavailable'>('checking');
 const [cityWeather,setCityWeather]=useState<CityWeather|null>(null);
 function changePreview(value:boolean){setPreview(value);try{sessionStorage.setItem('kg-ui-preview',value?'1':'0');}catch{/* UI preference only */}}
 useEffect(()=>{try{localStorage.setItem('kg-product-theme',theme);}catch{/* preference only */}},[theme]);
 useEffect(()=>{let active=true;setConnection('checking');setIdentity(null);void api.initialize().then(()=>api.identity()).then(r=>{if(active){setIdentity(r.identity);setConnection('ready');if(r.identity){setPreview(false);try{sessionStorage.removeItem('kg-ui-preview');}catch{/* preference only */}}}}).catch(()=>{if(active){setIdentity(null);setConnection('unavailable');}});return()=>{active=false;};},[route,retry]);
 useEffect(()=>{if(route!=='home')return;const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;let tries=0;setMarket(null);setMarketState('checking');
  async function read(){try{const r=await readPunePublished(controller.signal);if(controller.signal.aborted)return;setMarket(old=>r.count||!old?.count?r:old);setMarketState('ready');if(r.refreshDue&&tries++<8)timer=setTimeout(()=>void read(),20000);}catch{if(!controller.signal.aborted){setMarketState('unavailable');if(tries++<3)timer=setTimeout(()=>void read(),20000);}}}
  void read();return()=>{controller.abort();if(timer!==undefined)clearTimeout(timer);};},[route,retry]);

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
 const title=mod?name(mod):({home:'Overview',account:'My account',farm:labels.farm,'personal-search':'Search my records',notifications:'Review updates',media:'Private documents','farm-activity':'Farm activity',admin:labels.admin,'admin-centre':'Administration','account-admin':'User management',operations:'Data imports','sugar-admin':'Sugar360 imports','mandi-pune':'Pune APMC','mandi-india':'National mandi rates',sugar:'Sugar intelligence','sugar-nearby':'Nearby sugar mills','sugar-map':'Sugar mill map','sugar-mills':'Sugar mill directory','sugar-wholesale':'Wholesale sugar prices','sugar-tenders':'Sugar tender reports',commodities:'Commodity markets'} as Record<string,string>)[route]??labels.records;
 const link=(key:string,label:string,Icon:typeof Home)=><a key={key} href={href(key)} aria-current={route===key?'page':undefined}><Icon size={19} strokeWidth={1.8}/><span>{label}</span></a>;
 const moduleLink=(id:number)=>{const m=registry.modules.find(m=>m.id===id)!;return link(m.key,name(m),icons[id-1]);};

 return <div className={'kg-connected app-shell theme-'+theme}>
  <aside id="kg-main-navigation" className={'kg-connected-nav'+(open?' is-open':'')} aria-label="Main navigation">
   <div className="kg-drawer-controls"><span>Navigation</span><button type="button" className="icon-button kg-drawer-close" aria-label="Close navigation" onClick={()=>setOpen(false)}><X size={22}/></button></div>
   <a href={href('home')} className="kg-connected-brand"><span className="brand-mark"><Sprout size={27}/></span><span className="brand-words"><strong>krishi<span>go</span></strong><small>GROW BETTER, EVERY DAY</small></span></a>
   <p className="kg-connected-nav-label">MAIN MENU</p><nav>{link('home','Overview',Home)}{primary.map(moduleLink)}{link('farm',labels.farm,NotebookPen)}<button type="button" className="kg-nav-discover" aria-expanded={allNav} onClick={()=>setAllNav(v=>!v)}><LayoutGrid size={19}/><span>All modules</span><ChevronDown size={15}/></button></nav>
   {allNav&&<nav aria-label="Additional modules">{registry.modules.filter(m=>!primary.includes(m.id)).map(m=>moduleLink(m.id))}</nav>}
   <p className="kg-connected-nav-label">MARKET INTELLIGENCE</p><nav>{link('mandi-pune','Pune APMC',ChartNoAxesCombined)}{link('commodities','Commodity markets',ChartNoAxesCombined)}{link('sugar','Sugar intelligence',Globe)}</nav>
   <p className="kg-connected-nav-label">MY WORKSPACE</p><nav>{link('account','My account',UserRound)}{link('farm-activity','Farm activity',NotebookPen)}{link('personal-search','Search my records',Search)}{link('notifications','Review updates',Bell)}{link('media','Private documents',FileText)}</nav>
   {identity?.role==='admin'&&<><p className="kg-connected-nav-label">OPERATIONS</p><nav>{link('operations','Data imports',ClipboardList)}{link('sugar-admin','Sugar360 imports',ClipboardList)}{link('admin-centre','Administration',Settings)}{identity.role==='admin'&&<>{link('admin',labels.admin,ShieldCheck)}{link('account-admin','User management',Users)}</>}</nav></>}
   <a className="kg-side-promo" href={href('ai-farming-assistant')}><Sparkles size={23}/><small>FIELD INTELLIGENCE</small><strong>Every crop deserves better care.</strong><span>Explore farming knowledge <ArrowRight size={15}/></span></a>
   <a className="kg-profile-link" href={href('account')}><span className="header-avatar"><UserRound size={17}/></span><span><strong>{identity?.name??(preview?'Guest preview':'My account')}</strong><small>{identity?.role??'Sign in or register'}</small></span><ChevronRight size={16}/></a>
  </aside>
  {open&&<button className="kg-connected-backdrop" aria-label="Dismiss navigation overlay" tabIndex={-1} onClick={()=>setOpen(false)}/>}
  <div className="kg-connected-main">
   <header className="kg-connected-header"><button className="icon-button kg-connected-menu" aria-label="Open navigation" aria-controls="kg-main-navigation" aria-expanded={open} disabled={open} onClick={()=>setOpen(true)}><Menu/></button><div className="kg-breadcrumb"><span>Workspace</span><ChevronRight size={15}/><strong>{title}</strong></div>
    <div className="kg-top-actions"><div className="kg-theme-switch" aria-label="Theme"><button aria-label="Forest theme" aria-pressed={theme==='forest'} onClick={()=>setTheme('forest')}><Leaf size={16}/><span>Forest</span></button><button aria-label="Sand theme" aria-pressed={theme==='sand'} onClick={()=>setTheme('sand')}><Sun size={16}/><span>Sand</span></button><button aria-label="Night theme" aria-pressed={theme==='night'} onClick={()=>setTheme('night')}><Moon size={16}/><span>Night</span></button></div><label><span>Language</span><select aria-label="Navigation language" value={language} onChange={e=>setLanguage(e.target.value as NavigationLanguage)}><option value="en">English</option><option value="mr">मराठी</option><option value="hi">हिन्दी</option></select></label><a className="icon-button" href={href('notifications')} aria-label="Review updates"><Bell size={18}/></a><a className="header-avatar" href={href('account')} aria-label="My account"><UserRound size={18}/></a></div>
   </header>
   <main className="kg-connected-content">
    {preview&&!identity&&<div className="kg-preview-bar" role="note"><span><strong>Guest preview</strong> · Read-only interface review. Private data and actions require sign-in.</span><button type="button" className="btn btn-soft" onClick={()=>changePreview(false)}>Exit preview</button></div>}
    <RouteBoundary key={route}><Suspense fallback={<p role="status">Loading workspace…</p>}>
    {route==='home'&&<>
     <div className="page-heading kg-home-heading"><div><div className="eyebrow"><span className="eyebrow-dot"/> FARM INTELLIGENCE PLATFORM</div><h1>Your agricultural workspace</h1><p>Make informed decisions for your farm, markets and business.</p></div><div className="date-chip"><CalendarDays size={17}/>{new Intl.DateTimeFormat('en-IN',{dateStyle:'long',timeZone:'Asia/Kolkata'}).format(new Date())}</div></div>
     <section className="hero-panel kg-product-hero"><div className="hero-noise"/><div className="hero-copy"><div className="hero-kicker"><span className="kicker-glow"/> GROW WITH CONFIDENCE</div><h2>Smarter farming.<br/><em>Better harvests.</em></h2><p>Your gateway to agricultural knowledge, market intelligence and a connected farming community.</p><div className="hero-buttons"><a href={href('mandi-prices')} className="btn btn-lime">Explore mandi prices <ArrowRight size={16}/></a><a href={href('ai-farming-assistant')} className="btn btn-ghostlight">Farming assistant</a></div></div><div className="hero-plant"><div className="halo halo-one"/><div className="halo halo-two"/><PlantArtwork/><div className="float-pill float-one"><span className="float-icon"><Sprout size={18}/></span><div><small>Farm workspace</small><strong>Plan your season</strong></div></div><div className="float-pill float-two"><span className="float-icon sun"><ChartNoAxesCombined size={18}/></span><div><small>Market reports</small><strong>Source-backed prices</strong></div></div></div></section>
     <div className="kg-overview-cards">
      <a className="surface-card kg-metric" href={href('mandi-pune')}><span className="kg-metric-icon"><ChartNoAxesCombined/></span><small>Pune APMC</small><strong>{marketState==='checking'?'Checking…':market?market.count.toLocaleString('en-IN'):'Unavailable'}</strong><p>{market?market.status==='awaiting_import'?'Awaiting source report':'Published market records':'Market source status'}</p><span className="kg-metric-link">View reports <ArrowRight size={15}/></span></a>
      <a className="surface-card kg-metric" href={href('weather-alerts')}><span className="kg-metric-icon kg-warm"><CloudSun/></span><small>{cityWeather?.location??'City'} weather</small><strong>{cityWeather?Math.round(cityWeather.current.temperature)+'°C':'—'}</strong><p>{cityWeather?(cityWeather.stale?'Cached model forecast':'Model forecast'):'City forecasts'}</p><span className="kg-metric-link">View forecast <ArrowRight size={15}/></span></a>
      <a className="surface-card kg-metric" href={href('farm')}><span className="kg-metric-icon kg-blue"><NotebookPen/></span><small>My farm</small><strong>{identity?'My fields':'Get started'}</strong><p>Fields, activities and expenses</p><span className="kg-metric-link">Manage fields <ArrowRight size={15}/></span></a>
     </div>
     <div className="kg-overview-split"><section className="surface-card kg-market-preview"><div className="kg-section-head"><div><h2>Mandi snapshot</h2><p>Latest available Pune APMC report</p></div><a href={href('mandi-pune')}>All rates <ArrowRight size={15}/></a></div>{market?.items.length?<div className="kg-market-rows">{market.items.slice(0,5).map((r,i)=><div key={i}><span><strong>{r.commodity}</strong><small>{r.market} · {r.report_date}{r.stale?' · stale':''}</small></span><strong>₹{r.price.toLocaleString('en-IN')}<small>/{r.unit}</small></strong></div>)}</div>:<div className="kg-empty"><ChartNoAxesCombined size={32}/><strong>{marketState==='checking'?'Loading source report':'No source report available'}</strong><p>{market?.refreshDue?'Source refresh is due. Check the published report screen.':'Prices will appear when the next report is available.'}</p></div>}</section>
      <CityWeatherCard onReport={setCityWeather}/></div>
     <div className="kg-section-head"><div><h2>Discover your tools</h2><p>Explore all 25 agricultural modules.</p></div><label className="kg-module-search"><Search size={17}/><input aria-label="Find a module" value={query} onChange={e=>setQuery(e.target.value)} placeholder={labels.search}/></label></div>
     <div className="kg-connected-grid">{visible.map(m=>{const Icon=icons[m.id-1];return <button key={m.id} onClick={()=>navigate(m.key)} className="surface-card kg-connected-tile"><span className="kg-tile-icon"><Icon size={23}/></span><strong>{name(m)}</strong><small>{depth(m.id)}</small><ArrowRight size={18}/></button>;})}</div>
     {visible.length===0&&<p role="status">No matching modules.</p>}
    </>}
    {route==='not-found'&&<section><h1>Page not found</h1><a href={href('home')}>Return to KrishiGo</a></section>}
    {route==='media'&&<Media/>}
    {['personal-search','notifications','farm-activity'].includes(route)&&<Personal mode={route as 'personal-search'|'notifications'|'farm-activity'}/>}
    {(route==='account'||route==='account-admin')&&<Account admin={route==='account-admin'} onPreview={()=>{changePreview(true);navigate('home');}} onIdentityChange={()=>setRetry(v=>v+1)}/>}
    {route==='farm'&&<Farm/>}
    {route==='mandi-pune'&&<PublishedMandi/>}
    {route==='mandi-india'&&<><PublishedMandi national/>{identity?.role==='admin'&&<details className="surface-card kg-provider-details"><summary>Direct AGMARKNET API filters (requires configured government API)</summary><Mandi/></details>}</>}
    {['commodities','commodity-mcx','commodity-ncdex','commodity-global'].includes(route)&&<CommodityReports key={route} initialExchange={route==='commodity-ncdex'?'ncdex':route==='commodity-global'?'cbot':'mcx'}/>}
    {['sugar','sugar-wholesale','sugar-tenders','sugar-nearby','sugar-map','sugar-mills'].includes(route)&&<><nav className="kg-source-tabs" aria-label="Sugar markets"><a aria-current={route==='sugar'?'page':undefined} href={href('sugar')}>Sugar360 overview</a><a aria-current={['sugar-nearby','sugar-map','sugar-mills'].includes(route)?'page':undefined} href={href('sugar-nearby')}>Nearby mills</a><a aria-current={route==='sugar-wholesale'?'page':undefined} href={href('sugar-wholesale')}>Wholesale prices</a><a aria-current={route==='sugar-tenders'?'page':undefined} href={href('sugar-tenders')}>Tender reports</a></nav>{route==='sugar-tenders'?<SugarTenderReports key={route}/>:route==='sugar'?<Sugar360/>:['sugar-nearby','sugar-map','sugar-mills'].includes(route)?<NearbySugarMills key={route}/>:<MarketReports key={route} initialPartition='sugar-wholesale' staff={identity?.role==='admin'}/>}</>}
    {route==='sugar-admin'&&(identity?.role==='admin'?<Sugar360Admin/>:<section className="surface-card"><h1>Sugar360 administration</h1><p>Administrator access is required.</p><a href={loginHref()}>Sign in</a></section>)}
    {route==='operations'&&(identity?.role==='admin'?<Operations/>:<section className="surface-card kg-service-empty"><h1>Administration</h1><p>Administrator access is required.</p><a className="btn btn-primary" href={loginHref()}>Sign in</a></section>)}
    {route==='admin-centre'&&<AdminCentre/>}
    {route==='admin'&&(identity?.role==='admin'?<Controls/>:<section className="surface-card kg-service-empty"><h1>Administration</h1><p>Administrator access is required.</p><a className="btn btn-primary" href={loginHref()}>Sign in</a></section>)}
    {mod&&<section key={mod.key}>{identity?.role==='admin'&&<p className="kg-connected-depth">{depth(mod.id)}</p>}
      {mod.id===4?<Community/>:mod.id===1?<PublishedMandi/>:mod.id===2||mod.id===3?<Trade/>:mod.id===6?<Weather/>:mod.id===18?<Assistant/>:mod.id===20?<History/>:mod.id===14||mod.id===25?<Civic kind={mod.id===14?'fpo':'recognition'}/>:boards.includes(mod.id)?<Board id={mod.id}/>:mod.id in contentKinds?<Content kind={contentKinds[mod.id as keyof typeof contentKinds]}/>:mod.id===11?<Inputs/>:domain?<Domain domain={domain}/>:<section role="alert"><h1>{mod.name}</h1><p>This route is unavailable. No fallback data is presented.</p></section>}
    {mod.id!==8&&<SourceDirectory key={mod.id} moduleId={mod.id}/>}
    </section>}
    </Suspense></RouteBoundary>
   </main>
  </div>
 </div>;
}
