import {useEffect,useState} from 'react';
import {CloudSun,MapPin,RefreshCw} from 'lucide-react';
import {jsonStagingClient as api,type CityWeather} from '../infrastructure/jsonStagingClient';
import cities from '../config/weather-cities.json';
import {href} from './urlEngine';
const defaultCity='pune';
export function cityPreference(){try{const id=localStorage.getItem('kg-weather-city');return cities.some(c=>c.id===id)?id!:defaultCity;}catch{return defaultCity;}}
export function nearestCity(lat:number,lon:number){
 const rad=Math.PI/180;let best=Infinity,id='';
 for(const c of cities){const a=Math.sin((lat-c.lat)*rad/2)**2+Math.cos(lat*rad)*Math.cos(c.lat*rad)*Math.sin((lon-c.lon)*rad/2)**2;const distance=6371*2*Math.asin(Math.sqrt(Math.min(1,a)));if(distance<best){best=distance;id=c.id;}}
 return best<=100?id:null;
}
export default function CityWeatherCard({full=false,onReport}:{full?:boolean;onReport?:(r:CityWeather|null)=>void}){
 const [city,setCity]=useState(cityPreference),[report,setReport]=useState<CityWeather|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(true),[revision,setRevision]=useState(0),[locating,setLocating]=useState(false),[notice,setNotice]=useState('');
 const name=cities.find(c=>c.id===city)?.name??'Pune';
 function choose(id:string){setCity(id);setReport(null);onReport?.(null);setNotice('');try{localStorage.setItem('kg-weather-city',id);}catch{}}
 useEffect(()=>{let active=true;let timer:ReturnType<typeof setTimeout>|undefined;let retries=0;setBusy(true);setError('');
  async function read(){try{const d=await api.cityWeather(city);if(!active)return;if(d.location_id!==city||!Array.isArray(d.days)||!d.current||!Number.isFinite(d.current.temperature))throw Error('invalid forecast');setReport(d);onReport?.(d);setError('');timer=setTimeout(()=>void read(),30*60*1000);}catch{if(active){setError('Forecast temporarily unavailable.');if(retries++<2)timer=setTimeout(()=>void read(),5*60*1000);}}finally{if(active)setBusy(false);}}
  void read();return()=>{active=false;if(timer!==undefined)clearTimeout(timer);};},[city,revision]);
 function locate(){if(!navigator.geolocation){setNotice('Location is not available. Choose a city manually.');return;}setLocating(true);setNotice('');
 navigator.geolocation.getCurrentPosition(p=>{setLocating(false);const id=nearestCity(p.coords.latitude,p.coords.longitude);if(id)choose(id);else setNotice('No supported city within 100 km. Choose a city manually.');},()=>{setLocating(false);setNotice('Location permission unavailable. Choose a city manually.');},{enableHighAccuracy:false,timeout:8000,maximumAge:300000});}
 return <section className="surface-card kg-city-weather" aria-label="Weather outlook"><div className="kg-section-head"><div><small>LOCAL CONDITIONS</small><h2>{full?'City weather forecast':'Weather outlook'}</h2></div><CloudSun size={26}/></div><div className="kg-city-tools"><label>City<select value={city} onChange={e=>choose(e.target.value)}>{cities.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><button className="btn btn-soft" disabled={locating} onClick={locate}><MapPin size={15}/> {locating?'Locating…':'Use my location'}</button><button className="btn btn-soft" disabled={busy} onClick={()=>setRevision(v=>v+1)} aria-label="Refresh forecast"><RefreshCw size={15}/></button></div>
 {notice&&<p role="status">{notice}</p>}{report?<><strong className="kg-city-temp">{Math.round(report.current.temperature)}°C</strong><p>{report.current.symbol?.replaceAll('_',' ')??'Model forecast'} · {report.location}</p><p>Humidity {report.current.humidity===null?'—':report.current.humidity+'%'} · Wind {report.current.wind_kmh===null?'—':report.current.wind_kmh+' km/h'}</p><div className="kg-city-days">{report.days.slice(0,full?7:4).map(d=><article key={d.date}><small>{new Date(d.date+'T12:00:00+05:30').toLocaleDateString('en-IN',{weekday:'short',timeZone:'Asia/Kolkata'})}</small><strong>{d.temperature_2m_max??'—'}°</strong><small>Low {d.temperature_2m_min??'—'}°</small></article>)}</div><small>Model estimates, not station readings. {report.stale?'Cached · ':''}Valid {new Date(report.current.valid_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST. Daily high/low from forecast samples. <a href="https://api.met.no/" target="_blank" rel="noopener noreferrer">MET Norway</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a></small></>:<p role="status">{busy?'Loading '+name+' forecast…':error||'Forecast unavailable.'}</p>}{error&&report&&<p role="status">{error} Showing last loaded forecast.</p>}{!full&&<a href={href('weather-alerts')}>View forecast</a>}<small>Location is optional. Only the chosen city is saved or sent to the forecast API.</small></section>;
}
