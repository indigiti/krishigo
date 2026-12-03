import {useEffect,useRef,useState} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type {Coordinates} from '../domain/sugarGeo';
export type MapMill=Coordinates&{code:string;name:string;label:string};
export default function SugarMillMap({origin,mills,onSelect}:{origin:Coordinates;mills:MapMill[];onSelect:(code:string)=>void}){
 const root=useRef<HTMLDivElement>(null),[tileError,setTileError]=useState(false);
 const callback=useRef(onSelect);callback.current=onSelect;
 useEffect(()=>{
  if(!root.current)return;
  setTileError(false);
  const map=L.map(root.current,{scrollWheelZoom:false}).setView([origin.latitude,origin.longitude],8);
  const tile=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',maxZoom:19,referrerPolicy:'strict-origin-when-cross-origin'});
  tile.on('tileerror',()=>setTileError(true));tile.addTo(map);
  const points:L.LatLngExpression[]=[[origin.latitude,origin.longitude]];
  L.circleMarker(points[0],{radius:8,color:'#2563eb',fillOpacity:1}).addTo(map).bindTooltip('Selected origin');
  for(const m of mills.slice(0,300)){
   const pos:L.LatLngExpression=[m.latitude,m.longitude];points.push(pos);
   const node=document.createElement('span');node.textContent=m.name+' · '+m.label;
   L.circleMarker(pos,{radius:8,color:'#166534',fillColor:'#16a34a',fillOpacity:.85}).addTo(map).bindTooltip(node).on('click',()=>callback.current(m.code));
  }
  if(points.length>1)map.fitBounds(L.latLngBounds(points),{padding:[24,24],maxZoom:12});
  return()=>{map.remove();};
 },[origin.latitude,origin.longitude,mills]);
 return <><div ref={root} aria-label="Interactive OpenStreetMap sugar mills" style={{height:420,width:'100%',zIndex:0}}/>{tileError&&<p role="status">Map tiles unavailable. The mill list and distance calculations remain available.</p>}{mills.length>300&&<p>Map shows first 300 matching mills; the list includes all loaded matches.</p>}</>;
}
