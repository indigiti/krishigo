import {useState} from 'react';
import {ExternalLink,Search,BookOpen} from 'lucide-react';
import catalog from '../config/official-sources.json';
export default function SourceDirectory({moduleId}:{moduleId:number}){
 const [q,setQ]=useState('');
 const available=catalog.sources.filter(s=>s.modules.includes(moduleId));
 if(!available.length)return null;
 const rows=available.filter(s=>(s.title+' '+s.authority+' '+s.description).toLowerCase().includes(q.trim().toLowerCase()));
 return <section className="surface-card workspace-form kg-source-directory" aria-label="Official source directory"><h2><BookOpen size={19}/> Official resources</h2><p>Visit the original source directly. These references are not local marketplace listings, live reports or verified eligibility decisions.</p>{available.length>3&&<label className="kg-search-field"><Search size={17}/><input aria-label="Search official resources" value={q} onChange={e=>setQ(e.target.value)} placeholder="Search resources"/></label>}<div className="kg-official-grid">{rows.map(s=><article className="connected-record" key={s.id}><small>{s.authority}</small><h3>{s.title}</h3><p>{s.description}</p><small>Reference catalog reviewed {s.checked_on}</small><a className="btn btn-soft" href={s.url} target="_blank" rel="noopener noreferrer">Visit original source <ExternalLink size={15}/></a></article>)}</div>{!rows.length&&<p>No matching resources.</p>}</section>;
}
