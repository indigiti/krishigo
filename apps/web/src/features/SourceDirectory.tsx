import {useEffect,useState} from 'react';
import {ExternalLink,Search,BookOpen} from 'lucide-react';
import {jsonStagingClient as api} from '../infrastructure/jsonStagingClient';
import catalog from '../config/official-sources.json';
export default function SourceDirectory({moduleId}:{moduleId:number}){
 const [q,setQ]=useState('');
 const [imported,setImported]=useState<Awaited<ReturnType<typeof api.resources>>|null>(null);
 useEffect(()=>{let active=true;setImported(null);void api.resources(moduleId).then(r=>{if(active)setImported(r);}).catch(()=>{});return()=>{active=false;};},[moduleId]);
 const available=catalog.sources.filter(s=>s.modules.includes(moduleId));
 if(!available.length)return null;
 const rows=available.filter(s=>(s.title+' '+s.authority+' '+s.description).toLowerCase().includes(q.trim().toLowerCase()));
 return <section className="surface-card workspace-form kg-source-directory" aria-label="Official source directory"><h2><BookOpen size={19}/> Official resources</h2><p>Visit the original source directly. These references are not local marketplace listings, live reports or verified eligibility decisions.</p>{available.length>3&&<label className="kg-search-field"><Search size={17}/><input aria-label="Search official resources" value={q} onChange={e=>setQ(e.target.value)} placeholder="Search resources"/></label>}<div className="kg-official-grid">{rows.map(s=><article className="connected-record" key={s.id}><small>{s.authority}</small><h3>{s.title}</h3><p>{s.description}</p><small>Reference catalog reviewed {s.checked_on}</small><a className="btn btn-soft" href={s.url} target="_blank" rel="noopener noreferrer">Visit original source <ExternalLink size={15}/></a></article>)}</div>{!rows.length&&<p>No matching resources.</p>}{imported&&imported.items.length>0&&<><h2>Imported source resources</h2><p>{imported.total} authorized resources. Latest 50 shown.</p>{imported.items.filter(r=>(r.title+' '+r.summary).toLowerCase().includes(q.toLowerCase())).map(r=><article key={r.guid} className="connected-record"><h3>{r.title}</h3><p>{r.summary}</p><small>{r.source} · Source date {r.source_date} · Imported {r.imported_at.slice(0,10)}</small><p><a href={r.url} target="_blank" rel="noopener noreferrer">Read original source</a></p></article>)}</>}</section>;
}
