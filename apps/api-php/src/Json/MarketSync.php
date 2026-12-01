<?php
declare(strict_types=1);
namespace KrishiGo\Json;

/** Cheap read-side signals only. No subprocess, network call or secret returned. */
final class MarketSync {
 private static function read(string $path):array {
  if(is_link($path)||!is_file($path)||filesize($path)>65536)return [];
  try{$raw=file_get_contents($path,false,null,0,65537);$doc=json_decode((string)$raw,true,12,JSON_THROW_ON_ERROR);return is_array($doc)?$doc:[];}
  catch(\Throwable $e){return [];}
 }
 private static function age(mixed $value):?int{
  if(!is_string($value)||$value==='')return null;
  try{$t=(new \DateTimeImmutable($value))->getTimestamp();return $t<=time()+5?max(0,time()-$t):null;}catch(\Throwable $e){return null;}
 }
 private static function configured(string $key):bool{
  if($key==='pune')return true;
  if(str_starts_with($key,'agmarknet-'))return in_array($key,array_map('trim',explode(',',\kg_env('KRISHIGO_SYNC_NATIONAL_MARKETS'))),true);
  if(!in_array($key,['sugar-wholesale','sugar-tenders'],true))return false;
  $suffix=$key==='sugar-wholesale'?'WHOLESALE':'TENDERS';$url=\kg_env('KRISHIGO_SUGAR_'.$suffix.'_URL');$p=parse_url($url);
  return \kg_env('KRISHIGO_SUGAR_AUTOMATIC')==='enabled'&&trim(\kg_env('KRISHIGO_SUGAR_RIGHTS_REFERENCE'))!==''&&is_array($p)&&($p['scheme']??'')==='https'&&in_array($p['host']??'',['www.chinimandi.com','chinimandi.com'],true)&&in_array($p['port']??443,[443],true)&&!isset($p['user'])&&!isset($p['pass'])&&!isset($p['fragment'])&&!empty($p['path']);
 }
 public static function describe(string $dir,string $key,bool $hasSnapshot,bool $signal=true):array{
  $enabled=\kg_env('KRISHIGO_MARKET_SYNC')==='enabled'&&self::configured($key);
  $heartbeat=self::read($dir.'/sync-heartbeat.json');
  $attempt=self::read($dir.'/'.$key.'.status.json');
  $age=self::age($heartbeat['heartbeat_at']??null);$attemptAge=self::age($attempt['attempted_at']??null);
  $interval=($attempt['status']??null)==='failed'?3600:($key==='pune'?300:(str_starts_with($key,'agmarknet-')?21600:1800));
  if(!$hasSnapshot&&($attempt['status']??null)!=='failed')$interval=60;
  $due=$attemptAge===null||$attemptAge>=$interval;
  $running=$age!==null&&$age<=900&&($heartbeat['status']??null)==='running'&&($heartbeat['active_source']??null)===$key;
  $queued=false;
  if($enabled&&$due&&!$running&&$signal){
   $path=$dir.'/'.$key.'.refresh-request';
   // Exclusive creation bounds repeated visitor requests to one tiny private marker per partition.
   if(!is_link($path)&&!file_exists($path)){
    $fp=@fopen($path,'x');if($fp){chmod($path,0600);fwrite($fp,"1\n");fclose($fp);}
   }
   $queued=is_file($path)&&!is_link($path);
  }elseif($enabled)$queued=is_file($dir.'/'.$key.'.refresh-request')&&!is_link($dir.'/'.$key.'.refresh-request');
  $state=!$enabled?'not_configured':($age===null||$age>900?'scheduler_unavailable':($running?'syncing':(($attempt['status']??null)==='failed'&&!$due?'retry_cooldown':($queued?'queued':($due?'due':'scheduled')))));
  return ['enabled'=>$enabled,'state'=>$state,'queued'=>$queued,'last_checked_at'=>$attempt['attempted_at']??null,'last_result'=>$attempt['status']??null,'heartbeat_at'=>$heartbeat['heartbeat_at']??null,'next_check_in_seconds'=>$attemptAge===null?0:max(0,$interval-$attemptAge)];
 }
}
