import {ExternalLink,BookOpen,Landmark} from 'lucide-react';
// Official navigation links, not generated or locally approved scheme records.
// Source URLs verified 2026-12-01. Eligibility and application windows belong to the issuing authority.
const schemes=[
 {title:'PM-KISAN',description:'Income support scheme information and beneficiary services.',url:'https://pmkisan.gov.in/'},
 {title:'PM Fasal Bima Yojana',description:'Crop insurance information and farmer services.',url:'https://pmfby.gov.in/'},
 {title:'MahaDBT Farmer Portal',description:'Maharashtra Department of Agriculture scheme information and application portal.',url:'https://mahadbt.maharashtra.gov.in/Farmer/RegistrationLogin/RegistrationLogin'},
 {title:'myScheme',description:'Discover agriculture and rural government schemes.',url:'https://www.myscheme.gov.in/search/category/Agriculture%2CRural%20%26%20Environment'},
];
export default function OfficialResources(){return <section className="kg-official-resources" aria-label="Official government portals"><div className="kg-section-head"><div><h2><Landmark size={20}/> Official government portals</h2><p>Read the original scheme information directly. Check current eligibility, application dates and requirements on the official website.</p></div></div><div className="kg-official-grid">{schemes.map(s=><article className="connected-record" key={s.url}><BookOpen size={20}/><h3>{s.title}</h3><p>{s.description}</p><a className="btn btn-soft" href={s.url} target="_blank" rel="noopener noreferrer">Visit official portal <ExternalLink size={15}/></a></article>)}</div></section>;}
