<?php
declare(strict_types=1);
namespace KrishiGo\Json;
require_once __DIR__.'/Store.php';
require_once __DIR__.'/AccountApi.php';
require_once dirname(__DIR__).'/Modules/Registry.php';
/** Owner-only records. Status feed derived from persisted decisions; no external delivery. */
final class PersonalWorkspace {
 private const DOMAINS=['marketplace'=>2,'buyers'=>3,'community'=>4,'editorial'=>5,'services'=>13,'plant'=>21,'farm-fields'=>21,'farm-activity'=>21];
 private static function fail(int $status,string $error):never{\kg_json($status,['error'=>$error]);}
 public static function dispatch(string $method,string $path):never {
  if(\kg_env('KRISHIGO_API_MODE')!=='staging'||\kg_env('KRISHIGO_JSON_WORKFLOWS')!=='enabled')self::fail(404,'not_found');
  $user=\kg_require_roles(['farmer','buyer','fpo','editor','admin']);$owner=$user['name'];
  try {
   $dir=\kg_env('KRISHIGO_JSON_STORE_DIR');$store=new Store($dir);
   $registry=new \KrishiGo\Modules\Registry(dirname(__DIR__,2).'/fixtures/module-registry.json',$dir);
   $snapshot=$registry->snapshot();if(!$snapshot['configured'])self::fail(503,'module_store_required');
   $enabled=array_column($snapshot['modules'],'enabled','id');
   if(in_array($path,['/api/v1/account/search','/api/v1/account/notifications'],true)){
    if($method!=='GET')self::fail(405,'method_not_allowed');
    $search=$path==='/api/v1/account/search';
    $q=$_GET['q']??'';
    if($search&&(!is_string($q)||strlen(trim($q))<2||strlen($q)>100))self::fail(422,'invalid_query');
    AccountApi::rate('personal-read',$owner,120,900);
    $results=[];
    foreach(self::DOMAINS as $domain=>$module){
     if(!($enabled[$module]??false))continue;
     if($search){
      for($page=1;$page<=10;$page++){
       $data=$store->ownerPage($domain,$owner,$page,50);
       foreach($data['items'] as $row){
        if(stripos(implode(' ',array_map('strval',$row['fields'])),trim($q))===false)continue;
        $results[]=['domain'=>$domain,'guid'=>$row['guid'],'status'=>$row['status'],'fields'=>$row['fields'],'created_at'=>$row['created_at']];
        if(count($results)>=100)break 3;
       }
       if($page*50>=$data['total'])break;
      }
     }else{
      foreach($store->ownerPage($domain,$owner,1,10)['items'] as $row){
       if(!in_array($row['status'],['reviewed-demo','rejected-demo'],true))continue;
       $results[]=['domain'=>$domain,'guid'=>$row['guid'],'status'=>$row['status'],'created_at'=>$row['review']['at']??$row['created_at']];
      }
     }
    }
    usort($results,fn($a,$b)=>strcmp($b['created_at'],$a['created_at']));
    \kg_json(200,['items'=>array_slice($results,0,$search?100:50),'scope'=>'own_records','delivery_enabled'=>false,'truncated'=>count($results)>=($search?100:50)]);
   }
   if(!in_array($user['role'],['farmer','fpo','admin'],true))self::fail(403,'permission_denied');
   if(!($enabled[21]??false))self::fail(404,'module_disabled');
   $domain='farm-activity';
   if($path==='/api/v1/account/activity/records'&&$method==='GET'){
    $page=$_GET['page']??'1';if(!is_string($page)||!preg_match('/^[1-9][0-9]?$/D',$page))self::fail(422,'invalid_page');
    \kg_json(200,$store->ownerPage($domain,$owner,(int)$page,30));
   }
   if($path!=='/api/v1/account/activity/records'||$method!=='POST')self::fail(405,'method_not_allowed');
   \kg_check_csrf();AccountApi::rate('farm-activity',$owner,60,900);
   $body=\kg_json_input();$field=$body['field_guid']??null;$date=$body['date']??null;$kind=$body['kind']??null;$note=$body['note']??null;$cost=$body['cost_paise']??null;
   if(!RecordGuid::valid($field)||!is_string($date)||!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$date)||
      !($d=\DateTimeImmutable::createFromFormat('!Y-m-d',$date))||$d->format('Y-m-d')!==$date||
      !in_array($kind,['sowing','irrigation','fertilizer','inspection','harvest','expense','other'],true)||
      !is_string($note)||trim($note)===''||strlen($note)>700||!is_int($cost)||$cost<0||$cost>1000000000)self::fail(422,'invalid_activity');
   $plot=$store->owned('farm-fields',$field,$owner);
   if(($plot['fields']['status']??'')==='archived')self::fail(409,'field_archived');
   $key=(string)($_SERVER['HTTP_IDEMPOTENCY_KEY']??'');
   if(!preg_match('/^[A-Za-z0-9_-]{16,64}$/D',$key))self::fail(422,'idempotency_key_required');
   $result=$store->create($domain,$owner,['field_guid'=>$field,'date'=>$date,'kind'=>$kind,'note'=>trim($note),'cost_paise'=>$cost],$key);
   \kg_json($result['created']?201:200,['item'=>$result['item']]);
  }catch(\RuntimeException $e){self::fail(match($e->getMessage()){'RECORD_NOT_FOUND'=>404,'IDEMPOTENCY_CONFLICT'=>409,'JSON_CAPACITY_REACHED'=>507,default=>503},'activity_or_record_unavailable');}
 }
}
