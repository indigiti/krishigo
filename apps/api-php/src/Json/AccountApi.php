<?php
declare(strict_types=1);
namespace KrishiGo\Json;
use RuntimeException;

/** Private roster updates under a stable lock; usernames are immutable legacy owner keys. */
final class AccountApi {
 private static function fail(string $code,int $status=503):never {\kg_json($status,['error'=>$code]);}
 private static function atomic(string $file,array $data):void {
  $tmp=tempnam(dirname($file),'.kg-account-');
  if($tmp===false)throw new RuntimeException('account_store_unavailable');
  try {
   $raw=json_encode($data,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
   if(!chmod($tmp,0600)||file_put_contents($tmp,$raw)!==strlen($raw))throw new RuntimeException('account_store_unavailable');
   $fp=fopen($tmp,'r+b');if(!$fp)throw new RuntimeException('account_store_unavailable');
   try{if(!fflush($fp)||(function_exists('fsync')&&!fsync($fp)))throw new RuntimeException('account_store_unavailable');}finally{fclose($fp);}
   if(!rename($tmp,$file))throw new RuntimeException('account_store_unavailable');
  }finally{if(is_file($tmp))unlink($tmp);}
 }
 private static function lock(string $file,callable $fn):mixed {
  if(is_link($file))throw new RuntimeException('account_store_unavailable');
  $fp=fopen($file,'c+');if(!$fp)throw new RuntimeException('account_store_unavailable');
  try{chmod($file,0600);if(!flock($fp,LOCK_EX))throw new RuntimeException('account_store_unavailable');return $fn();}
  finally{flock($fp,LOCK_UN);fclose($fp);}
 }
 private static function roster(callable $fn,bool $write=false):mixed {
  $path=\kg_env('KRISHIGO_STAGE_ACCOUNTS_FILE');
  if($path===''||is_link($path))self::fail('account_roster_required');
  $real=realpath($path);if($real===false)self::fail('account_roster_required');
  return self::lock($real.'.lock',function()use($real,$fn,$write){
   if(\kg_stage_accounts()===null)throw new RuntimeException('account_roster_required');
   $doc=json_decode((string)file_get_contents($real),true,16,JSON_THROW_ON_ERROR);
   $result=$fn($doc);
   if($write){if(strlen(json_encode($doc,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE))>262144)throw new RuntimeException('account_capacity_reached');self::atomic($real,$doc);}
   return $result;
  });
 }
 public static function rate(string $kind,string $subject,int $max,int $seconds):void {
  try {
   $dir=realpath(\kg_env('KRISHIGO_JSON_STORE_DIR'));$web=realpath((string)($_SERVER['DOCUMENT_ROOT']??''));
   if($dir===false||$web===false||!is_dir($dir)||$dir===$web||str_starts_with($dir,$web.DIRECTORY_SEPARATOR))throw new RuntimeException();
   $file=$dir.'/account-rate.json';
   $allowed=self::lock($dir.'/account-rate.lock',function()use($file,$kind,$subject,$max,$seconds){
    if(is_link($file))throw new RuntimeException();
    $data=is_file($file)?json_decode((string)file_get_contents($file),true,8,JSON_THROW_ON_ERROR):[];
    if(!is_array($data)||count($data)>10000)throw new RuntimeException();
    $now=time();foreach($data as $k=>$v){if(!is_array($v)||!is_int($v['until']??null)||!is_int($v['count']??null))throw new RuntimeException();if($v['until']<=$now)unset($data[$k]);}
    $keys=[hash('sha256',$kind.':ip:'.($_SERVER['REMOTE_ADDR']??'')),hash('sha256',$kind.':subject:'.$subject)];
    foreach($keys as $key)if(($data[$key]['count']??0)>=$max)return false;
    foreach($keys as $key){$data[$key]??=['until'=>$now+$seconds,'count'=>0];$data[$key]['count']++;}
    if(count($data)>10000)throw new RuntimeException();
    self::atomic($file,$data);return true;
   });
   if(!$allowed)self::fail('rate_limited',429);
  }catch(\Throwable $e){self::fail('rate_limiter_unavailable');}
 }
 private static function text(array $body,string $key,int $max):string {
  $v=$body[$key]??null;if(!is_string($v)||trim($v)===''||strlen($v)>$max)self::fail('invalid_'.$key,422);return trim($v);
 }
 private static function password(array $body,string $key):string {
  $v=$body[$key]??null;
  // bcrypt compatibility: never allow silently truncated credentials.
  if(!is_string($v)||strlen($v)<12||strlen($v)>72||str_contains($v,"\0"))self::fail('invalid_password',422);
  return $v;
 }
 private static function publicRow(array $row):array {
  return ['username'=>$row['username'],'guid'=>$row['guid']??null,'display_name'=>$row['display_name']??$row['username'],
    'district'=>$row['district']??'','language'=>$row['language']??'en','role'=>$row['role'],'active'=>$row['active'],
    'verified_identity'=>false];
 }
 private static function find(array $doc,string $name):int {
  foreach($doc['accounts'] as $i=>$row)if(hash_equals($row['username'],$name))return $i;
  self::fail('account_not_found',404);
 }
 public static function dispatch(string $method,string $path):never {
  if(\kg_env('KRISHIGO_API_MODE')!=='staging'||\kg_env('KRISHIGO_JSON_WORKFLOWS')!=='enabled'||!\kg_stage_auth_enabled())self::fail('protected_runtime_required');
  if(!\kg_secure_transport())self::fail('https_required',403);
  try {
   if($path==='/api/v1/auth/register'){
    if($method!=='POST')self::fail('method_not_allowed',405);
    if(\kg_env('KRISHIGO_JSON_REGISTRATION')!=='enabled')self::fail('registration_disabled',403);
    \kg_check_csrf();$body=\kg_json_input();$name=self::text($body,'username',79);
    if(!preg_match('/^[a-z][a-z0-9_.-]{2,79}$/D',$name))self::fail('invalid_username',422);
    self::rate('register',$name,5,3600);
    $password=self::password($body,'password');$display=self::text($body,'display_name',100);
    $role=$body['role']??null;if(!in_array($role,['farmer','buyer'],true))self::fail('invalid_role',422);
    require_once __DIR__.'/RecordGuid.php';
    self::roster(function(array &$doc)use($name,$password,$display,$role){
     foreach($doc['accounts'] as $row)if($row['username']===$name)self::fail('username_unavailable',409);
     if(count($doc['accounts'])>=500)self::fail('account_capacity_reached',507);
     $doc['accounts'][]=['username'=>$name,'guid'=>RecordGuid::create(),'password_hash'=>password_hash($password,PASSWORD_DEFAULT),
       'role'=>$role,'active'=>false,'display_name'=>$display,'district'=>'','language'=>'en','created_at'=>gmdate('c')];
    },true);
    \kg_json(201,['status'=>'pending_admin_approval','verified_identity'=>false]);
   }
   $user=\kg_require_roles(['farmer','buyer','fpo','editor','admin']);
   $name=$user['name'];
   if($path==='/api/v1/account/dashboard'){
    if($method!=='GET')self::fail('method_not_allowed',405);
    require_once __DIR__.'/Store.php';
    require_once dirname(__DIR__).'/Modules/Registry.php';
    $dir=\kg_env('KRISHIGO_JSON_STORE_DIR');$store=new Store($dir);
    $registry=new \KrishiGo\Modules\Registry(dirname(__DIR__,2).'/fixtures/module-registry.json',$dir);
    $snapshot=$registry->snapshot();if(!$snapshot['configured'])self::fail('module_store_required');
    $enabled=array_column($snapshot['modules'],'enabled','id');
    $rows=[];foreach(['marketplace'=>2,'buyers'=>3,'community'=>4,'editorial'=>5,'services'=>13,'plant'=>21,'farm-fields'=>21] as $domain=>$module){
      if(!($enabled[$module]??false))continue;
      $page=$store->ownerPage($domain,$name,1,5);
      $rows[]=['domain'=>$domain,'count'=>$page['total'],'recent'=>array_map(fn($r)=>['guid'=>$r['guid']??null,'status'=>$r['status'],'created_at'=>$r['created_at']],$page['items'])];
    }
    \kg_json(200,['collections'=>$rows,'verified_identity'=>false]);
   }
   if($path==='/api/v1/admin/accounts'){
    if($user['role']!=='admin')self::fail('permission_denied',403);
    if($method==='GET')\kg_json(200,['accounts'=>self::roster(fn($doc)=>array_map(self::publicRow(...),$doc['accounts']))]);
    if($method!=='POST')self::fail('method_not_allowed',405);
    \kg_check_csrf();$body=\kg_json_input();$target=self::text($body,'username',79);
    if(!is_bool($body['active']??null)||$target===$name)self::fail('invalid_account_action',422);
    self::roster(function(array &$doc)use($target,$body){
     $i=self::find($doc,$target);
     if(in_array($doc['accounts'][$i]['role'],['admin','editor'],true))self::fail('privileged_account_managed_by_host',403);
     $doc['accounts'][$i]['active']=$body['active'];
    },true);
    \kg_json(200,['ok'=>true]);
   }
   if($path==='/api/v1/account/profile'){
    if($method==='GET')\kg_json(200,['profile'=>self::roster(fn($doc)=>self::publicRow($doc['accounts'][self::find($doc,$name)]))]);
    if($method!=='PATCH')self::fail('method_not_allowed',405);
    \kg_check_csrf();$body=\kg_json_input();
    $display=self::text($body,'display_name',100);$district=$body['district']??'';$lang=$body['language']??'en';
    if(!is_string($district)||strlen($district)>100||!in_array($lang,['en','mr','hi'],true))self::fail('invalid_profile',422);
    $profile=self::roster(function(array &$doc)use($name,$display,$district,$lang){
     $i=self::find($doc,$name);$doc['accounts'][$i]['display_name']=$display;$doc['accounts'][$i]['district']=trim($district);$doc['accounts'][$i]['language']=$lang;
     return self::publicRow($doc['accounts'][$i]);
    },true);
    \kg_json(200,['profile'=>$profile]);
   }
   if($path==='/api/v1/account/password'){
    if($method!=='POST')self::fail('method_not_allowed',405);
    \kg_check_csrf();self::rate('password',$name,5,900);$body=\kg_json_input();
    $new=self::password($body,'new_password');$old=$body['current_password']??null;
    if(!is_string($old)||strlen($old)>200)self::fail('invalid_credentials',422);
    self::roster(function(array &$doc)use($name,$old,$new){
     $i=self::find($doc,$name);if(!password_verify($old,$doc['accounts'][$i]['password_hash']))self::fail('invalid_credentials',401);
     $doc['accounts'][$i]['password_hash']=password_hash($new,PASSWORD_DEFAULT);
    },true);
    \kg_begin_session();$_SESSION=[];session_regenerate_id(true);
    \kg_json(200,['ok'=>true,'sign_in_required'=>true]);
   }
   self::fail('not_found',404);
  }catch(\Throwable $e){self::fail('account_service_unavailable');}
 }
}
