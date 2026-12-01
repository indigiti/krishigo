import {customerMessage} from '../infrastructure/customerMessages';
import {useEffect,useState} from 'react';
import {jsonStagingClient as api,type DemoIdentity} from '../infrastructure/jsonStagingClient';
import {href} from './urlEngine';
export default function WeatherWorkspace(){
 const [user,setUser]=useState<DemoIdentity>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [locations,setLocations]=useState<Array<{id:string;name:string}>>([]),[location,setLocation]=useState('pune'),[data,setData]=useState<Awaited<ReturnType<typeof api.weatherForecast>>|null>(null);
 async function task(fn:()=>Promise<void>){setBusy(true);setError('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Weather unavailable');}finally{setBusy(false);}}
 useEffect(()=>{void task(async()=>{try{await api.initialize();const r=await api.identity();setUser(r.identity);if(r.identity)setLocations((await api.weatherLocations()).locations);}finally{setReady(true);}});},[]);
 const value=(v:number|null,suffix:string)=>v===null?'Unavailable':v+' '+suffix;
 return <section className="surface-card workspace-form"><h1>Weather forecasts</h1><p>Seven-day model forecasts for selected city centres. These are estimates, not field-level observations or official severe-weather warnings. No automatic warnings or agronomic treatment decisions are generated.</p>
 {error&&<p role="alert">{customerMessage(error)}</p>}{!ready?<p role="status">Checking account…</p>:!user?<p><a href={href('account')}>Sign in</a> to read available forecasts.</p>:<>
 {locations.length>0&&<><label>Forecast location<select value={location} disabled={busy} onChange={e=>{setLocation(e.target.value);setData(null);}}>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label><button className="btn btn-primary" disabled={busy} onClick={()=>void task(async()=>{setData(null);setData(await api.weatherForecast(location));})}>Read forecast</button></>}
 {data&&<><h2>{data.location}</h2><p role="status">{data.stale?'Cached forecast — refresh unavailable':'Source forecast'} · Retrieved {new Date(data.retrieved_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p><p>Source: <a href={data.source_url} target="_blank" rel="noreferrer">{data.source}</a></p>
 <div className="kg-connected-grid">{data.days.map(d=><article className="connected-record" key={d.date}><strong>{d.date}</strong><p>High {value(d.temperature_2m_max,'°C')} · Low {value(d.temperature_2m_min,'°C')}</p><p>Rain {value(d.precipitation_sum,'mm')} · Chance {value(d.precipitation_probability_max,'%')}</p><p>Max wind {value(d.wind_speed_10m_max,'km/h')}</p></article>)}</div></>}
 </>}
 </section>;
}
