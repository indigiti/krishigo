<?php
declare(strict_types=1);
namespace KrishiGo\Json;
/** Fixed-source wakeup: no caller-controlled command, executable or URL. */
final class MarketFallback {
 private static function env(string $k):string{$v=getenv($k);return is_string($v)?$v:'';}
 private static function read(string $file):array{
  if(is_link($file)||!is_file($file)||filesize($file)>65536)return [];
  try{$v=json_decode((string)file_get_contents($file),true,12,JSON_THROW_ON_ERROR);return is_array($v)?$v:[];}catch(\Throwable $e){return [];}
 }
 private static function age(mixed $v):int{
  if(!is_string($v))return PHP_INT_MAX;$t=strtotime($v);
  return $t===false||$t>time()+5?PHP_INT_MAX:max(0,time()-$t);
 }
 public static function enabled(string $source):bool{
  if(self::env('KRISHIGO_MARKET_SYNC')!=='enabled'||self::env('KRISHIGO_MARKET_IMPORT')!=='enabled')return false;
  if($source==='pune')return true;
  if($source==='national')return trim(self::env('KRISHIGO_OGD_API_KEY'))!=='';
  if(!in_array($source,['sugar-wholesale','sugar-tenders'],true))return false;
  $suffix=$source==='sugar-wholesale'?'WHOLESALE':'TENDERS';
  $mode=self::env('KRISHIGO_SUGAR_'.$suffix.'_FORMAT')?:'json';
  if($mode==='html')return self::env('KRISHIGO_SUGAR_AUTOMATIC')==='enabled'&&trim(self::env('KRISHIGO_SUGAR_RIGHTS_REFERENCE'))!==''&&in_array(self::env('KRISHIGO_SUGAR_'.$suffix.'_UNIT'),['quintal','kg','tonne','50kg'],true);
  if($mode!=='json')return false;
  $p=parse_url(self::env('KRISHIGO_SUGAR_'.$suffix.'_URL'));
  return self::env('KRISHIGO_SUGAR_AUTOMATIC')==='enabled'&&trim(self::env('KRISHIGO_SUGAR_RIGHTS_REFERENCE'))!==''&&is_array($p)&&($p['scheme']??'')==='https'&&in_array($p['host']??'',['www.chinimandi.com','chinimandi.com'],true)&&($p['port']??443)===443&&!isset($p['user'])&&!isset($p['pass'])&&!isset($p['fragment'])&&!empty($p['path']);
 }
 public static function due(string $dir,string $source,bool $has):bool{
  $s=self::read($dir.'/'.$source.'.status.json');
  $hour=(int)(new \DateTimeImmutable('now',new \DateTimeZone('Asia/Kolkata')))->format('G');
  $base=$hour>=9&&$hour<15?300:($hour>=6&&$hour<9?900:($hour>=15&&$hour<18?600:3600));
  $interval=$source==='pune'?max(60,intdiv($base,19)):($source==='national'?21600:1800);
  if(($s['status']??null)==='failed')$interval=$source==='pune'?60:3600;
  elseif(!$has)$interval=60;
  return self::age($s['attempted_at']??null)>=$interval;
 }
 public static function request(string $dir,string $source,bool $has):string{
  if(!self::enabled($source))return 'not_configured';
  if(realpath($dir)!==$dir||(fileperms($dir)&0077)!==0)return 'unavailable';
  if(!self::due($dir,$source,$has))return 'scheduled';
  $marker=$dir.'/'.$source.'.refresh-request';
  if(!is_link($marker)&&!file_exists($marker)){
   $fp=@fopen($marker,'x');if($fp){chmod($marker,0600);fwrite($fp,"1\n");fclose($fp);}
  }
  if(!is_file($marker)||is_link($marker))return 'unavailable';
  $lane=$source==='national'?'national':'local';
  $cron=self::read($dir.'/'.$lane.'-cron-heartbeat.json');
  if(self::age($cron['heartbeat_at']??null)<=180)return 'queued';
  if(self::env('KRISHIGO_VISITOR_SYNC')!=='enabled')return 'queued';
  $workerLock=$dir.'/'.($lane==='national'?'national-worker.lock':'sync-worker.lock');
  $launchLock=$dir.'/'.$lane.'-visitor-launch.lock';
  if(is_link($launchLock)||is_link($workerLock))return 'unavailable';
  $fp=@fopen($launchLock,'c+');if(!$fp)return 'unavailable';
  try{
   if(!flock($fp,LOCK_EX|LOCK_NB))return 'queued';
   @chmod($launchLock,0600);$raw=stream_get_contents($fp,64);$last=is_string($raw)&&ctype_digit(trim($raw))?(int)trim($raw):0;
   if($last>time()-60)return 'queued';
   $probe=@fopen($workerLock,'c+');if(!$probe)return 'unavailable';
   try{if(!flock($probe,LOCK_EX|LOCK_NB))return 'syncing';}finally{fclose($probe);}
   rewind($fp);ftruncate($fp,0);fwrite($fp,(string)time());fflush($fp);
   $heartbeat=self::read($dir.'/'.($lane==='national'?'national-heartbeat':'sync-heartbeat').'.json');
   $seen=is_string($heartbeat['heartbeat_at']??null)?strtotime($heartbeat['heartbeat_at']):false;
   // A detached launch that never reached the worker heartbeat can fall back to PHP.
   if($source==='pune'&&$last>0&&($seen===false||$seen<$last)&&self::env('KRISHIGO_PHP_MARKET_FALLBACK')==='enabled'&&function_exists('fastcgi_finish_request')&&function_exists('curl_init')&&class_exists(\DOMDocument::class))return self::phpFallback($dir,$source);
   $bin=dirname(__DIR__,2).'/bin/market_launch.py';
   $python=self::env('KRISHIGO_PYTHON_BIN')?:'/usr/bin/python3';
   if(!preg_match('~^/[A-Za-z0-9_./-]+$~D',$python)||!is_executable($python)||!is_file($bin)||is_link($bin)||!function_exists('proc_open'))return self::phpFallback($dir,$source);
   $public=realpath((string)($_SERVER['DOCUMENT_ROOT']??''));if($public===false)return 'unavailable';
   $env=['PATH'=>'/usr/bin:/bin','KRISHIGO_MARKET_DATA_DIR'=>$dir,'KRISHIGO_PUBLIC_ROOT'=>$public,'KRISHIGO_MARKET_IMPORT'=>'enabled','KRISHIGO_MARKET_SYNC'=>'enabled','KRISHIGO_VISITOR_SYNC'=>'enabled'];
   foreach(['KRISHIGO_OGD_API_KEY','KRISHIGO_SUGAR_AUTOMATIC','KRISHIGO_SUGAR_RIGHTS_REFERENCE','KRISHIGO_SUGAR_WHOLESALE_URL','KRISHIGO_SUGAR_TENDERS_URL','KRISHIGO_SUGAR_API_TOKEN','KRISHIGO_SUGAR_WHOLESALE_FORMAT','KRISHIGO_SUGAR_TENDERS_FORMAT','KRISHIGO_SUGAR_WHOLESALE_UNIT','KRISHIGO_SUGAR_TENDERS_UNIT'] as $k){$v=self::env($k);if($v!=='')$env[$k]=$v;}
   $proc=@proc_open([$python,$bin,$lane],[0=>['file','/dev/null','r'],1=>['file','/dev/null','a'],2=>['file','/dev/null','a']],$pipes,dirname($bin),$env);
   if(!is_resource($proc))return self::phpFallback($dir,$source);
   return proc_close($proc)===0?'queued':self::phpFallback($dir,$source);
  }catch(\Throwable $e){return 'unavailable';}finally{fclose($fp);}
 }
 private static function phpFallback(string $dir,string $source):string{
  if($source!=='pune'||self::env('KRISHIGO_PHP_MARKET_FALLBACK')!=='enabled'||!function_exists('fastcgi_finish_request'))return 'unavailable';
  $file=__DIR__.'/PunePhpFallback.php';
  if(!is_file($file)||!function_exists('curl_init')||!class_exists(\DOMDocument::class))return 'unavailable';
  require_once $file;
  register_shutdown_function(static function()use($dir){if(!fastcgi_finish_request())return;ignore_user_abort(true);try{PunePhpFallback::step($dir);}catch(\Throwable $e){}});
  return 'queued';
 }
}
