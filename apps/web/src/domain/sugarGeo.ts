export type Coordinates={latitude:number;longitude:number};
export const validCoordinates=(p:Coordinates)=>Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)&&Math.abs(p.latitude)<=90&&Math.abs(p.longitude)<=180;
export function distanceKm(a:Coordinates,b:Coordinates){
 if(!validCoordinates(a)||!validCoordinates(b))return Infinity;
 const rad=Math.PI/180,dlat=(b.latitude-a.latitude)*rad,dlon=(b.longitude-a.longitude)*rad;
 const h=Math.sin(dlat/2)**2+Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin(dlon/2)**2;
 return 6371.0088*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
}
export function quintalPrice(price:number,unit:string){
 if(!Number.isFinite(price)||price<=0)return null;
 const factors:Record<string,number>={kg:100,quintal:1,tonne:.1,'50kg':2};
 return Object.hasOwn(factors,unit)?price*factors[unit]:null;
}
export function landedEstimate(pricePerQuintal:number,distance:number,roadFactor:number,freightPerTonneKm:number,otherPerQuintal:number){
 if(![pricePerQuintal,distance,roadFactor,freightPerTonneKm,otherPerQuintal].every(Number.isFinite)||pricePerQuintal<=0||distance<0||roadFactor<1||freightPerTonneKm<0||otherPerQuintal<0)return null;
 return pricePerQuintal+distance*roadFactor*freightPerTonneKm/10+otherPerQuintal;
}
export const gradeKey=(s:string)=>s.toUpperCase().replace(/[^A-Z0-9]/g,'');
export function usdTonne(price:number,unit:string){return price>0&&Number.isFinite(price)?unit==='USD/tonne'?price:unit==='US-cent/lb'?price*22.0462262185:null:null;}
