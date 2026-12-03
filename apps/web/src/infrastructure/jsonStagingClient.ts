/** M12 staging-only JSON client. Same-origin, cookie session; no external delivery. */
export type DemoDomain = 'marketplace'|'buyers'|'community'|'plant'|'services'|'editorial';
export const domainFields: Record<DemoDomain, Array<{key:string;label:string;kind?:'number';hint:string}>>={
 marketplace:[{key:'crop',label:'Crop',hint:'Tomato'},{key:'district',label:'District',hint:'Pune'},{key:'grade',label:'Grade',hint:'A'},{key:'quantity_kg',label:'Quantity (kg)',kind:'number',hint:'1000'},{key:'price_per_kg',label:'Price (₹/kg)',kind:'number',hint:'24'}],
 buyers:[{key:'crop',label:'Crop',hint:'Tomato'},{key:'district',label:'District',hint:'Pune'},{key:'quantity_kg',label:'Quantity (kg)',kind:'number',hint:'500'}],
 community:[{key:'topic',label:'Topic',hint:'Soil moisture'},{key:'body',label:'Discussion',hint:'Field observation; no expert verification'}],
 plant:[{key:'crop',label:'Crop',hint:'Tomato'},{key:'district',label:'District',hint:'Pune'},{key:'symptoms',label:'Observation (not diagnosis)',hint:'Describe the observed symptoms'}],
 services:[{key:'service_type',label:'Service category',hint:'Tractor rental'},{key:'district',label:'District',hint:'Pune'},{key:'description',label:'Request details',hint:'Fictional service request'}],
 editorial:[{key:'title',label:'Headline',hint:'Draft agricultural update'},{key:'summary',label:'Summary',hint:'Requires official source verification'},{key:'category',label:'Category: News / Guide / Scheme / Learning',hint:'News'}]
};
export type ModuleDraftField={key:string;label:string;type:'text'|'integer'|'date'|'enum'|'https_url';max?:number;options?:string[];example:string|number};
export type ModuleDraftSchema={schema:1;module_id:number;staging_only:true;delivery_enabled:false;purpose:string;roles:string[];fields:ModuleDraftField[]};
export type CropSeries={id:string;market:string;source:string;market_id:string;feed:string;commodity:string;commodity_mr:string;variety:string;grade:string;unit:string;currency:string;price_type:string};
export type CropHistoryPoint={date:string;price:number;min:number;max:number;imported_at:string;revised_report:boolean};
export type CivicKind='fpo'|'recognition';
export type CivicRecord={guid:string;title:string;district:string;description:string;status:string;revision:number;is_owner:boolean;is_nominee?:boolean;my_membership?:string|null;member_count?:number;members?:Record<string,{status:string;updated_at:string}>;review_note?:string};
export type BoardSchema={title:string;action:string;fields:Record<string,[string,'text'|'integer'|'date',number]>;can_post:boolean;can_review:boolean;can_request:boolean};
export type BoardRecord={guid:string;status:string;fields:Record<string,string|number>;is_owner:boolean;direction?:'sent'|'received';created_at:string};
export type CityWeather={location:string;location_id:string;source:string;source_url:string;license_url:string;retrieved_at:string;stale:boolean;days:WeatherDay[];current:{temperature:number;humidity:number|null;wind_kmh:number|null;valid_at:string;symbol:string|null};official_alerts_connected:false};
export type WeatherDay={date:string;temperature_2m_max:number|null;temperature_2m_min:number|null;precipitation_sum:number|null;precipitation_probability_max:number|null;wind_speed_10m_max:number|null};
export type PrivateMedia={guid:string;name:string;mime:string;bytes:number;sha256:string;created_at:string};
export type ContentRecord={guid:string;status:string;created_at:string;fields:{title:string;summary:string;source_url:string;source_date:string;provider?:string;category?:string;authorization_reference?:string}};
export type CommunityPost={guid:string;status:string;created_at:string;fields:{topic:string;body:string;category:string}};
export type ContentKind='news'|'knowledge'|'schemes'|'learning'|'finance';
export type TradeOffer={guid:string;status:string;crop:string;district:string;grade:string;quantity_kg:number;price_paise_kg:number;revision:number;is_owner?:boolean;created_at:string};
export type TradeEnquiry={guid:string;offer_guid:string;quantity_kg:number;message:string;response?:string;status:string;revision:number;direction:'sent'|'received';crop:string;created_at:string};
export type AccountProfile={username:string;guid:string|null;display_name:string;district:string;language:string;role:string;active:boolean;verified_identity:false};
export type DemoIdentity = {name:string;role:string;demo:boolean}|null;
export type DemoRecord={id:number;guid?:string;owner:string;status:string;fields:Record<string,string|number>;created_at:string};
export type QueueJob={id:number;kind:string;status:string;attempts:number;max_attempts:number;created_at:string;result?:Record<string,unknown>;last_error?:string};
export type QueueHealth={ok:boolean;database:'none';counts:Record<string,number>;recovered:boolean};
const base=(import.meta.env.VITE_JSON_API_BASE_URL||'/api/v1').replace(/\/$/,'');
function url(path:string){const value=new URL(base+path,window.location.origin);if(value.origin!==window.location.origin)throw new Error('same_origin_required');return value.toString();}
export class JsonStagingClient {
 private csrf='';
 private async call<T>(method:string,path:string,body?:Record<string,unknown>,key=''):Promise<T>{
  const response=await fetch(url(path),{
   method,credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000),
   headers:{Accept:'application/json',...(body?{'Content-Type':'application/json','X-CSRF-Token':this.csrf}:{}),...(key?{'Idempotency-Key':key}:{})},
   ...(body?{body:JSON.stringify(body)}:{})
  });
  const data=await response.json().catch(()=>({error:'invalid_api_response'})) as Record<string,unknown>;
  if(!response.ok)throw new Error(typeof data.error==='string'?data.error:'HTTP '+response.status);
  return data as T;
 }
 async serviceReadiness(){return this.call<{configured:boolean;revision:string;live_verified:false;services:Array<{name:string;module:number|null;configured:boolean;module_enabled:boolean|null;settings:string[]}>}>('GET','/admin/service-readiness');}
 async changeServiceModule(id:number,enabled:boolean,revision:string){return this.call<{ok:boolean;revision:string}>('POST','/admin/module-controls/'+id,{enabled,expected_revision:revision});}
 async commodityRegistry(){return this.call<{exchanges:Array<{id:string;name:string;region:string}>;commodities:Array<{id:string;category:string}>}>('GET','/staging/commodities/registry');}
 async commodityRates(exchange:string,commodity:string,date:string,offset:number){return this.call<{status:string;count:number;trade_date?:string;report_age_days?:number;items:Array<{commodity:string;symbol:string;contract_id:string;expiry:string;currency:string;quote_unit:string;open:number|null;high:number|null;low:number|null;close:number|null;settlement:number|null;volume:number|null;open_interest:number|null}>}>('GET','/staging/commodities/rates?'+new URLSearchParams({exchange,commodity,date:date||'latest',offset:String(offset)}));}
 async marketRates(partition:string,offset=0,limit=50,history=false){return this.call<{status:string;count:number;imported_at?:string;snapshot_id?:string;history_limited?:boolean;sync?:{enabled:boolean;state:string;queued:boolean;last_checked_at:string|null;last_result:string|null;heartbeat_at:string|null;next_check_in_seconds:number};items:Array<{commodity:string;market:string;price:number;min:number;max:number;unit:string;price_type:string;report_date:string;stale:boolean;source:string;grade?:string;tax_basis?:string;tender_id?:string;tender_number?:string;mill_code?:string;state_zone?:string;season?:string;rate_ex_gst?:number;gst_amount?:number;payment_date?:string;lifting_date?:string}>}>('GET','/staging/market-data/rates?'+new URLSearchParams({partition,offset:String(offset),limit:String(limit),...(history?{history:'1'}:{})}));}
 async sugar360ImportStatus(dataset:string){return this.call<{id?:string;dataset:string;status:string;error?:string;result?:{count:number;sha256?:string;conflicting_mill_states?:string[]}}>('GET','/staging/market-data/sugar360-admin?'+new URLSearchParams({dataset}));}
 async sugar360ImportAction(body:Record<string,unknown>){return this.call<Awaited<ReturnType<JsonStagingClient['sugar360ImportStatus']>>>('POST','/staging/market-data/sugar360-admin',body);}
 async sugar360(dataset:string,offset=0){return this.call<{status:string;count:number;snapshot_id?:string;imported_at?:string;items:Array<{guid:string;dataset:string;report_date:string;market:string;grade:string;unit:string;currency:string;tax_basis:string;price:number;mill_code?:string;state_zone?:string;season?:string;payment_date?:string;lifting_date?:string;contract_month?:string;change_raw?:string;volume?:number;location?:{guid:string;latitude:number;longitude:number;district:string;verified_date:string}}>}>('GET','/staging/market-data/rates?'+new URLSearchParams({partition:'sugar360-'+dataset,offset:String(offset),limit:'200'}));}
 async marketStatus(partition:string){return this.call<{sources:Record<string,{status:string;attempted_at:string|null;count:number|null}>}>('GET','/staging/market-data/status?'+new URLSearchParams({partition}));}
 async knowledgeQuery(query:string,generate=false,external_consent=false){
  const response=await fetch(url('/knowledge-assistant/query'),{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(30000),headers:{Accept:'application/json','Content-Type':'application/json','X-CSRF-Token':this.csrf},body:JSON.stringify({query,generate,external_consent})});
  const data=await response.json().catch(()=>({error:'invalid_api_response'}));
  if(!response.ok)throw Error(typeof data.error==='string'?data.error:'HTTP '+response.status);
  return data as {status:string;sources:Array<{guid:string;title:string;summary:string;source_url:string;source_date:string}>;answer:string|null;generated:boolean;model_configured:boolean};
 }
 async cropSeries(partition:string,q:string,page=1){return this.call<{status:string;items:CropSeries[];total:number;page?:number;limit?:number}>('GET','/crop-history/series?'+new URLSearchParams({partition,q,page:String(page)}));}
 async cropHistory(partition:string,series:string,days:string){return this.call<{status:string;items:CropHistoryPoint[];total:number;from?:string;to?:string;snapshots_read?:number;scan_limited:boolean}>('GET','/crop-history/rates?'+new URLSearchParams({partition,series,days}));}
 async civicList(kind:CivicKind,scope:string,page=1,q=''){return this.call<{items:CivicRecord[];total:number;page:number;limit:number}>('GET','/'+kind+'?'+new URLSearchParams({scope,page:String(page),q}));}
 async civicCreate(kind:CivicKind,body:Record<string,unknown>,key:string){return this.call<{item:CivicRecord}>('POST','/'+kind,body,key);}
 async civicAction(kind:CivicKind,id:string,body:Record<string,unknown>,key:string){return this.call<{item:CivicRecord}>('POST','/'+kind+'/'+id+'/action',body,key);}
 async boardSchema(id:number){return this.call<BoardSchema>('GET','/service-board/'+id+'/schema');}
 async boardList(id:number,kind:'listings'|'requests',scope='published',page=1){return this.call<{items:BoardRecord[];total?:number;page?:number;limit?:number}>('GET','/service-board/'+id+'/'+kind+'?'+new URLSearchParams({scope,page:String(page)}));}
 async boardCreate(id:number,kind:'listings'|'requests',body:Record<string,unknown>,key:string){return this.call('POST','/service-board/'+id+'/'+kind,body,key);}
 async boardAction(id:number,kind:'listings'|'requests',guid:string,action:string,body:Record<string,unknown>){return this.call('POST','/service-board/'+id+'/'+kind+'/'+guid+'/'+action,body);}
 async cityWeather(location:string){return this.call<CityWeather>('GET','/public-weather/forecast?'+new URLSearchParams({location}));}
 async weatherLocations(){return this.call<{locations:Array<{id:string;name:string}>}>('GET','/weather/locations');}
 async weatherForecast(location:string){return this.call<{location:string;source:string;source_url:string;retrieved_at:string;stale:boolean;days:WeatherDay[];official_alerts_connected:false}>('GET','/weather/forecast?'+new URLSearchParams({location}));}
 async mediaList(){return this.call<{items:PrivateMedia[];used_bytes:number;quota_bytes:number;max_file_bytes:number}>('GET','/account/media');}
 async mediaUpload(file:File){
  const body=new FormData();body.append('file',file);
  const response=await fetch(url('/account/media'),{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(60000),headers:{Accept:'application/json','X-CSRF-Token':this.csrf},body});
  const data=await response.json().catch(()=>({error:'invalid_api_response'}));
  if(!response.ok)throw Error(typeof data.error==='string'?data.error:'HTTP '+response.status);
  return data as {item:PrivateMedia};
 }
 mediaDownload(id:string){return url('/account/media/'+encodeURIComponent(id));}
 async mediaDelete(id:string){return this.call('DELETE','/account/media/'+encodeURIComponent(id),{});}
 async resources(module:number,q=''){return this.call<{items:Array<{guid:string;title:string;summary:string;url:string;source_date:string;source:string;imported_at:string}>;total:number;status:string}>('GET','/resources?'+new URLSearchParams({module:String(module),q}));}
 async communityList(scope='published',page=1){return this.call<{items:CommunityPost[];total?:number;page?:number;limit?:number}>('GET','/community-discussions?'+new URLSearchParams({scope,page:String(page)}));}
 async communityCreate(body:Record<string,unknown>,key:string){return this.call('POST','/community-discussions',body,key);}
 async communityReview(guid:string,decision:string,reason:string){return this.call('POST','/community-discussions/'+guid+'/review',{decision,reason});}
 async contentList(kind:ContentKind,scope:string,page=1){return this.call<{items:ContentRecord[];total?:number;page?:number;limit?:number}>('GET','/content-library/'+kind+'?'+new URLSearchParams({scope,page:String(page)}));}
 async contentCreate(kind:ContentKind,body:Record<string,unknown>,key:string){return this.call('POST','/content-library/'+kind,body,key);}
 async contentReview(kind:ContentKind,id:string,decision:string,reason:string){return this.call('POST','/content-library/'+kind+'/'+id+'/review',{decision,reason});}
 async tradeOffers(scope:string,page=1,q=''){return this.call<{items:TradeOffer[];total:number;page:number;limit:number}>('GET','/trade/offers?'+new URLSearchParams({scope,page:String(page),q}));}
 async tradeEnquiries(page=1){return this.call<{items:TradeEnquiry[];total:number;page:number;limit:number}>('GET','/trade/enquiries?page='+page);}
 async tradeCreate(kind:'offers'|'enquiries',body:Record<string,unknown>,key:string){return this.call('POST','/trade/'+kind,body,key);}
 async tradeDecision(kind:'offers'|'enquiries',id:string,revision:number,decision:string,response=''){return this.call('POST','/trade/'+kind+'/'+id+'/decision',{revision,decision,response},crypto.randomUUID());}
 async personalSearch(q:string){return this.call<{items:Array<{domain:string;guid:string;status:string;fields:Record<string,string|number>;created_at:string}>;truncated:boolean}>('GET','/account/search?'+new URLSearchParams({q}));}
 async personalNotifications(){return this.call<{items:Array<{domain:string;guid:string;status:string;created_at:string}>;truncated:boolean}>('GET','/account/notifications');}
 async farmActivity(page=1){return this.call<{items:DemoRecord[];total:number;page:number;limit:number}>('GET','/account/activity/records?page='+page);}
 async saveFarmActivity(body:Record<string,unknown>,key:string){return this.call<{item:DemoRecord}>('POST','/account/activity/records',body,key);}
 async register(body:{username:string;display_name:string;password:string;role:string}){return this.call<{status:string}>('POST','/auth/register',body);}
 async profile(){return this.call<{profile:AccountProfile}>('GET','/account/profile');}
 async saveProfile(body:{display_name:string;district:string;language:string}){return this.call<{profile:AccountProfile}>('PATCH','/account/profile',body);}
 async changePassword(current_password:string,new_password:string){return this.call('POST','/account/password',{current_password,new_password});}
 async accounts(){return this.call<{accounts:AccountProfile[]}>('GET','/admin/accounts');}
 async accountActive(username:string,active:boolean){return this.call('POST','/admin/accounts',{username,active});}
 async dashboard(){return this.call<{collections:Array<{domain:string;count:number;recent:Array<{guid:string|null;status:string;created_at:string}>}>}>('GET','/account/dashboard');}
 async initialize(){const a=await this.call<{csrf_token:string}>('GET','/auth/csrf');this.csrf=a.csrf_token;}
 async identity(){return this.call<{identity:DemoIdentity}>('GET','/auth/me');}
 async login(username:string,password:string){
  const r=await this.call<{identity:DemoIdentity;csrf_token:string}>('POST','/auth/login',{username,password});
  this.csrf=r.csrf_token;return r.identity;
 }
 async logout(){await this.call('POST','/auth/logout',{});this.csrf='';await this.initialize();}
 async records(domain:DemoDomain,mine=false){
  return this.call<{demo:boolean;items:DemoRecord[]}>('GET',`/staging/records/${domain}${mine?'?mine=1':''}`);
 }
 async create(domain:DemoDomain,fields:Record<string,unknown>){
  return this.call<{demo:boolean;item:DemoRecord;replayed:boolean}>('POST',`/staging/records/${domain}`,fields,crypto.randomUUID());
 }
 /** Match only moderated sample lots; no enquiry or communication is triggered. */
 async matches(crop:string,district:string,quantityKg:number){
  const params=new URLSearchParams({crop,district,quantity_kg:String(quantityKg)});
  return this.call<{demo:boolean;matched:number;items:DemoRecord[];enquiries_sent:false}>('GET','/staging/marketplace/matches?'+params.toString());
 }
 async moduleSchema(moduleId:number){return this.call<ModuleDraftSchema>('GET',`/staging/module-drafts/${moduleId}/schema`);}
 async moduleDrafts(moduleId:number){return this.call<{demo:true;private:true;items:DemoRecord[]}>('GET',`/staging/module-drafts/${moduleId}`);}
 async saveModuleDraft(moduleId:number,title:string,note:string,details:Record<string,string|number>){
  return this.call<{demo:true;private:true;item:DemoRecord}>('POST',`/staging/module-drafts/${moduleId}`,{title,note,details},crypto.randomUUID());
 }
 async pending(domain:DemoDomain){return this.call<{pending:DemoRecord[]}>('GET',`/staging/admin/records/${domain}`);}
 async decide(domain:DemoDomain,id:number|string,decision:'approve'|'reject'){
  return this.call<{item:DemoRecord}>('POST',`/staging/admin/records/${domain}/${id}/review`,{decision});
 }
 async inputCapabilities(){return this.call<{staging_only:true;collections:string[];real_ocr:false;generative_ai:false;verified_external_feeds:false}>('GET','/staging/inputs/capabilities');}
 async inputSchemas(){return this.call<{staging_only:true;schemas:Record<string,{fields:Array<{key:string;label:string;type:string;max:number;options:string[]|null}>;private:boolean;create_allowed:boolean}>}>('GET','/staging/inputs/schemas');}
 async inputList(kind:string,mine:boolean){return this.call<{staging_only:true;items:DemoRecord[];private:boolean}>('GET','/staging/inputs/records/'+encodeURIComponent(kind)+(mine?'?mine=1':''));}
 async inputCreate(kind:string,fields:Record<string,string>){return this.call<{staging_only:true;item:DemoRecord;external_publication:false}>('POST','/staging/inputs/records/'+encodeURIComponent(kind),fields,crypto.randomUUID());}
 async inputPending(kind:string){return this.call<{staging_only:true;pending:DemoRecord[]}>('GET','/staging/inputs/admin/'+encodeURIComponent(kind));}
 async inputReview(kind:string,id:number|string,decision:'approve'|'reject',reason:string){return this.call<{staging_only:true;item:DemoRecord;regulatory_certification:false}>('POST','/staging/inputs/admin/'+encodeURIComponent(kind)+'/'+id+'/review',{decision,reason});}
 async inputSearch(q:string,assistant=false){return this.call<{staging_only:true;results:Array<{kind:string;id:number;title:string;summary:string;source_url:string;source_date:string;status:string}>;answer:string;generative_ai:false}>('GET','/staging/inputs/'+(assistant?'assistant':'search')+'?q='+encodeURIComponent(q));}
 async inputAlerts(batch:string){return this.call<{staging_only:true;matches:Array<{status:string;fields:Record<string,string>}>;official_recall_feed_connected:false;notifications_sent:false}>('GET','/staging/inputs/alerts?batch='+encodeURIComponent(batch));}
  async inputWatchAlerts(){return this.call<{staging_only:true;alerts:Array<{watch_id:number;recall:Record<string,string>;reviewed_demo:true}>;in_app_only:true;email_sent:false;whatsapp_sent:false}>('GET','/staging/inputs/watch-alerts');}
 async inputRegulatoryUpdates(since=''){return this.call<{staging_only:true;updates:Array<{id:number;fields:Record<string,string>;status:string}>;live_source_monitoring:false}>('GET','/staging/inputs/regulatory-updates'+(since?'?since='+encodeURIComponent(since):''));}
 async inputDeleteWatch(id:number|string){return this.call<{deleted:true}>('DELETE','/staging/inputs/records/watches/'+id,{});}
  async farmFields(page=1){return this.call<{items:DemoRecord[];page:number;limit:number;total:number}>('GET','/staging/farm-fields?page='+page);}
 async createFarmField(fields:Record<string,unknown>,key:string){return this.call<{item:DemoRecord}>('POST','/staging/farm-fields',fields,key);}
 async updateFarmField(id:number|string,fields:Record<string,unknown>){return this.call<{item:DemoRecord}>('PATCH','/staging/farm-fields/'+id,fields);}
 async doctor(){return this.call<{schema:number;ok:boolean;status:'healthy'|'attention';checks:Array<{id:string;severity:'ok'|'attention'|'critical';message:string}>;summary:{diagnostic_domains:number;enabled_diagnostic_domains:number;restored_snapshots:number;queue_pending:number;queue_failed:number;queue_dead:number;available_private_storage_mb:number|null};database:'none';generated_at:string}>('GET','/staging/operations/doctor');}
 async health(){return this.call<{domains:Record<string,{records:number;pending:number;enabled:boolean;recovered:boolean}>;database:string}>('GET','/staging/workflows/health');}
 async queue(){return this.call<{items:QueueJob[];health:QueueHealth}>('GET','/staging/jobs');}
 async enqueue(domain:DemoDomain){return this.call('POST','/staging/jobs',{kind:'domain_snapshot',domain});}
 async process(){return this.call('POST','/staging/jobs/process',{});}
 async recover(){return this.call('POST','/staging/jobs/recover',{});}
}
export const jsonStagingClient=new JsonStagingClient();
