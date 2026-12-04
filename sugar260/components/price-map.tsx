'use client';
import {useEffect,useRef,useState} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type {Position,PricePin} from '@/lib/geo';
const fmt=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
export default function PriceMap({pins,tiles,origin,radius,selected,onSelect}:{pins:PricePin[];tiles:boolean;origin:Position|null;radius:number;selected:string;onSelect:(id:string)=>void}){
 const root=useRef<HTMLDivElement>(null),mapRef=useRef<L.Map|null>(null),callback=useRef(onSelect),[tileError,setTileError]=useState(false);
 callback.current=onSelect;
 useEffect(()=>{
  if(!root.current)return;
  const map=L.map(root.current,{scrollWheelZoom:false,minZoom:4,maxZoom:18,preferCanvas:true}).setView([22,79],5);mapRef.current=map;
  return()=>{mapRef.current=null;map.remove()};
 },[]);
 useEffect(()=>{
  const map=mapRef.current;if(!map||!tiles)return;setTileError(false);
  const layer=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',maxZoom:19,referrerPolicy:'strict-origin-when-cross-origin'});
  layer.on('tileerror',()=>setTileError(true));layer.addTo(map);return()=>{layer.remove();};
 },[tiles]);
 useEffect(()=>{
  const map=mapRef.current;if(!map)return;
  const markers=L.layerGroup().addTo(map),points:L.LatLngExpression[]=[];
  const low=Math.min(...pins.map(p=>p.price)),high=Math.max(...pins.map(p=>p.price));
  if(origin){const pos:L.LatLngExpression=[origin.latitude,origin.longitude];L.circle(pos,{radius:radius*1000,color:'#2563eb',fillOpacity:.04,weight:1,dashArray:'6 4'}).addTo(markers);L.circleMarker(pos,{radius:6,color:'#2563eb',fillOpacity:1}).addTo(markers).bindTooltip('Selected origin');points.push(pos);}
  for(const p of pins)points.push([p.latitude,p.longitude]);
  const groupLayer=L.layerGroup().addTo(markers);
  function render(){
   if(!map)return;groupLayer.clearLayers();const groups=new Map<string,PricePin[]>();
   for(const p of pins){const xy=map.project([p.latitude,p.longitude],map.getZoom());const key=map.getZoom()>=12?p.id:Math.floor(xy.x/72)+':'+Math.floor(xy.y/48);const g=groups.get(key)??[];g.push(p);groups.set(key,g);}
   for(const group of groups.values()){
    if(group.length>1){const lat=group.reduce((a,p)=>a+p.latitude,0)/group.length,lon=group.reduce((a,p)=>a+p.longitude,0)/group.length;const marker=L.circleMarker([lat,lon],{radius:15,color:'#166534',fillColor:'#166534',fillOpacity:.9}).addTo(groupLayer).bindTooltip(group.length+' markets',{permanent:true,direction:'center',className:'sugar-map-cluster'});marker.on('click',()=>map.setView([lat,lon],Math.min(18,map.getZoom()+2)));continue;}
    const p=group[0],t=(p.price-low)/(high-low||1),color=t<.34?'#15803d':t<.67?'#b45309':'#b91c1c',node=document.createElement('span');node.textContent=p.name+' · '+fmt.format(p.price);
    const m=L.circleMarker([p.latitude,p.longitude],{radius:p.id===selected?10:7,color:p.id===selected?'#0f172a':color,weight:p.id===selected?3:2,fillColor:color,fillOpacity:.92}).addTo(groupLayer).bindTooltip(node,{permanent:true,direction:'top',offset:[0,-6],className:'sugar-map-price'});m.on('click',()=>callback.current(p.id));
   }
  }
  if(points.length>1)map.fitBounds(L.latLngBounds(points),{padding:[45,45],maxZoom:11});else if(points.length===1)map.setView(points[0],8);else map.setView([22,79],5);
  render();map.on('zoomend',render);return()=>{map.off('zoomend',render);markers.remove()};
 },[pins,origin,radius,selected]);
 return <><div ref={root} role="region" aria-label="Sugar price map" className="sugar-price-map h-[430px] md:h-[550px] w-full rounded-lg border border-border"/>{tiles&&tileError&&<p className="mt-2 text-xs text-muted-foreground">Map tiles unavailable. Price markers and comparison table remain usable.</p>}</>;
}
