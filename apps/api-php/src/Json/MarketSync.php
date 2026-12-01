<?php
declare(strict_types=1);
namespace KrishiGo\Json;
require_once __DIR__.'/MarketFallback.php';

/** Read-side synchronization status and controlled fixed-source wakeup. No secrets returned. */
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
  if(str_starts_with($key,'agmarknet-'))return MarketFallback::enabled('national');
  if(!in_array($key,['sugar-wholesale','sugar-tenders'],true))return false;
  $suffix=$key==='sugar-wholesale'?'WHOLESALE':'TENDERS';$url=\kg_env('KRISHIGO_SUGAR_'.$suffix.'_URL');$p=parse_url($url);
  return \kg_env('KRISHIGO_SUGAR_AUTOMATIC')==='enabled'&&trim(\kg_env('KRISHIGO_SUGAR_RIGHTS_REFERENCE'))!==''&&is_array($p)&&($p['scheme']??'')==='https'&&in_array($p['host']??'',['www.chinimandi.com','chinimandi.com'],true)&&in_array($p['port']??443,[443],true)&&!isset($p['user'])&&!isset($p['pass'])&&!isset($p['fragment'])&&!empty($p['path']);
 }
 public static function describe(string $dir,string $key,bool $hasSnapshot,bool $signal=true):array{
  $enabled=\kg_env('KRISHIGO_MARKET_SYNC')==='enabled'&&self::configured($key);
  $source=str_starts_with($key,'agmarknet-')?'national':$key;
  $heartbeat=self::read($dir.'/'.($source==='national'?'national-heartbeat':'sync-heartbeat').'.json');
  $attempt=self::read($dir.'/'.$source.'.status.json');
  $age=self::age($heartbeat['heartbeat_at']??null);$attemptAge=self::age($attempt['attempted_at']??null);
  $interval=($attempt['status']??null)==='failed'?($source==='pune'?60:3600):($source==='pune'?60:($source==='national'?21600:1800));
  if(!$hasSnapshot&&($attempt['status']??null)!=='failed')$interval=60;
  $due=$attemptAge===null||$attemptAge>=$interval;
  $running=$age!==null&&$age<=900&&($heartbeat['status']??null)==='running'&&($heartbeat['active_source']??null)===$source;
  $wake=$signal&&$enabled?MarketFallback::request($dir,$source,$hasSnapshot):'scheduled';
  $queued=$enabled&&is_file($dir.'/'.$source.'.refresh-request')&&!is_link($dir.'/'.$source.'.refresh-request');
  $state=!$enabled?'not_configured':($running||$wake==='syncing'?'syncing':($wake==='queued'?'queued':($wake==='unavailable'?'scheduler_unavailable':(($attempt['status']??null)==='failed'&&!$due?'retry_cooldown':($age===null||$age>900?'scheduler_unavailable':($due?'due':'scheduled'))))));
  return ['enabled'=>$enabled,'state'=>$state,'queued'=>$queued,'last_checked_at'=>$attempt['attempted_at']??null,'last_result'=>$attempt['status']??null,'heartbeat_at'=>$heartbeat['heartbeat_at']??null,'next_check_in_seconds'=>$attemptAge===null?0:max(0,$interval-$attemptAge)];
 }
}
