<?php
declare(strict_types=1);
namespace KrishiGo\Json;
require_once __DIR__.'/MarketRuntime.php';
/** MET Norway city-centre model forecasts, independently cached, no account or visitor coordinates. */
final class PublicWeather {
 private static function send(int $code,array $body):never{
  http_response_code($code);header('Content-Type: application/json; charset=utf-8');header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');
  echo json_encode($body,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);exit;
 }
 private static function val(mixed $v,float $min,float $max):?float{
  if(!is_int($v)&&!is_float($v))return null;
  return is_finite((float)$v)&&$v>=$min&&$v<=$max?(float)$v:null;
 }
 public static function normalize(array $raw,int $now):array{
  $units=$raw['properties']['meta']['units']??[];
  if(($units['air_temperature']??null)!=='celsius'||($units['relative_humidity']??null)!=='%'||($units['wind_speed']??null)!=='m/s')throw new \RuntimeException('invalid_units');
  $series=$raw['properties']['timeseries']??null;
  if(!is_array($series)||!array_is_list($series)||count($series)<2||count($series)>500)throw new \RuntimeException('invalid_forecast');
  $tz=new \DateTimeZone('Asia/Kolkata');$today=(new \DateTimeImmutable('@'.$now))->setTimezone($tz)->format('Y-m-d');
  $days=[];$current=null;$prior=0;
  foreach($series as $entry){
   $stamp=$entry['time']??null;if(!is_string($stamp)||!preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/D',$stamp))throw new \RuntimeException();
   $t=strtotime($stamp);if($t===false||$t<=$prior)throw new \RuntimeException();$prior=$t;
   if($t<$now-3600||$t>$now+7*86400)continue;
   $d=$entry['data']['instant']['details']??[];
   $temp=self::val($d['air_temperature']??null,-90,65);
   $humidity=self::val($d['relative_humidity']??null,0,100);
   $wind=self::val($d['wind_speed']??null,0,150);
   if($temp===null)continue;
   $local=(new \DateTimeImmutable('@'.$t))->setTimezone($tz)->format('Y-m-d');
   if($local<$today)continue;
   if($current===null&&$t<=$now+21600){
    $symbol=$entry['data']['next_1_hours']['summary']['symbol_code']??$entry['data']['next_6_hours']['summary']['symbol_code']??null;
    $current=['temperature'=>$temp,'humidity'=>$humidity,'wind_kmh'=>$wind===null?null:round($wind*3.6,1),'valid_at'=>$stamp,'symbol'=>is_string($symbol)&&preg_match('/^[a-z_]{1,50}$/D',$symbol)?$symbol:null];
   }
   if(!isset($days[$local]))$days[$local]=['date'=>$local,'temperature_2m_max'=>$temp,'temperature_2m_min'=>$temp,'precipitation_sum'=>null,'precipitation_probability_max'=>null,'wind_speed_10m_max'=>null];
   $days[$local]['temperature_2m_max']=max($days[$local]['temperature_2m_max'],$temp);
   $days[$local]['temperature_2m_min']=min($days[$local]['temperature_2m_min'],$temp);
   if($wind!==null)$days[$local]['wind_speed_10m_max']=max($days[$local]['wind_speed_10m_max']??0,round($wind*3.6,1));
  }
  if($current===null||!$days)throw new \RuntimeException('no_current_forecast');
  return ['current'=>$current,'days'=>array_slice(array_values($days),0,7)];
 }
 private static function read(string $file):?array{
  clearstatcache(true,$file);
  if(is_link($file)||!is_file($file)||(fileperms($file)&0077)!==0||filesize($file)>1000000)return null;
  try{$d=json_decode((string)file_get_contents($file),true,32,JSON_THROW_ON_ERROR);
   if(($d['schema']??null)!==1||!is_int($d['retrieved']??null)||$d['retrieved']>time()||!is_int($d['expires']??null)||!is_array($d['raw']??null))return null;
   self::normalize($d['raw'],time());return $d;
  }catch(\Throwable $e){return null;}
 }
 private static function atomic(string $file,array $doc):void{
  $tmp=tempnam(dirname($file),'.weather-');if($tmp===false)throw new \RuntimeException();
  try{$raw=json_encode($doc,JSON_THROW_ON_ERROR);if(!chmod($tmp,0600)||file_put_contents($tmp,$raw)!==strlen($raw)||!rename($tmp,$file))throw new \RuntimeException();}finally{if(is_file($tmp))unlink($tmp);}
 }
 private static function reply(array $cache,array $city,bool $stale):never{
  self::send(200,self::normalize($cache['raw'],time())+['location'=>$city['name'],'location_id'=>$city['id'],'source'=>'MET Norway','source_url'=>'https://api.met.no/','license_url'=>'https://creativecommons.org/licenses/by/4.0/','retrieved_at'=>gmdate('c',$cache['retrieved']),'stale'=>$stale,'official_alerts_connected'=>false,'timezone'=>'Asia/Kolkata']);
 }
 public static function dispatch(string $path,string $root,string $public):never{
  if(($_SERVER['REQUEST_METHOD']??'')!=='GET')self::send(405,['error'=>'method_not_allowed']);
  if(getenv('KRISHIGO_WEATHER_ENABLED')==='disabled')self::send(503,['error'=>'weather_disabled']);
  try{
   if(realpath($root)!==$root||realpath($public)!==$public||$root===$public||str_starts_with($root,$public.'/')||str_starts_with($public,$root.'/'))throw new \RuntimeException();
   $cities=json_decode((string)file_get_contents(dirname(__DIR__,2).'/fixtures/weather-cities.json'),true,16,JSON_THROW_ON_ERROR);
   if($path==='/krishigo/api/v1/public-weather/locations')self::send(200,['locations'=>array_map(fn($c)=>['id'=>$c['id'],'name'=>$c['name']],$cities)]);
   if($path!=='/krishigo/api/v1/public-weather/forecast')self::send(404,['error'=>'not_found']);
   $id=$_GET['location']??'pune';if(!is_string($id)||!isset(array_column($cities,null,'id')[$id]))self::send(422,['error'=>'unknown_location']);
   $city=array_column($cities,null,'id')[$id];
   $dir=$root.'/weather-state';
   if(is_link($dir))throw new \RuntimeException();
   if(!is_dir($dir))@mkdir($dir,0700);
   if(!MarketRuntime::safeDir($dir))self::send(503,['error'=>'weather_storage_unavailable']);
   $file=$dir.'/met-'.$id.'.json';$lock=$dir.'/met-'.$id.'.lock';$retry=$dir.'/met-'.$id.'.retry.json';
   if(is_link($file)||is_link($lock)||is_link($retry))throw new \RuntimeException();
   $cached=self::read($file);
   if($cached&&time()<$cached['expires']&&time()-$cached['retrieved']<21600)self::reply($cached,$city,false);
   $fp=@fopen($lock,'c+');if(!$fp)throw new \RuntimeException();@chmod($lock,0600);
   try{
    if(!flock($fp,LOCK_EX|LOCK_NB)){if($cached&&time()-$cached['retrieved']<21600)self::reply($cached,$city,true);self::send(503,['error'=>'weather_refresh_in_progress']);}
    $cached=self::read($file);if($cached&&time()<$cached['expires']&&time()-$cached['retrieved']<21600)self::reply($cached,$city,false);
    $until=is_file($retry)&&filesize($retry)<1024?(json_decode((string)file_get_contents($retry),true)['until']??0):0;
    if(is_int($until)&&$until>time()){if($cached&&time()-$cached['retrieved']<21600)self::reply($cached,$city,true);self::send(503,['error'=>'weather_provider_cooldown']);}
    // Record cooldown BEFORE attempting network access, including crashes.
    self::atomic($retry,['until'=>time()+300]);
    try{
     if(!function_exists('curl_init'))throw new \RuntimeException();
     $url='https://api.met.no/weatherapi/locationforecast/2.0/compact?'.http_build_query(['lat'=>$city['lat'],'lon'=>$city['lon']],'','&',PHP_QUERY_RFC3986);
     $headers=['Accept: application/json'];if($cached&&is_string($cached['modified']??null)&&preg_match('/^[A-Za-z0-9,: ]{1,80}$/D',$cached['modified']))$headers[]='If-Modified-Since: '.$cached['modified'];
     $ch=curl_init($url);$raw='';$resp=[];
     try{
      curl_setopt_array($ch,[CURLOPT_USERAGENT=>'KrishiGo/1.0 (https://stage.digiti.in/krishigo/; https://digiti.in/)',CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_CONNECTTIMEOUT=>3,CURLOPT_TIMEOUT=>7,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_HTTPHEADER=>$headers,CURLOPT_HEADERFUNCTION=>static function($c,$line)use(&$resp){if(str_contains($line,':')){[$k,$v]=explode(':',$line,2);$resp[strtolower(trim($k))]=trim($v);}return strlen($line);},CURLOPT_WRITEFUNCTION=>static function($c,$chunk)use(&$raw){if(strlen($raw)+strlen($chunk)>1000000)return 0;$raw.=$chunk;return strlen($chunk);}]);
      $ok=curl_exec($ch);$status=(int)curl_getinfo($ch,CURLINFO_HTTP_CODE);
     }finally{curl_close($ch);}
     if($ok===false||!in_array($status,[200,304],true)||($status===304&&!$cached)){
      $delay=$status===403?3600:300;
      if(isset($resp['retry-after'])){$r=$resp['retry-after'];$wait=ctype_digit($r)?(int)$r:(strtotime($r)?:time())-time();$delay=max($delay,min(86400,$wait));}
      self::atomic($retry,['until'=>time()+$delay]);throw new \RuntimeException();
     }
     $provider=$status===304?$cached['raw']:json_decode($raw,true,32,JSON_THROW_ON_ERROR);
     self::normalize($provider,time());
     $expiry=strtotime($resp['expires']??'');$expires=max(time()+300,$expiry===false?time()+1800:$expiry);
     $cache=['schema'=>1,'retrieved'=>time(),'expires'=>$expires,'modified'=>$resp['last-modified']??($cached['modified']??null),'raw'=>$provider];
     self::atomic($file,$cache);self::reply($cache,$city,false);
    }catch(\Throwable $e){if($cached&&time()-$cached['retrieved']<21600)self::reply($cached,$city,true);self::send(503,['error'=>'weather_provider_unavailable']);}
   }finally{fclose($fp);}
  }catch(\Throwable $e){self::send(503,['error'=>'weather_runtime_unavailable']);}
 }
}
