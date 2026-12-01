<?php
declare(strict_types=1);
namespace KrishiGo\Json;
require_once __DIR__.'/Store.php';
require_once __DIR__.'/AccountApi.php';
require_once dirname(__DIR__).'/Modules/Registry.php';

/** Module-specific user listings and private nonbinding enquiries. No booking or payment claims. */
final class ServiceBoard {
 private const BOARDS=[
  9=>['title'=>'Machinery listings','action'=>'Enquire about machine','fields'=>['name'=>['Machine name','text',100],'district'=>['District','text',80],'condition'=>['Condition','text',80],'price_inr'=>['Asking price (INR)','integer',1000000000],'description'=>['Description','text',500]]],
  10=>['title'=>'Equipment rentals','action'=>'Request rental quote','fields'=>['name'=>['Equipment name','text',100],'district'=>['District','text',80],'rate_inr_day'=>['Indicative daily rate (INR)','integer',10000000],'available_from'=>['Available from','date',10],'description'=>['Terms and equipment details','text',500]]],
  12=>['title'=>'Transport and logistics','action'=>'Request transport quote','fields'=>['name'=>['Vehicle or service name','text',100],'origin'=>['Origin district','text',80],'destination'=>['Destination district','text',80],'capacity_kg'=>['Capacity (kg)','integer',10000000],'description'=>['Service details','text',500]]],
  13=>['title'=>'Agricultural services','action'=>'Request service quote','fields'=>['name'=>['Service name','text',100],'district'=>['District','text',80],'category'=>['Service category','text',80],'price_inr'=>['Indicative starting price (INR)','integer',10000000],'description'=>['Service details','text',500]]],
  15=>['title'=>'Local business directory','action'=>'Contact business in app','fields'=>['name'=>['Business name','text',100],'district'=>['District','text',80],'category'=>['Business category','text',80],'description'=>['Business description','text',500]]],
  17=>['title'=>'Storage and warehousing','action'=>'Request storage quote','fields'=>['name'=>['Facility name','text',100],'district'=>['District','text',80],'capacity_kg'=>['Capacity (kg)','integer',100000000],'storage_type'=>['Storage type','text',80],'description'=>['Conditions and availability','text',500]]],
  19=>['title'=>'Livestock information listings','action'=>'Request information','fields'=>['name'=>['Species / breed','text',100],'district'=>['District','text',80],'quantity'=>['Number of animals','integer',10000],'description'=>['Health and welfare information (not verified)','text',500]]],
  22=>['title'=>'Agricultural jobs','action'=>'Express interest in job','fields'=>['name'=>['Job title','text',100],'employer'=>['Employer name','text',100],'district'=>['District','text',80],'employment_type'=>['Employment type','text',80],'description'=>['Role and pay details','text',500]]],
  24=>['title'=>'Export opportunities','action'=>'Request export information','fields'=>['name'=>['Commodity or opportunity','text',100],'destination'=>['Destination market','text',80],'quantity_kg'=>['Indicative quantity (kg)','integer',100000000],'description'=>['Requirements and compliance details (not verified)','text',500]]]
 ];
 private static function fail(int $code,string $error):never{\kg_json($code,['error'=>$error]);}
 private static function key():string{
  $key=(string)($_SERVER['HTTP_IDEMPOTENCY_KEY']??'');if(!preg_match('/^[A-Za-z0-9_-]{16,64}$/D',$key))self::fail(422,'idempotency_key_required');return $key;
 }
 private static function text(array $body,string $k,int $max):string{
  $v=$body[$k]??null;if(!is_string($v)||trim($v)===''||strlen($v)>$max)self::fail(422,'invalid_'.$k);return trim($v);
 }
 private static function row(array $r,string $actor,bool $request=false):array{
  $r['is_owner']=hash_equals($r['owner'],$actor);
  if($request){
   $r['direction']=$r['is_owner']?'sent':'received';
   $r['status']=$r['fields']['request_state'];unset($r['fields']['recipient']);
  }else $r['status']=($r['fields']['listing_state']??'')==='withdrawn'?'withdrawn':match($r['status']){'reviewed-demo'=>'published','rejected-demo'=>'rejected',default=>'pending_review'};
  unset($r['owner'],$r['review'],$r['id']);return $r;
 }
 public static function dispatch(string $method,string $path):never{
  if(\kg_env('KRISHIGO_API_MODE')!=='staging'||\kg_env('KRISHIGO_JSON_WORKFLOWS')!=='enabled'||\kg_env('KRISHIGO_JSON_BOARDS')!=='enabled')self::fail(503,'service_board_not_enabled');
  if(!preg_match('~^/api/v1/service-board/(9|10|12|13|15|17|19|22|24)/(schema|listings|requests)(?:/('.RecordGuid::UUID.')/(review|withdraw|decision))?$~D',$path,$m))self::fail(404,'not_found');
  $id=(int)$m[1];$kind=$m[2];$listing='board-'.$id;$requests='board-request-'.$id;$schema=self::BOARDS[$id];
  $browse=\kg_connected_release()&&$method==='GET'&&!isset($m[3])&&($kind==='schema'||($kind==='listings'&&($_GET['scope']??'published')==='published'));
  $u=$browse?\kg_identity():\kg_require_roles(['farmer','buyer','fpo','editor','admin']);
  $guest=$u===null;$actor=$u['name']??'';$staff=in_array($u['role']??'',['editor','admin'],true);
  if($id===19&&\kg_env('KRISHIGO_LIVESTOCK_BOARD')!=='enabled')self::fail(503,'livestock_compliance_approval_required');
  try{
   $dir=\kg_env('KRISHIGO_JSON_STORE_DIR');$registry=new \KrishiGo\Modules\Registry(dirname(__DIR__,2).'/fixtures/module-registry.json',$dir);
   $snapshot=$registry->snapshot();if(!$snapshot['configured'])self::fail(503,'module_store_required');
   $enabled=array_column($snapshot['modules'],'enabled','id');if(!($enabled[$id]??false))self::fail(404,'module_disabled');
   if($method==='GET'&&$kind==='schema'&&!isset($m[3]))\kg_json(200,$schema+['can_post'=>!$guest&&!$staff,'can_review'=>$staff,'can_request'=>!$guest&&!$staff,'binding_booking'=>false]);
   $store=new Store($dir);
   if($method==='GET'&&!isset($m[3])){
    $page=$_GET['page']??'1';if(!is_string($page)||!preg_match('/^[1-9][0-9]?$/D',$page))self::fail(422,'invalid_page');
    if($kind==='requests')$data=$store->boardRequestPage($requests,$actor,(int)$page);
    elseif($kind==='listings'){
     $scope=$_GET['scope']??'published';
     if(!in_array($scope,['published','mine','review'],true))self::fail(422,'invalid_scope');
     if($scope==='review'&&!$staff)self::fail(403,'permission_denied');
     $data=match($scope){'published'=>$guest?$store->publicReviewedPage($listing,(int)$page,30):$store->reviewedPage($listing,(int)$page,30),'mine'=>$store->ownerPage($listing,$actor,(int)$page,30),default=>$store->records($listing,null,true)};
    }else self::fail(404,'not_found');
    $data['items']=array_map(fn($r)=>self::row($r,$actor,$kind==='requests'),$data['items']);
    if($guest)$data['items']=array_map(static fn($r)=>['guid'=>$r['guid'],'status'=>'published','fields'=>array_intersect_key($r['fields'],$schema['fields']),'is_owner'=>false,'created_at'=>$r['created_at']],$data['items']);$data['verified_provider']=false;$data['binding_booking']=false;
    \kg_json(200,$data);
   }
   if($method!=='POST')self::fail(405,'method_not_allowed');
   \kg_check_csrf();AccountApi::rate('board',$actor,60,900);$body=\kg_json_input(4096);
   if($kind==='listings'&&!isset($m[3])){
    if($staff)self::fail(403,'permission_denied');$fields=[];
    foreach($schema['fields'] as $name=>$spec){
     if($spec[1]==='integer'){
      $v=$body[$name]??null;if(!is_int($v)||$v<1||$v>$spec[2])self::fail(422,'invalid_'.$name);$fields[$name]=$v;
     }else{
      $v=self::text($body,$name,$spec[2]);
      if($spec[1]==='date'){$d=\DateTimeImmutable::createFromFormat('!Y-m-d',$v);if(!$d||$d->format('Y-m-d')!==$v)self::fail(422,'invalid_date');}
      $fields[$name]=$v;
     }
    }
    $fields['public_browse']=($body['public_consent']??null)===true?'yes':'no';
    $r=$store->create($listing,$actor,$fields,self::key());\kg_json($r['created']?201:200,['item'=>self::row($r['item'],$actor)]);
   }
   if($kind==='requests'&&!isset($m[3])){
    if($staff)self::fail(403,'permission_denied');
    $guid=$body['listing_guid']??null;if(!RecordGuid::valid($guid))self::fail(422,'invalid_listing');
    $lot=$store->reviewedRecord($listing,$guid);if(hash_equals($lot['owner'],$actor))self::fail(422,'own_listing');
    $r=$store->create($requests,$actor,['listing_guid'=>$guid,'recipient'=>$lot['owner'],'listing_name'=>$lot['fields']['name'],'message'=>self::text($body,'message',500),'request_state'=>'open','revision'=>1],self::key());
    \kg_json($r['created']?201:200,['item'=>self::row($r['item'],$actor,true),'binding_booking'=>false]);
   }
   $guid=$m[3]??'';$action=$m[4]??'';
   if($kind==='listings'&&$action==='review'){
    if(!$staff)self::fail(403,'permission_denied');$decision=$body['decision']??null;if(!in_array($decision,['approve','reject'],true))self::fail(422,'invalid_decision');
    $reason=self::text($body,'reason',300);if(strlen($reason)<10)self::fail(422,'review_reason_required');
    \kg_json(200,['item'=>self::row($store->review($listing,$guid,$decision,$actor,$reason),$actor)]);
   }
   if($kind==='listings'&&$action==='withdraw')\kg_json(200,['item'=>self::row($store->boardWithdraw($listing,$guid,$actor),$actor)]);
   if($kind==='requests'&&$action==='decision'){
    $decision=$body['decision']??null;$revision=$body['revision']??null;
    if(!in_array($decision,['respond','decline','cancel'],true)||!is_int($revision)||$revision<1)self::fail(422,'invalid_decision');
    $response=$decision==='respond'?self::text($body,'response',500):'';
    \kg_json(200,['item'=>self::row($store->boardRequestDecision($requests,$guid,$actor,$revision,$decision,$response),$actor,true),'binding_booking'=>false]);
   }
   self::fail(404,'not_found');
  }catch(\RuntimeException $e){self::fail(match($e->getMessage()){'RECORD_NOT_FOUND'=>404,'SELF_REVIEW_FORBIDDEN','DECISION_FORBIDDEN'=>403,'REVISION_CONFLICT','ALREADY_REVIEWED','IDEMPOTENCY_CONFLICT'=>409,'JSON_CAPACITY_REACHED'=>507,default=>503},strtolower($e->getMessage()));}
 }
}
