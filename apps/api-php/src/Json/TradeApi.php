<?php
declare(strict_types=1);
namespace KrishiGo\Json;
require_once __DIR__.'/RecordGuid.php';
require_once __DIR__.'/AccountApi.php';
require_once dirname(__DIR__).'/Modules/Registry.php';
/** User-entered offers and nonbinding enquiries: never imports demo collections. */
final class TradeApi {
 private static function fail(int $code,string $error):never{\kg_json($code,['error'=>$error]);}
 private static function text(array $b,string $k,int $max):string{
  $v=$b[$k]??null;if(!is_string($v)||trim($v)===''||strlen($v)>$max)self::fail(422,'invalid_'.$k);return trim($v);
 }
 private static function number(array $b,string $k,int $min,int $max):int{
  $v=$b[$k]??null;if(!is_int($v)||$v<$min||$v>$max)self::fail(422,'invalid_'.$k);return $v;
 }
 private static function save(string $file,array $doc):void{
  $raw=json_encode($doc,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
  if(strlen($raw)>1800000)self::fail(507,'trade_capacity_reached');
  $tmp=tempnam(dirname($file),'.kg-trade-');if($tmp===false)throw new \RuntimeException();
  try{
   if(!chmod($tmp,0600)||file_put_contents($tmp,$raw)!==strlen($raw))throw new \RuntimeException();
   $fp=fopen($tmp,'r+b');if(!$fp)throw new \RuntimeException();
   try{if(!fflush($fp)||(function_exists('fsync')&&!fsync($fp)))throw new \RuntimeException();}finally{fclose($fp);}
   if(!rename($tmp,$file))throw new \RuntimeException();
  }finally{if(is_file($tmp))unlink($tmp);}
 }
 private static function load(string $file):array{
  if(is_link($file))throw new \RuntimeException();
  $raw=file_get_contents($file,false,null,0,1800001);
  if(!is_string($raw)||strlen($raw)>1800000)throw new \RuntimeException();
  $doc=json_decode($raw,true,24,JSON_THROW_ON_ERROR);
  if(!is_array($doc)||($doc['schema']??null)!==1||!is_array($doc['offers']??null)||!is_array($doc['enquiries']??null)||count($doc['offers'])>1000||count($doc['enquiries'])>2000)throw new \RuntimeException();
  foreach(['offers','enquiries'] as $kind)foreach($doc[$kind] as $id=>$row){
   if(!RecordGuid::valid($id)||!is_array($row)||($row['guid']??null)!==$id||!is_string($row['owner']??null)||!is_string($row['status']??null)||!is_string($row['request_hash']??null)||!is_string($row['fingerprint']??null)||!is_int($row['revision']??null))throw new \RuntimeException();
  }
  return $doc;
 }
 private static function visible(array $row):array{unset($row['owner'],$row['request_hash'],$row['fingerprint']);return $row;}
 private static function replay(array $rows,string $hash,string $fingerprint):?array{
  foreach($rows as $row)if(hash_equals($row['request_hash'],$hash)){
   if(!hash_equals($row['fingerprint'],$fingerprint))self::fail(409,'idempotency_conflict');
   return self::visible($row);
  }return null;
 }
 public static function dispatch(string $method,string $path):never{
  if(\kg_env('KRISHIGO_API_MODE')!=='staging'||\kg_env('KRISHIGO_JSON_WORKFLOWS')!=='enabled'||\kg_env('KRISHIGO_JSON_TRADE')!=='enabled')self::fail(503,'trade_not_enabled');
  $browse=\kg_connected_release()&&$method==='GET'&&$path==='/api/v1/trade/offers'&&($_GET['scope']??'market')==='market';
  $user=$browse?\kg_identity():\kg_require_roles(['farmer','buyer','fpo','editor','admin']);
  $guest=$user===null;$owner=$user['name']??'';$role=$user['role']??'';
  try{
   $dir=realpath(\kg_env('KRISHIGO_JSON_STORE_DIR'));$web=realpath((string)($_SERVER['DOCUMENT_ROOT']??''));
   if($dir===false||$web===false||!is_dir($dir)||$dir===$web||str_starts_with($dir,$web.DIRECTORY_SEPARATOR))throw new \RuntimeException();
   $registry=new \KrishiGo\Modules\Registry(dirname(__DIR__,2).'/fixtures/module-registry.json',$dir);
   $snap=$registry->snapshot();if(!$snap['configured'])self::fail(503,'module_store_required');
   $enabled=array_column($snap['modules'],'enabled','id');
   if(!($enabled[2]??false)||!($enabled[3]??false))self::fail(404,'module_disabled');
   if(!in_array($method,['GET','POST'],true))self::fail(405,'method_not_allowed');
   $body=[];$hash='';$fingerprint='';
   if($method==='POST'){
    \kg_check_csrf();AccountApi::rate('trade',$owner,60,900);$body=\kg_json_input();
    $key=(string)($_SERVER['HTTP_IDEMPOTENCY_KEY']??'');
    if(!preg_match('/^[A-Za-z0-9_-]{16,64}$/D',$key))self::fail(422,'idempotency_key_required');
    $hash=hash('sha256',$owner.':'.$path.':'.$key);$fingerprint=hash('sha256',json_encode($body,JSON_THROW_ON_ERROR));
   }
   $file=$dir.'/trade-ledger.json';$lock=$dir.'/trade-ledger.lock';$marker=$dir.'/trade-ledger.initialized';
   if(is_link($lock)||is_link($file)||is_link($marker))throw new \RuntimeException();
   $fp=fopen($lock,'c+');if(!$fp)throw new \RuntimeException();
   try{
    chmod($lock,0600);if(!flock($fp,LOCK_EX))throw new \RuntimeException();
    if(is_file($file))$doc=self::load($file);
    else{
     if(file_exists($marker))throw new \RuntimeException();
     $doc=['schema'=>1,'offers'=>[],'enquiries'=>[]];self::save($file,$doc);
     if(file_put_contents($marker,"1\n",LOCK_EX)===false)throw new \RuntimeException();chmod($marker,0600);
    }
    if($method==='GET'){
     $page=$_GET['page']??'1';if(!is_string($page)||!preg_match('/^[1-9][0-9]?$/D',$page))self::fail(422,'invalid_page');
     $rows=[];
     if($path==='/api/v1/trade/offers'){
      $scope=$_GET['scope']??'market';$q=$_GET['q']??'';
      if(!in_array($scope,['market','mine','review'],true)||!is_string($q)||strlen($q)>100)self::fail(422,'invalid_query');
      if($scope==='review'&&!in_array($role,['admin','editor'],true))self::fail(403,'permission_denied');
      foreach(array_reverse($doc['offers']) as $r){
       if($guest&&($r['public_browse']??false)!==true)continue;
       if(($scope==='market'&&$r['status']!=='published')||($scope==='mine'&&$r['owner']!==$owner)||($scope==='review'&&$r['status']!=='pending_review'))continue;
       if($q!==''&&stripos($r['crop'].' '.$r['district'].' '.$r['grade'],$q)===false)continue;
       $row=self::visible($r)+['is_owner'=>$r['owner']===$owner];
       $rows[]=$guest?array_intersect_key($row,array_flip(['guid','status','crop','district','grade','quantity_kg','price_paise_kg','revision','created_at','is_owner'])):$row;
      }
     }elseif($path==='/api/v1/trade/enquiries'){
      foreach(array_reverse($doc['enquiries']) as $r){
       $o=$doc['offers'][$r['offer_guid']]??null;if(!$o||($r['owner']!==$owner&&$o['owner']!==$owner))continue;
       $rows[]=self::visible($r)+['crop'=>$o['crop'],'direction'=>$r['owner']===$owner?'sent':'received'];
      }
     }else self::fail(404,'not_found');
     \kg_json(200,['items'=>array_slice($rows,((int)$page-1)*30,30),'total'=>count($rows),'page'=>(int)$page,'limit'=>30,'verified_sellers'=>false]);
    }
    if($path==='/api/v1/trade/offers'){
     if(!in_array($role,['farmer','fpo'],true))self::fail(403,'permission_denied');
     if($r=self::replay($doc['offers'],$hash,$fingerprint))\kg_json(200,['item'=>$r]);
     if(count($doc['offers'])>=1000)self::fail(507,'trade_capacity_reached');
     $id=RecordGuid::create();$row=['guid'=>$id,'owner'=>$owner,'status'=>'pending_review','public_browse'=>($body['public_consent']??null)===true,'crop'=>self::text($body,'crop',80),'district'=>self::text($body,'district',80),'grade'=>self::text($body,'grade',50),'quantity_kg'=>self::number($body,'quantity_kg',1,10000000),'price_paise_kg'=>self::number($body,'price_paise_kg',1,100000000),'revision'=>1,'created_at'=>gmdate('c'),'request_hash'=>$hash,'fingerprint'=>$fingerprint];
     $doc['offers'][$id]=$row;self::save($file,$doc);\kg_json(201,['item'=>self::visible($row)]);
    }
    if($path==='/api/v1/trade/enquiries'){
     if(!in_array($role,['buyer','fpo'],true))self::fail(403,'permission_denied');
     if($r=self::replay($doc['enquiries'],$hash,$fingerprint))\kg_json(200,['item'=>$r,'binding_order'=>false]);
     if(count($doc['enquiries'])>=2000)self::fail(507,'trade_capacity_reached');
     $oid=$body['offer_guid']??null;if(!RecordGuid::valid($oid))self::fail(422,'invalid_offer');
     $o=$doc['offers'][$oid]??null;if(!$o||$o['status']!=='published'||$o['owner']===$owner)self::fail(404,'offer_unavailable');
     $id=RecordGuid::create();$row=['guid'=>$id,'owner'=>$owner,'offer_guid'=>$oid,'quantity_kg'=>self::number($body,'quantity_kg',1,$o['quantity_kg']),'message'=>self::text($body,'message',500),'status'=>'open','revision'=>1,'created_at'=>gmdate('c'),'request_hash'=>$hash,'fingerprint'=>$fingerprint];
     $doc['enquiries'][$id]=$row;self::save($file,$doc);\kg_json(201,['item'=>self::visible($row),'binding_order'=>false]);
    }
    if(preg_match('~^/api/v1/trade/(offers|enquiries)/('.RecordGuid::UUID.')/decision$~D',$path,$m)){
     $kind=$m[1];$id=$m[2];$row=$doc[$kind][$id]??null;if(!$row)self::fail(404,'record_not_found');
     $decision=$body['decision']??null;$expected=$body['revision']??null;if(!is_int($expected))self::fail(422,'invalid_revision');
     if($kind==='offers'){
      if($decision==='withdraw'&&$row['owner']===$owner&&in_array($row['status'],['pending_review','published'],true))$next='withdrawn';
      elseif(in_array($role,['editor','admin'],true)&&$row['owner']!==$owner&&$row['status']==='pending_review'&&in_array($decision,['publish','reject'],true))$next=$decision==='publish'?'published':'rejected';
      else self::fail(403,'decision_not_allowed');
     }else{
      $o=$doc['offers'][$row['offer_guid']]??null;
      if(!$o||$row['status']!=='open')self::fail(409,'enquiry_closed');
      if($decision==='cancel'&&$row['owner']===$owner)$next='cancelled';
      elseif($o['owner']===$owner&&in_array($decision,['respond','decline'],true))$next=$decision==='respond'?'responded':'declined';
      else self::fail(403,'decision_not_allowed');
     }
     if($row['revision']!==$expected)self::fail(409,'revision_conflict');
     $row['status']=$next;$row['revision']++;$row['updated_at']=gmdate('c');
     if($kind==='enquiries'&&$next==='responded')$row['response']=self::text($body,'response',500);
     $doc[$kind][$id]=$row;self::save($file,$doc);\kg_json(200,['item'=>self::visible($row),'binding_order'=>false]);
    }
    self::fail(404,'not_found');
   }finally{flock($fp,LOCK_UN);fclose($fp);}
  }catch(\Throwable $e){self::fail(503,'trade_store_unavailable');}
 }
}
