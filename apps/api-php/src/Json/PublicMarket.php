<?php
declare(strict_types=1);
namespace KrishiGo\Json;
final class PublicMarket {
 private static function read(string $path):array {
  if(is_link($path)||!is_file($path)||filesize($path)>16777216)throw new \RuntimeException();
  $raw=file_get_contents($path,false,null,0,16777217);
  if(!is_string($raw)||strlen($raw)>16777216)throw new \RuntimeException();
  $doc=json_decode($raw,true,32,JSON_THROW_ON_ERROR);
  if(!is_array($doc)||($doc['schema']??null)!==1)throw new \RuntimeException();
  return $doc;
 }
 private static function send(int $code,array $body):never{
  http_response_code($code);header('Content-Type: application/json; charset=utf-8');header('Cache-Control: public, max-age=30');header('X-Content-Type-Options: nosniff');
  if($code!==200)header('Cache-Control: no-store');
  echo json_encode($body,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE);exit;
 }
 public static function dispatch(string $path,string $root,string $public):never{
  if(($_SERVER['REQUEST_METHOD']??'')!=='GET')self::send(405,['error'=>'method_not_allowed']);
  try{
   if(getenv('KRISHIGO_PUBLIC_MARKETS')!=='enabled')self::send(503,['error'=>'published_market_unavailable']);
   $configured=getenv('KRISHIGO_MARKET_DATA_DIR');
   $dir=is_string($configured)&&$configured!==''?realpath($configured):false;
   if($dir===false||!is_dir($dir)||$dir===$public||str_starts_with($dir,$public.DIRECTORY_SEPARATOR)||str_starts_with($public,$dir.DIRECTORY_SEPARATOR)||(fileperms($dir)&0077)!==0)throw new \RuntimeException();
   $base='/krishigo/api/v1/public-markets';
   if($path===$base.'/markets'){
    $file=$dir.'/national-directory.json';$markets=[];
    if(is_file($file)){
     $doc=self::read($file);if(!is_array($doc['markets']??null)||count($doc['markets'])>25000)throw new \RuntimeException();
     foreach($doc['markets'] as $r){
      if(!is_array($r)||!is_string($r['market_id']??null)||!preg_match('/^agmarknet-[a-z0-9-]{1,100}$/D',$r['market_id']))throw new \RuntimeException();
      $markets[]=array_intersect_key($r,array_flip(['market_id','name_en','state','district','records']));
     }
    }
    self::send(200,['ok'=>true,'data'=>['markets'=>$markets,'count'=>count($markets)]]);
   }
   $key='pune';
   if($path!==$base.'/latest'){
    if(!preg_match('~^'.preg_quote($base,'~').'/mandis/(agmarknet-[a-z0-9-]{1,100})/rates$~D',$path,$m))self::send(404,['error'=>'not_found']);
    $key=$m[1];
   }
   $file=$dir.'/'.$key.'.json';$records=[];$stamp=null;
   if(is_file($file)){
    $doc=self::read($file);
    if(($doc['partition']??null)!==$key||!is_array($doc['records']??null)||count($doc['records'])>25000)throw new \RuntimeException();
    foreach($doc['records'] as $r){
     if(!is_array($r)||($key!=='pune'&&($r['market_id']??null)!==$key))throw new \RuntimeException();
     // Explicit projection: never forward arbitrary JSON fields.
     $records[]=['market_id'=>$r['market_id'],'market_name'=>$r['market'],'name_en'=>$r['commodity'],'name_mr'=>$r['commodity_mr']??null,'variety'=>$r['variety']??null,'grade'=>$r['grade']??null,'unit'=>$r['unit'],'date'=>$r['report_date'],'min'=>$r['min'],'max'=>$r['max'],'average'=>$r['price'],'price_type'=>$r['price_type'],'source'=>$r['source']??null];
    }
    $stamp=$doc['imported_at']??null;
   }
   // The cron worker is the only network collector. Queue only a fixed source marker.
   $signalKey=$key==='pune'?'pune':'national';$statusFile=$dir.'/'.$signalKey.'.status.json';
   $last=null;if(is_file($statusFile)&&!is_link($statusFile)&&filesize($statusFile)<65536){$s=json_decode((string)file_get_contents($statusFile),true);$last=is_string($s['attempted_at']??null)?strtotime($s['attempted_at']):null;}
   $due=!$last||time()-$last>=($key==='pune'?300:21600);
   if(getenv('KRISHIGO_MARKET_SYNC')==='enabled'&&$due){
    $marker=$dir.'/'.$signalKey.'.refresh-request';
    if(!is_link($marker)&&!file_exists($marker)){$fp=@fopen($marker,'x');if($fp){chmod($marker,0600);fwrite($fp,"1\n");fclose($fp);}}
   }
   self::send(200,['ok'=>true,'fallback_due'=>$due||!$records,'data'=>['meta'=>['records'=>count($records),'imported_at'=>$stamp],'count'=>count($records),'records'=>$records]]);
  }catch(\Throwable $e){self::send(503,['error'=>'published_market_unavailable']);}
 }
}
