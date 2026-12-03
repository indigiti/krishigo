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
  for(const m of mills.slice(0,300))points.push([m.latitude,m.longitude]);
  const layer=L.layerGroup().addTo(map);
  function renderMarkers(){
   layer.clearLayers();const groups=new Map<string,MapMill[]>();
   for(const m of mills.slice(0,300)){const p=map.project([m.latitude,m.longitude],map.getZoom());const key=Math.floor(p.x/48)+':'+Math.floor(p.y/48);const group=groups.get(key)??[];group.push(m);groups.set(key,group);}
   for(const group of groups.values()){
    if(group.length>1){const lat=group.reduce((sum,m)=>sum+m.latitude,0)/group.length,lon=group.reduce((sum,m)=>sum+m.longitude,0)/group.length;
     const marker=L.circleMarker([lat,lon],{radius:14,color:'#166534',fillColor:'#16a34a',fillOpacity:.85}).addTo(layer).bindTooltip(group.length+' mills',{permanent:true,direction:'center'});
     marker.on('click',()=>{if(map.getZoom()<map.getMaxZoom())map.setView([lat,lon],map.getZoom()+2);else callback.current(group[0].code);});continue;}
    const m=group[0];
   const pos:L.LatLngExpression=[m.latitude,m.longitude];
   const node=document.createElement('span');node.textContent=m.name+' · '+m.label;
   L.circleMarker(pos,{radius:8,color:'#166534',fillColor:'#16a34a',fillOpacity:.85}).addTo(layer).bindTooltip(node).on('click',()=>callback.current(m.code));
   }
  }
  if(points.length>1)map.fitBounds(L.latLngBounds(points),{padding:[24,24],maxZoom:12});
  renderMarkers();map.on('zoomend',renderMarkers);
  return()=>{map.remove();};
 },[origin.latitude,origin.longitude,mills]);
 return <><div ref={root} aria-label="Interactive OpenStreetMap sugar mills" style={{height:420,width:'100%',zIndex:0}}/>{tileError&&<p role="status">Map tiles unavailable. The mill list and distance calculations remain available.</p>}{mills.length>300&&<p>Map shows first 300 matching mills; the list includes all loaded matches.</p>}</>;
}
