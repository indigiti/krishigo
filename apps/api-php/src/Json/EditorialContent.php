<?php
declare(strict_types=1);
namespace KrishiGo\Json;
require_once __DIR__.'/Store.php';
require_once __DIR__.'/AccountApi.php';
require_once dirname(__DIR__).'/Modules/Registry.php';
/** Source-attributed editor-authored content isolated from fixtures. */
final class EditorialContent {
 private const MODULES=['news'=>5,'knowledge'=>7,'schemes'=>8,'learning'=>16,'finance'=>23];
 private static function fail(int $code,string $error):never{\kg_json($code,['error'=>$error]);}
 private static function text(array $b,string $k,int $max):string{
  $v=$b[$k]??null;if(!is_string($v)||trim($v)===''||strlen($v)>$max)self::fail(422,'invalid_'.$k);return trim($v);
 }
 private static function publicRow(array $r):array{
  $r['status']=match($r['status']){'reviewed-demo'=>'published','rejected-demo'=>'rejected',default=>'pending_review'};
  unset($r['owner'],$r['review'],$r['id']);return $r;
 }
 public static function dispatch(string $method,string $path):never{
  if(\kg_env('KRISHIGO_API_MODE')!=='staging'||\kg_env('KRISHIGO_JSON_WORKFLOWS')!=='enabled'||\kg_env('KRISHIGO_JSON_EDITORIAL')!=='enabled')self::fail(503,'editorial_not_enabled');
  if(!preg_match('~^/api/v1/content-library/(news|knowledge|schemes|learning|finance)(?:/('.RecordGuid::UUID.')/review)?$~D',$path,$m))self::fail(404,'not_found');
  $type=$m[1];$domain='source-'.$type;
  // Only reviewed, explicitly public editorial records. No anonymous draft/review/finance access.
  $public=$method==='GET'&&!isset($m[2])&&($_GET['scope']??'published')==='published'&&$type!=='finance'&&\kg_env('KRISHIGO_PUBLIC_LIBRARY')==='enabled';
  $u=$public?null:\kg_require_roles(['farmer','buyer','fpo','editor','admin']);$staff=$u!==null&&in_array($u['role'],['editor','admin'],true);
  try{
   $dir=\kg_env('KRISHIGO_JSON_STORE_DIR');$registry=new \KrishiGo\Modules\Registry(dirname(__DIR__,2).'/fixtures/module-registry.json',$dir);
   $snapshot=$registry->snapshot();if(!$snapshot['configured'])self::fail(503,'module_store_required');
   $enabled=array_column($snapshot['modules'],'enabled','id');if(!($enabled[self::MODULES[$type]]??false))self::fail(404,'module_disabled');
   $store=new Store($dir);
   if($method==='GET'&&!isset($m[2])){
    $scope=$_GET['scope']??'published';$page=$_GET['page']??'1';
    if(!in_array($scope,['published','mine','review'],true)||!is_string($page)||!preg_match('/^[1-9][0-9]?$/D',$page))self::fail(422,'invalid_query');
    if($scope!=='published'&&!$staff)self::fail(403,'permission_denied');
    $data=match($scope){'published'=>$store->reviewedPage($domain,(int)$page,30),'mine'=>$store->ownerPage($domain,$u['name'],(int)$page,30),default=>$store->records($domain,null,true)};
    $data['items']=array_map(self::publicRow(...),$data['items']);
    if($public)$data['items']=array_map(static fn($r)=>['guid'=>$r['guid'],'status'=>'published','created_at'=>$r['created_at'],'fields'=>array_intersect_key($r['fields'],array_flip(['title','summary','source_url','source_date']))],$data['items']);$data['source_verification']='human_editor_review_only';$data['external_delivery']=false;
    \kg_json(200,$data);
   }
   if($method!=='POST')self::fail(405,'method_not_allowed');
   if(!$staff)self::fail(403,'permission_denied');
   \kg_check_csrf();AccountApi::rate('editorial',$u['name'],60,900);$body=\kg_json_input(4096);
   if(isset($m[2])){
    $decision=$body['decision']??null;if(!in_array($decision,['approve','reject'],true))self::fail(422,'invalid_decision');
    $reason=self::text($body,'reason',300);if(strlen($reason)<10)self::fail(422,'review_reason_required');
    $r=$store->review($domain,$m[2],$decision,$u['name'],$reason);\kg_json(200,['item'=>self::publicRow($r)]);
   }
   $title=self::text($body,'title',150);$summary=self::text($body,'summary',700);$source=self::text($body,'source_url',500);
   $parts=parse_url($source);if(!filter_var($source,FILTER_VALIDATE_URL)||!is_array($parts)||($parts['scheme']??'')!=='https'||empty($parts['host'])||isset($parts['user'])||isset($parts['pass']))self::fail(422,'invalid_source_url');
   $extra=[];
   if($type==='finance'){
    $extra=['provider'=>self::text($body,'provider',100),'category'=>self::text($body,'category',30),'authorization_reference'=>self::text($body,'authorization_reference',150)];
    if(!in_array($extra['category'],['credit','insurance','public_support','financial_education'],true))self::fail(422,'invalid_category');
   }
   $date=self::text($body,'source_date',10);$d=\DateTimeImmutable::createFromFormat('!Y-m-d',$date);
   if(!$d||$d->format('Y-m-d')!==$date||$date>(new \DateTimeImmutable('today',new \DateTimeZone('Asia/Kolkata')))->format('Y-m-d'))self::fail(422,'invalid_source_date');
   $key=(string)($_SERVER['HTTP_IDEMPOTENCY_KEY']??'');if(!preg_match('/^[A-Za-z0-9_-]{16,64}$/D',$key))self::fail(422,'idempotency_key_required');
   $r=$store->create($domain,$u['name'],['title'=>$title,'summary'=>$summary,'source_url'=>$source,'source_date'=>$date]+$extra,$key);
   \kg_json($r['created']?201:200,['item'=>self::publicRow($r['item'])]);
  }catch(\RuntimeException $e){self::fail(match($e->getMessage()){'RECORD_NOT_FOUND'=>404,'SELF_REVIEW_FORBIDDEN'=>403,'ALREADY_REVIEWED','IDEMPOTENCY_CONFLICT'=>409,'JSON_CAPACITY_REACHED'=>507,default=>503},strtolower($e->getMessage()));}
 }
}
