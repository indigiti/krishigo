<?php
declare(strict_types=1);
namespace KrishiGo\Json;
require_once __DIR__.'/AccountApi.php';
require_once dirname(__DIR__).'/Modules/Registry.php';
/** Open-Meteo model forecast. Fixed approximate city centres, no location tracking. */
final class WeatherApi {
 private const LOCATIONS=['pune'=>[18.52,73.86,'Pune'],'nashik'=>[19.997,73.79,'Nashik'],'satara'=>[17.69,74.0,'Satara'],'kolhapur'=>[16.7,74.24,'Kolhapur'],'solapur'=>[17.66,75.91,'Solapur'],'nagpur'=>[21.15,79.09,'Nagpur'],'ahmednagar'=>[19.09,74.74,'Ahilyanagar'],'latur'=>[18.41,76.57,'Latur'],'jalgaon'=>[21.01,75.56,'Jalgaon'],'amravati'=>[20.93,77.75,'Amravati'],'sangli'=>[16.86,74.56,'Sangli'],'chhatrapati-sambhajinagar'=>[19.88,75.34,'Chhatrapati Sambhajinagar']];
 private const FIELDS=['temperature_2m_max'=>'°C','temperature_2m_min'=>'°C','precipitation_sum'=>'mm','precipitation_probability_max'=>'%','wind_speed_10m_max'=>'km/h'];
 private static function fail(int $status,string $error):never{\kg_json($status,['error'=>$error]);}
 public static function normalize(array $doc):array {
  if(($doc['timezone']??null)!=='Asia/Kolkata'||!is_array($doc['daily']??null)||!is_array($doc['daily_units']??null))throw new \RuntimeException('invalid_provider_response');
  $daily=$doc['daily'];$dates=$daily['time']??null;
  if(!is_array($dates)||!array_is_list($dates)||count($dates)!==7)throw new \RuntimeException('invalid_provider_response');
  foreach(self::FIELDS as $field=>$unit){
   if(($doc['daily_units'][$field]??null)!==$unit||!is_array($daily[$field]??null)||!array_is_list($daily[$field])||count($daily[$field])!==7)throw new \RuntimeException('invalid_provider_units');
  }
  $rows=[];$prev=null;
  foreach($dates as $i=>$date){
   if(!is_string($date)||!($d=\DateTimeImmutable::createFromFormat('!Y-m-d',$date))||$d->format('Y-m-d')!==$date||($prev!==null&&$d->diff($prev)->days!==1)||($prev!==null&&$d<=$prev))throw new \RuntimeException('invalid_forecast_date');
   $prev=$d;$row=['date'=>$date];
   foreach(self::FIELDS as $field=>$unit){
    $v=$daily[$field][$i];if($v!==null&&(!is_int($v)&&!is_float($v)||!is_finite((float)$v)))throw new \RuntimeException('invalid_forecast_value');
    if($v!==null&&(($field==='precipitation_probability_max'&&($v<0||$v>100))||(($field==='precipitation_sum'||$field==='wind_speed_10m_max')&&$v<0)))throw new \RuntimeException('invalid_forecast_value');
    $row[$field]=$v;
   }
   if($row['temperature_2m_min']!==null&&$row['temperature_2m_max']!==null&&$row['temperature_2m_min']>$row['temperature_2m_max'])throw new \RuntimeException('invalid_temperature_range');
   $rows[]=$row;
  }
  return $rows;
 }
 private static function fetch(array $loc,string $access,string $key):array{
  if(!function_exists('curl_init'))throw new \RuntimeException('weather_transport_unavailable');
  $host=$access==='commercial'?'https://customer-api.open-meteo.com':'https://api.open-meteo.com';
  $params=['latitude'=>$loc[0],'longitude'=>$loc[1],'daily'=>implode(',',array_keys(self::FIELDS)),'timezone'=>'Asia/Kolkata','forecast_days'=>7,'temperature_unit'=>'celsius','wind_speed_unit'=>'kmh','precipitation_unit'=>'mm'];
  if($access==='commercial')$params['apikey']=$key;
  $curl=curl_init($host.'/v1/forecast?'.http_build_query($params,'','&',PHP_QUERY_RFC3986));if(!$curl)throw new \RuntimeException();
  $raw='';
  try{
   curl_setopt_array($curl,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_TIMEOUT=>10,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_HTTPHEADER=>['Accept: application/json'],CURLOPT_WRITEFUNCTION=>function($ch,$chunk)use(&$raw){if(strlen($raw)+strlen($chunk)>262144)return 0;$raw.=$chunk;return strlen($chunk);}]);
   if(curl_exec($curl)===false||(int)curl_getinfo($curl,CURLINFO_HTTP_CODE)!==200)throw new \RuntimeException('weather_provider_unavailable');
  }finally{curl_close($curl);}
  $doc=json_decode($raw,true,16,JSON_THROW_ON_ERROR);if(!is_array($doc))throw new \RuntimeException();
  return ['schema'=>1,'retrieved_at'=>time(),'provider'=>$doc];
 }
 private static function read(string $path):?array{
  if(!is_file($path)||is_link($path)||filesize($path)>300000)return null;
  try{
   $doc=json_decode((string)file_get_contents($path),true,20,JSON_THROW_ON_ERROR);
   if(!is_array($doc)||($doc['schema']??null)!==1||!is_int($doc['retrieved_at']??null)||$doc['retrieved_at']>time()||!is_array($doc['provider']??null))return null;
   self::normalize($doc['provider']);return $doc;
  }catch(\Throwable $e){return null;}
 }
 private static function reply(array $doc,array $loc,bool $stale):never{
  \kg_json(200,['source'=>'Open-Meteo','source_url'=>'https://open-meteo.com/','location'=>$loc[2],'latitude'=>$loc[0],'longitude'=>$loc[1],'retrieved_at'=>gmdate('c',$doc['retrieved_at']),'stale'=>$stale,'timezone'=>'Asia/Kolkata','days'=>self::normalize($doc['provider']),'official_alerts_connected'=>false]);
 }
 public static function dispatch(string $method,string $path):never{
  if(\kg_env('KRISHIGO_API_MODE')!=='staging'||\kg_env('KRISHIGO_JSON_WORKFLOWS')!=='enabled'||\kg_env('KRISHIGO_WEATHER_ENABLED')!=='enabled')self::fail(503,'weather_not_enabled');
  $user=\kg_connected_release()?\kg_identity():\kg_require_roles(['farmer','buyer','fpo','editor','admin']);
  if($method!=='GET')self::fail(405,'method_not_allowed');
  try{
   $registry=new \KrishiGo\Modules\Registry(dirname(__DIR__,2).'/fixtures/module-registry.json',\kg_env('KRISHIGO_JSON_STORE_DIR'));
   $state=$registry->snapshot();if(!$state['configured'])self::fail(503,'module_store_required');
   foreach($state['modules'] as $row)if($row['id']===6&&!$row['enabled'])self::fail(404,'module_disabled');
   if($path==='/api/v1/weather/locations')\kg_json(200,['locations'=>array_map(fn($id,$loc)=>['id'=>$id,'name'=>$loc[2]],array_keys(self::LOCATIONS),array_values(self::LOCATIONS))]);
   if($path!=='/api/v1/weather/forecast')self::fail(404,'not_found');
   $id=$_GET['location']??'';if(!is_string($id)||!isset(self::LOCATIONS[$id]))self::fail(422,'unknown_location');
   $access=\kg_env('KRISHIGO_WEATHER_ACCESS');$key=\kg_env('KRISHIGO_WEATHER_API_KEY');
   if(!in_array($access,['noncommercial','commercial'],true)||($access==='commercial'&&$key===''))self::fail(503,'weather_access_not_configured');
   $dir=realpath(\kg_env('KRISHIGO_WEATHER_CACHE_DIR'));$web=realpath((string)($_SERVER['DOCUMENT_ROOT']??''));
   if($dir===false||$web===false||!is_dir($dir)||$dir===$web||str_starts_with($dir,$web.DIRECTORY_SEPARATOR)||str_starts_with($web,$dir.DIRECTORY_SEPARATOR))throw new \RuntimeException();
   $file=$dir.'/weather-'.$id.'.json';$lock=$dir.'/weather-'.$id.'.lock';
   if(is_link($file)||is_link($lock))throw new \RuntimeException();
   $cached=self::read($file);if($cached!==null&&time()-$cached['retrieved_at']<1800)self::reply($cached,self::LOCATIONS[$id],false);
   // Bound anonymous cache misses without charging cached forecasts to the shared budget.
   AccountApi::rate('weather',$user['name']??'public-weather',120,900);
   $fp=fopen($lock,'c+');if(!$fp)throw new \RuntimeException();
   try{
    if(!flock($fp,LOCK_EX|LOCK_NB)){
     if($cached!==null&&time()-$cached['retrieved_at']<21600)self::reply($cached,self::LOCATIONS[$id],true);
     self::fail(503,'weather_refresh_in_progress');
    }
    $cached=self::read($file);if($cached!==null&&time()-$cached['retrieved_at']<1800)self::reply($cached,self::LOCATIONS[$id],false);
    try{
     $doc=self::fetch(self::LOCATIONS[$id],$access,$key);$rows=self::normalize($doc['provider']);
     if($rows[0]['date']!==(new \DateTimeImmutable('today',new \DateTimeZone('Asia/Kolkata')))->format('Y-m-d'))throw new \RuntimeException('weather_report_date_invalid');
     $tmp=tempnam($dir,'.kg-weather-');if($tmp===false)throw new \RuntimeException();
     try{$raw=json_encode($doc,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);if(!chmod($tmp,0600)||file_put_contents($tmp,$raw)!==strlen($raw)||!rename($tmp,$file))throw new \RuntimeException();}
     finally{if(is_file($tmp))unlink($tmp);}
     self::reply($doc,self::LOCATIONS[$id],false);
    }catch(\Throwable $e){
     if($cached!==null&&time()-$cached['retrieved_at']<21600)self::reply($cached,self::LOCATIONS[$id],true);
     self::fail(503,'weather_provider_unavailable');
    }
   }finally{flock($fp,LOCK_UN);fclose($fp);}
  }catch(\Throwable $e){self::fail(503,'weather_unavailable');}
 }
}
