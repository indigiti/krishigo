<?php
declare(strict_types=1);
namespace KrishiGo\Json;
require_once __DIR__.'/Store.php';
require_once __DIR__.'/AccountApi.php';
require_once dirname(__DIR__).'/Modules/Registry.php';
/** New public-intent collection. Never publishes legacy community test records. */
final class Community {
 private const DOMAIN='source-community';
 private static function fail(int $code,string $error):never{\kg_json($code,['error'=>$error]);}
 private static function text(array $b,string $key,int $max):string{
  $v=$b[$key]??null;if(!is_string($v)||trim($v)===''||strlen($v)>$max)self::fail(422,'invalid_fields');return trim($v);
 }
 private static function row(array $r):array{
  return ['guid'=>$r['guid'],'status'=>match($r['status']){'reviewed-demo'=>'published','rejected-demo'=>'rejected',default=>'pending_review'},'created_at'=>$r['created_at'],'fields'=>array_intersect_key($r['fields'],array_flip(['topic','body','category']))];
 }
 public static function dispatch(string $method,string $path):never{
  if(!\kg_connected_release()||\kg_env('KRISHIGO_API_MODE')!=='staging'||\kg_env('KRISHIGO_JSON_WORKFLOWS')!=='enabled')self::fail(503,'community_unavailable');
  if(!preg_match('~^/api/v1/community-discussions(?:/('.RecordGuid::UUID.')/review)?$~D',$path,$m))self::fail(404,'not_found');
  $scope=$_GET['scope']??'published';
  $public=$method==='GET'&&!isset($m[1])&&$scope==='published';
  $user=$public?null:\kg_require_roles(['farmer','buyer','fpo','editor','admin']);
  $staff=$user!==null&&in_array($user['role'],['editor','admin'],true);
  try{
   $dir=\kg_env('KRISHIGO_JSON_STORE_DIR');$reg=new \KrishiGo\Modules\Registry(dirname(__DIR__,2).'/fixtures/module-registry.json',$dir);
   $snap=$reg->snapshot();if(!$snap['configured'])self::fail(503,'module_store_required');
   if(!(array_column($snap['modules'],'enabled','id')[4]??false))self::fail(404,'module_disabled');
   $store=new Store($dir);
   if($method==='GET'&&!isset($m[1])){
    $page=$_GET['page']??'1';if(!in_array($scope,['published','mine','review'],true)||!is_string($page)||!preg_match('/^[1-9][0-9]?$/D',$page))self::fail(422,'invalid_query');
    if($scope==='review'&&!$staff)self::fail(403,'permission_denied');
    $data=match($scope){'published'=>$store->reviewedPage(self::DOMAIN,(int)$page,30),'mine'=>$store->ownerPage(self::DOMAIN,$user['name'],(int)$page,30),default=>$store->records(self::DOMAIN,null,true)};
    $data['items']=array_map(self::row(...),$data['items']);\kg_json(200,$data);
   }
   if($method!=='POST')self::fail(405,'method_not_allowed');
   \kg_check_csrf();AccountApi::rate('community-discussions',$user['name'],30,900);$body=\kg_json_input(4096);
   if(isset($m[1])){
    if(!$staff)self::fail(403,'permission_denied');$decision=$body['decision']??null;
    if(!in_array($decision,['approve','reject'],true))self::fail(422,'invalid_decision');
    $reason=self::text($body,'reason',300);if(strlen($reason)<10)self::fail(422,'review_reason_required');
    \kg_json(200,['item'=>self::row($store->review(self::DOMAIN,$m[1],$decision,$user['name'],$reason))]);
   }
   if(($body['public_consent']??null)!==true)self::fail(422,'public_consent_required');
   $category=$body['category']??null;
   if(!in_array($category,['Crops','Markets','Equipment','Schemes','Other'],true))self::fail(422,'invalid_category');
   $key=(string)($_SERVER['HTTP_IDEMPOTENCY_KEY']??'');if(!preg_match('/^[A-Za-z0-9_-]{16,64}$/D',$key))self::fail(422,'idempotency_key_required');
   $r=$store->create(self::DOMAIN,$user['name'],['topic'=>self::text($body,'topic',100),'body'=>self::text($body,'body',600),'category'=>$category],$key);
   \kg_json($r['created']?201:200,['item'=>self::row($r['item'])]);
  }catch(\RuntimeException $e){self::fail(match($e->getMessage()){'RECORD_NOT_FOUND'=>404,'SELF_REVIEW_FORBIDDEN'=>403,'ALREADY_REVIEWED','IDEMPOTENCY_CONFLICT'=>409,'JSON_CAPACITY_REACHED'=>507,default=>503},strtolower($e->getMessage()));}
 }
}
