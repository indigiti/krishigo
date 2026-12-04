import registry from '../config/module-registry.json';
export const BASE='/krishigo/';
const fixed:Record<string,string>={
 home:'',account:'account', 'personal-search':'search',notifications:'notifications',media:'account/media','farm-activity':'farm/activity', 'account-admin':'admin/accounts', 'admin-centre':'admin/overview',farm:'farm',operations:'admin/imports','sugar-admin':'admin/sugar',admin:'admin',
 'mandi-prices':'mandi','buy-sell-marketplace':'marketplace',
 'mandi-pune':'mandi/pune','mandi-india':'mandi/india',
 commodities:'commodities','commodity-mcx':'commodities/mcx','commodity-ncdex':'commodities/ncdex',
 'commodity-global':'commodities/global',sugar:'sugar','sugar-wholesale':'sugar/wholesale','sugar-tenders':'sugar/tenders','sugar-nearby':'sugar/nearby','sugar-map':'sugar/map','sugar-mills':'sugar/mills'
};
const map=new Map<string,string>(registry.modules.map(m=>[m.key,m.key]));
for(const [key,path] of Object.entries(fixed))map.set(key,path);
const reverse=new Map(Array.from(map,([key,path])=>[path,key]));
export function href(key:string):string {
 const path=map.get(key);if(path===undefined)throw new Error('unknown_route');
 return BASE+(path?path+'/':'');
}
export function resolve(pathname:string,hash=''):string {
 if(pathname!==BASE.slice(0,-1)&&!pathname.startsWith(BASE))return 'not-found';
 const suffix=pathname===BASE.slice(0,-1)?'':pathname.slice(BASE.length).replace(/\/$/,'');
 // Legacy hash links accepted only at the application root. No arbitrary redirects.
 if(suffix===''&&hash&&map.has(hash.slice(1)))return hash.slice(1);
 return reverse.get(suffix)??'not-found';
}
export function currentRoute(){return resolve(window.location.pathname,window.location.hash);}
export function navigate(key:string){
 const target=href(key);if(window.location.pathname===target&&!window.location.hash)return;
 window.history.pushState(null,'',target);window.dispatchEvent(new PopStateEvent('popstate'));
}
export function canonicalize(){
 const route=currentRoute();if(route==='not-found')return;
 const target=href(route);
 if(window.location.pathname!==target||window.location.hash)window.history.replaceState(null,'',target+window.location.search);
}

// Only registered internal route keys may become post-login destinations.
export function returnRoute(value:string|null):string|null{
 return value&&value!=='account'&&map.has(value)?value:null;
}
export function loginHref(key=currentRoute(),intent?:string):string{
 const destination=returnRoute(key);
 if(!destination)return href('account');
 const q=new URLSearchParams({returnTo:destination});
 if(intent&&['participate','enquire','post','manage'].includes(intent))q.set('intent',intent);
 return href('account')+'?'+q.toString();
}
export function completeLogin():boolean{
 const dest=returnRoute(new URLSearchParams(window.location.search).get('returnTo'));
 if(!dest)return false;
 // Replace login history; do not replay or submit any mutation.
 window.location.replace(href(dest));
 return true;
}
