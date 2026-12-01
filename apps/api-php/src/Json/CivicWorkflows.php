<?php
declare(strict_types=1);
namespace KrishiGo\Json;
require_once __DIR__.'/RecordGuid.php';
require_once __DIR__.'/AccountApi.php';
require_once dirname(__DIR__).'/Modules/Registry.php';

/** One locked atomic document per workflow; no promotion of existing demo records. */
final class CivicWorkflows {
 private static function fail(int $code,string $error):never{\kg_json($code,['error'=>$error]);}
 private static function text(array $b,string $k,int $max):string{
  $v=$b[$k]??null;if(!is_string($v)||trim($v)===''||strlen($v)>$max)self::fail(422,'invalid_'.$k);return trim($v);
 }
 private static function guid(array $b,string $k):string{
  $v=$b[$k]??null;if(!RecordGuid::valid($v))self::fail(422,'invalid_'.$k);return $v;
 }
 private static function save(string $file,array $doc):void{
  $raw=json_encode($doc,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
  if(strlen($raw)>1800000)self::fail(507,'capacity_reached');
  $tmp=tempnam(dirname($file),'.kg-civic-');if($tmp===false)throw new \RuntimeException();
  try{
   if(!chmod($tmp,0600)||file_put_contents($tmp,$raw)!==strlen($raw))throw new \RuntimeException();
   $fp=fopen($tmp,'r+b');if(!$fp)throw new \RuntimeException();
   try{if(!fflush($fp)||(function_exists('fsync')&&!fsync($fp)))throw new \RuntimeException();}finally{fclose($fp);}
   if(!rename($tmp,$file))throw new \RuntimeException();
  }finally{if(is_file($tmp))unlink($tmp);}
 }
 private static function load(string $file,string $kind):array{
  if(is_link($file)||!is_file($file))throw new \RuntimeException();
  $raw=file_get_contents($file,false,null,0,1800001);
  if(!is_string($raw)||strlen($raw)>1800000)throw new \RuntimeException();
  $doc=json_decode($raw,true,24,JSON_THROW_ON_ERROR);
  if(!is_array($doc)||($doc['schema']??null)!==1||($doc['kind']??null)!==$kind||!is_array($doc['items']??null)||!is_array($doc['requests']??null)||count($doc['items'])>500||count($doc['requests'])>2000)throw new \RuntimeException();
  foreach($doc['items'] as $id=>$r){
   if(!RecordGuid::valid($id)||!is_array($r)||($r['guid']??null)!==$id||!is_string($r['owner']??null)||!is_string($r['status']??null)||!is_int($r['revision']??null)||!is_string($r['title']??null)||!is_string($r['description']??null)||!is_string($r['district']??null)||!is_string($r['created_at']??null))throw new \RuntimeException();
   if($kind==='recognition'&&!is_string($r['nominee']??null))throw new \RuntimeException();
  }
  foreach($doc['requests'] as $key=>$r){
   if(!is_array($r)||!is_string($r['fingerprint']??null)||!is_array($r['response']??null))throw new \RuntimeException();
  }
  return $doc;
 }
 private static function visible(array $r,string $actor,bool $staff=false):array{
  $out=$r;$out['is_owner']=hash_equals($r['owner'],$actor);unset($out['owner']);
  if(isset($r['nominee'])){$out['is_nominee']=hash_equals($r['nominee'],$actor);unset($out['nominee']);}
  if(isset($r['members'])){
   $out['my_membership']=$r['members'][$actor]['status']??null;
   $out['member_count']=count(array_filter($r['members'],fn($x)=>$x['status']==='member'));
   if(!$out['is_owner'])unset($out['members']);
  }
  if(!$staff&&!$out['is_owner']&&!($out['is_nominee']??false))unset($out['review_note']);
  return $out;
 }
 public static function dispatch(string $method,string $path):never{
  if(\kg_env('KRISHIGO_API_MODE')!=='staging'||\kg_env('KRISHIGO_JSON_WORKFLOWS')!=='enabled'||!\kg_connected_release())self::fail(404,'not_found');
  if(!preg_match('~^/api/v1/(fpo|recognition)(?:/('.RecordGuid::UUID.')/action)?$~D',$path,$m))self::fail(404,'not_found');
  $kind=$m[1];$id=$m[2]??null;$module=$kind==='fpo'?14:25;
  $browse=$method==='GET'&&$id===null&&($_GET['scope']??'published')==='published';
  $u=$browse?\kg_identity():\kg_require_roles(['farmer','buyer','fpo','editor','admin']);$guest=$u===null;$actor=$u['name']??'';$staff=in_array($u['role']??'',['admin','editor'],true);
  if(!in_array($method,['GET','POST'],true))self::fail(405,'method_not_allowed');
  try{
   $dir=realpath(\kg_env('KRISHIGO_JSON_STORE_DIR'));$web=realpath((string)($_SERVER['DOCUMENT_ROOT']??''));
   if($dir===false||$web===false||!is_dir($dir)||$dir===$web||str_starts_with($dir,$web.DIRECTORY_SEPARATOR)||str_starts_with($web,$dir.DIRECTORY_SEPARATOR))throw new \RuntimeException();
   $reg=new \KrishiGo\Modules\Registry(dirname(__DIR__,2).'/fixtures/module-registry.json',$dir);
   $snap=$reg->snapshot();if(!$snap['configured'])self::fail(503,'module_store_required');
   $enabled=array_column($snap['modules'],'enabled','id');if(!($enabled[$module]??false))self::fail(404,'module_disabled');
   $body=[];$key='';$fingerprint='';
   if($method==='POST'){
    \kg_check_csrf();AccountApi::rate('civic',$actor,60,900);$body=\kg_json_input(4096);
    $rawKey=(string)($_SERVER['HTTP_IDEMPOTENCY_KEY']??'');
    if(!preg_match('/^[A-Za-z0-9_-]{16,64}$/D',$rawKey))self::fail(422,'idempotency_key_required');
    $key=hash('sha256',$actor.':'.$path.':'.$rawKey);$fingerprint=hash('sha256',json_encode($body,JSON_THROW_ON_ERROR));
   }
   $file=$dir.'/'.$kind.'-ledger.json';$lock=$dir.'/'.$kind.'-ledger.lock';$marker=$dir.'/'.$kind.'-ledger.initialized';
   if(is_link($file)||is_link($lock)||is_link($marker))throw new \RuntimeException();
   $fp=fopen($lock,'c+');if(!$fp)throw new \RuntimeException();
   try{
    chmod($lock,0600);if(!flock($fp,LOCK_EX))throw new \RuntimeException();
    if(is_file($file))$doc=self::load($file,$kind);
    else{
     if(file_exists($marker))throw new \RuntimeException();
     $doc=['schema'=>1,'kind'=>$kind,'items'=>[],'requests'=>[]];self::save($file,$doc);
     if(file_put_contents($marker,"1\n",LOCK_EX)===false)throw new \RuntimeException();chmod($marker,0600);
    }
    if($method==='GET'){
     if($id!==null)self::fail(404,'not_found');
     $scope=$_GET['scope']??'published';$page=$_GET['page']??'1';$q=$_GET['q']??'';
     if(!in_array($scope,['published','mine','review'],true)||!is_string($page)||!preg_match('/^[1-9][0-9]?$/D',$page)||!is_string($q)||strlen($q)>100)self::fail(422,'invalid_query');
     if($scope==='review'&&!$staff)self::fail(403,'permission_denied');
     $rows=[];
     foreach(array_reverse($doc['items']) as $r){
      if($guest&&($r['public_browse']??false)!==true)continue;
      $mine=$r['owner']===$actor||($r['nominee']??null)===$actor||isset($r['members'][$actor]);
      if(($scope==='published'&&$r['status']!=='published')||($scope==='mine'&&!$mine)||($scope==='review'&&$r['status']!=='pending_review'))continue;
      if($q!==''&&stripos($r['title'].' '.$r['district'],$q)===false)continue;
      $row=self::visible($r,$actor,$staff);$rows[]=$guest?array_intersect_key($row,array_flip(['guid','status','title','district','description','revision','created_at','is_owner','member_count'])):$row;
     }
     \kg_json(200,['items'=>array_slice($rows,((int)$page-1)*25,25),'total'=>count($rows),'page'=>(int)$page,'limit'=>25,'verified_identity'=>false]);
    }
    // Replays return the original response, never perform the mutation twice.
    if(isset($doc['requests'][$key])){
     $old=$doc['requests'][$key];if(!hash_equals($old['fingerprint'],$fingerprint))self::fail(409,'idempotency_conflict');
     \kg_json(200,$old['response']);
    }
    if(count($doc['requests'])>=2000)self::fail(507,'request_capacity_reached');
    $created=$id===null;
    if($created){
     if(count($doc['items'])>=500)self::fail(507,'capacity_reached');
     if($kind==='fpo'&&$u['role']!=='fpo')self::fail(403,'fpo_role_required');
     if($kind==='recognition'&&$staff)self::fail(403,'permission_denied');
     $id=RecordGuid::create();
     $r=['guid'=>$id,'owner'=>$actor,'status'=>'pending_review','title'=>self::text($body,'title',120),'district'=>self::text($body,'district',80),'description'=>self::text($body,'description',700),'revision'=>1,'created_at'=>gmdate('c')];
     if($kind==='fpo'){$r['public_browse']=($body['public_consent']??null)===true;$r['members']=[$actor=>['status'=>'member','updated_at'=>gmdate('c')]];}
     else{
      $nominee=self::text($body,'nominee',79);$a=\kg_stage_account($nominee);
      if(!$a||!$a['active']||!in_array($a['role'],['farmer','fpo'],true))self::fail(422,'nominee_unavailable');
      $r['nominee']=$nominee;$r['status']='awaiting_consent';
     }
    }else{
     $r=$doc['items'][$id]??null;if(!$r)self::fail(404,'record_not_found');
     $action=$body['action']??null;$revision=$body['revision']??null;
     if(!is_int($revision)||$revision!==$r['revision'])self::fail(409,'revision_conflict');
     $owner=$r['owner']===$actor;$nominee=($r['nominee']??null)===$actor;
     if($action==='approve'||$action==='reject'){
      if(!$staff||$owner||$nominee||$r['status']!=='pending_review')self::fail(403,'review_not_allowed');
      $r['review_note']=self::text($body,'reason',300);$r['status']=$action==='approve'?'published':'rejected';
     }elseif($kind==='recognition'&&in_array($action,['consent','decline'],true)){
      if(!$nominee||$r['status']!=='awaiting_consent')self::fail(403,'consent_not_allowed');
      $r['status']=$action==='consent'?'pending_review':'declined';$r['public_browse']=$action==='consent'&&($body['public_consent']??null)===true;
     }elseif($action==='withdraw'){
      if((!$owner&&!$nominee)||!in_array($r['status'],['awaiting_consent','pending_review','published'],true))self::fail(403,'withdraw_not_allowed');
      $r['status']='withdrawn';
     }elseif($kind==='fpo'&&$action==='join'){
      if($r['status']!=='published'||$owner||!in_array($u['role'],['farmer','fpo'],true)||in_array($r['members'][$actor]['status']??null,['pending','member'],true))self::fail(403,'join_not_allowed');
      if(count($r['members'])>=250&&!isset($r['members'][$actor]))self::fail(507,'member_capacity_reached');
      $r['members'][$actor]=['status'=>'pending','updated_at'=>gmdate('c')];
     }elseif($kind==='fpo'&&in_array($action,['accept_member','reject_member','remove_member'],true)){
      if(!$owner||$r['status']!=='published')self::fail(403,'membership_not_allowed');
      $member=self::text($body,'member',100);$status=$r['members'][$member]['status']??null;
      if($member===$actor||($action==='remove_member'?$status!=='member':$status!=='pending'))self::fail(409,'member_state_conflict');
      if($action==='accept_member'){
       $a=\kg_stage_account($member);if(!$a||!$a['active']||!in_array($a['role'],['farmer','fpo'],true))self::fail(409,'member_unavailable');
      }
      $r['members'][$member]=['status'=>$action==='accept_member'?'member':($action==='reject_member'?'rejected':'removed'),'updated_at'=>gmdate('c')];
     }elseif($kind==='fpo'&&$action==='leave'){
      if($owner||!in_array($r['members'][$actor]['status']??null,['pending','member'],true))self::fail(403,'leave_not_allowed');
      $r['members'][$actor]=['status'=>'left','updated_at'=>gmdate('c')];
     }else self::fail(422,'invalid_action');
     $r['revision']++;$r['updated_at']=gmdate('c');
    }
    $doc['items'][$id]=$r;
    $response=['item'=>self::visible($r,$actor,$staff),'verified_identity'=>false];
    $doc['requests'][$key]=['fingerprint'=>$fingerprint,'response'=>$response];
    self::save($file,$doc);\kg_json($created?201:200,$response);
   }finally{flock($fp,LOCK_UN);fclose($fp);}
  }catch(\Throwable $e){self::fail(503,'civic_store_unavailable');}
 }
}
