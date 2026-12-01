<?php
declare(strict_types=1);
namespace KrishiGo\Json;
use RuntimeException;
/** Private staging farm records, not land-title verification or agronomic advice. */
final class FarmWorkspace {
 public static function dispatch(string $method,string $path): never {
  if(\kg_env('KRISHIGO_API_MODE')!=='staging'||\kg_env('KRISHIGO_JSON_WORKFLOWS')!=='enabled')\kg_json(404,['error'=>'not_found']);
  $user=\kg_require_roles(['farmer','fpo','admin']);
  try {
   $dir=\kg_env('KRISHIGO_JSON_STORE_DIR');
   $registry=new \KrishiGo\Modules\Registry(dirname(__DIR__,2).'/fixtures/module-registry.json',$dir);
   $state=$registry->snapshot();
   if(!$state['configured'])\kg_json(503,['error'=>'module_store_required']);
   foreach($state['modules'] as $mod)if($mod['id']===21&&!$mod['enabled'])\kg_json(404,['error'=>'module_disabled']);
   $store=new Store($dir);
   $domain='farm-fields';$owner=$user['name'];
   if($method==='GET'&&$path==='/api/v1/staging/farm-fields'){
    $page=$_GET['page']??'1';
    if(!is_string($page)||!preg_match('/^[1-9][0-9]{0,2}$/D',$page)||(int)$page>500)\kg_json(422,['error'=>'invalid_page']);
    $result=$store->ownerPage($domain,$owner,(int)$page,30);
    \kg_json(200,$result+['private'=>true,'staging_only'=>true]);
   }
   if(!in_array($method,['POST','PATCH'],true))\kg_json(405,['error'=>'method_not_allowed']);
   \kg_check_csrf();
   \kg_begin_session();
   $now=time();$since=(int)($_SESSION['farm_window']??$now);$count=(int)($_SESSION['farm_count']??0);
   if($now-$since>=900){$since=$now;$count=0;}
   if($count>=60)\kg_json(429,['error'=>'staging_rate_limit']);
   $_SESSION['farm_window']=$since;$_SESSION['farm_count']=$count+1;
   $body=\kg_json_input(2048);
   $fields=[];
   foreach(['name'=>100,'district'=>80,'crop'=>80] as $key=>$max){
    $value=$body[$key]??null;
    if(!is_string($value)||trim($value)===''||strlen($value)>$max)\kg_json(422,['error'=>'invalid_fields']);
    $fields[$key]=trim($value);
   }
   $area=$body['area_sqm']??null;
   if(!is_int($area)||$area<1||$area>100000000)\kg_json(422,['error'=>'invalid_area']);
   $fields['area_sqm']=$area;
   $fields['status']='active';
   if($method==='POST'&&$path==='/api/v1/staging/farm-fields'){
    $key=(string)($_SERVER['HTTP_IDEMPOTENCY_KEY']??'');
    if(!preg_match('/^[A-Za-z0-9_-]{16,64}$/D',$key))\kg_json(422,['error'=>'idempotency_key_required']);
    $r=$store->create($domain,$owner,$fields+['revision'=>1],$key);
    \kg_json($r['created']?201:200,['item'=>$r['item'],'staging_only'=>true]);
   }
   if($method==='PATCH'&&preg_match('~^/api/v1/staging/farm-fields/('.RecordGuid::ROUTE.')$~D',$path,$m)){
    $rev=$body['revision']??null;$status=$body['status']??'active';
    if(!is_int($rev)||$rev<1||!in_array($status,['active','archived'],true))\kg_json(422,['error'=>'invalid_revision_or_status']);
    $fields['status']=$status;
    \kg_json(200,['item'=>$store->updateOwned($domain,RecordGuid::route($m[1]),$owner,$rev,$fields),'staging_only'=>true]);
   }
   \kg_json(404,['error'=>'not_found']);
  }catch(RuntimeException $e){
   $error=$e->getMessage();
   \kg_json(match($error){'RECORD_NOT_FOUND'=>404,'REVISION_CONFLICT','IDEMPOTENCY_CONFLICT'=>409,'JSON_CAPACITY_REACHED'=>507,default=>503},['error'=>strtolower($error)]);
  }
 }
}
