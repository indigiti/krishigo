<?php
declare(strict_types=1);
namespace KrishiGo\Json;
require_once __DIR__.'/MarketFallback.php';

/** One APMC feed per post-response step. Same storage schema and locks as Python. */
final class PunePhpFallback {
 private const MAX=16777216;
 private static function read(string $path):array{
  if(is_link($path)||!is_file($path)||filesize($path)>self::MAX)throw new \RuntimeException();
  $raw=file_get_contents($path,false,null,0,self::MAX+1);
  if(!is_string($raw)||strlen($raw)>self::MAX)throw new \RuntimeException();
  $v=json_decode($raw,true,32,JSON_THROW_ON_ERROR);if(!is_array($v))throw new \RuntimeException();return $v;
 }
 // Match json.dumps(ensure_ascii=False,sort_keys=True) used by existing Python archives.
 public static function canonical(mixed $v):string{
  if(is_array($v)){
   if(array_is_list($v))return '['.implode(', ',array_map([self::class,'canonical'],$v)).']';
   ksort($v,SORT_STRING);$parts=[];foreach($v as $k=>$item)$parts[]=self::canonical((string)$k).': '.self::canonical($item);
   return '{'.implode(', ',$parts).'}';
  }
  $s=json_encode($v,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_LINE_TERMINATORS|JSON_PRESERVE_ZERO_FRACTION);
  if(is_float($v)){
   $s=preg_replace_callback('/^(-?\d+(?:\.\d+)?)[eE]([+-]?)(\d+)$/D',static function($m){return preg_replace('/\.0$/','',$m[1]).'e'.($m[2]==='-'?'-':'+').str_pad($m[3],2,'0',STR_PAD_LEFT);},$s);
  }
  return $s;
 }
 private static function digest(array $rows):string{return hash('sha256',self::canonical($rows));}
 private static function atomic(string $path,array $doc):void{
  if(is_link($path))throw new \RuntimeException();
  $raw=self::canonical($doc);if(strlen($raw)>self::MAX)throw new \RuntimeException();
  $tmp=tempnam(dirname($path),'.import-');if($tmp===false)throw new \RuntimeException();
  try{
   if(!chmod($tmp,0600))throw new \RuntimeException();$fp=fopen($tmp,'wb');if(!$fp)throw new \RuntimeException();
   try{if(fwrite($fp,$raw)!==strlen($raw)||!fflush($fp)||(function_exists('fsync')&&!fsync($fp)))throw new \RuntimeException();}finally{fclose($fp);}
   if(!rename($tmp,$path))throw new \RuntimeException();
  }finally{if(is_file($tmp))unlink($tmp);}
 }
 private static function snapshot(string $path):array{
  $d=self::read($path);
  if(($d['schema']??null)!==1||($d['partition']??null)!=='pune'||!is_array($d['records']??null)||!$d['records']||count($d['records'])>25000||!is_string($d['sha256']??null)||!hash_equals($d['sha256'],self::digest($d['records'])))throw new \RuntimeException();
  return $d;
 }
 private static function clean(string $s):string{return trim(preg_replace('/\s+/u',' ',html_entity_decode($s,ENT_QUOTES|ENT_HTML5,'UTF-8'))??'');}
 private static function label(string $s):string{
  $s=self::clean($s);if($s===''||strlen($s)>240||preg_match('/[\x00-\x1f]/',$s))throw new \RuntimeException();return $s;
 }
 private static function number(string $s):?float{
  $s=str_replace(',','',self::clean($s));
  if(!preg_match('/-?\d+(?:\.\d+)?/',$s,$m))return null;
  $v=(float)$m[0];return is_finite($v)&&$v>=0&&$v<=1e12?$v:null;
 }
 public static function parse(string $html,array $feed,string $date,array $map):array{
  if(strlen($html)>2097152||!class_exists(\DOMDocument::class))throw new \RuntimeException();
  $dom=new \DOMDocument();$old=libxml_use_internal_errors(true);
  try{if(!$dom->loadHTML('<?xml encoding="UTF-8">'.$html,LIBXML_NONET|LIBXML_NOERROR|LIBXML_NOWARNING))return [];}finally{libxml_clear_errors();libxml_use_internal_errors($old);}
  $best=[];$xp=new \DOMXPath($dom);
  foreach($xp->query('//table') as $table){
   $valid=[];
   foreach($xp->query('.//tr',$table) as $tr){
    $cells=$xp->query('./td|./th',$tr);if($cells->length<6)continue;
    $name=self::clean($cells->item(0)->textContent);$unit=self::clean($cells->item(1)->textContent);
    $lo=self::number($cells->item(3)->textContent);$hi=self::number($cells->item(4)->textContent);$price=self::number($cells->item(5)->textContent);
    if($name===''||$unit===''||str_contains($name,'Commodity')||str_contains($name,'शेतमालाचे नाव')||$lo===null||$hi===null||$price===null||$lo>$price||$price>$hi)continue;
    $entry=$map[$name]??null;$mr=$name;$en=$name;
    if(!is_array($entry)){
     $fold=function(string $v):string{return function_exists('mb_strtolower')?mb_strtolower($v,'UTF-8'):strtolower($v);};
     foreach($map as $marathi=>$candidate){
      if(!is_array($candidate))continue;
      foreach(array_merge([(string)($candidate['en']??'')],$candidate['aliases']??[]) as $alias){
       if(is_string($alias)&&$fold(self::clean($alias))===$fold($name)){$entry=$candidate;$mr=(string)$marathi;break 2;}
      }
     }
    }
    if(is_array($entry)){$mr=(string)($entry['mr']??$mr);$en=(string)($entry['en']??$en);}
    $r=['source'=>'Pune APMC','market_id'=>self::label($feed['market_id']??$feed['slug']),'feed'=>self::label($feed['slug']),'market'=>self::label($feed['market']),'commodity'=>self::label($en),'commodity_mr'=>self::label($mr),'variety'=>null,'grade'=>null,'unit'=>self::label($unit),'currency'=>'INR','report_date'=>$date,'min'=>$lo,'max'=>$hi,'price'=>$price,'price_type'=>'average','tax_basis'=>null,'tender_id'=>null,'payment_date'=>null,'lifting_date'=>null,'arrival'=>self::number($cells->item(2)->textContent)];
    $key=self::canonical([$r['market_id'],$r['feed'],$r['commodity'],$r['commodity_mr'],null,null,$r['unit'],$date,null,null,$lo,$hi,$price,$r['arrival']]);
    if(isset($valid[$key])&&$valid[$key]!==$r)throw new \RuntimeException();
    $valid[$key]=$r;
   }
   if(count($valid)>count($best))$best=$valid;
  }
  ksort($best,SORT_STRING);return array_values($best);
 }
 public static function reportDate(string $html,string $today):?string{
  if(trim($html)==='')return null;
  $dom=new \DOMDocument();$old=libxml_use_internal_errors(true);
  try{if(!$dom->loadHTML('<?xml encoding="UTF-8">'.$html,LIBXML_NONET|LIBXML_NOERROR|LIBXML_NOWARNING))return null;}finally{libxml_clear_errors();libxml_use_internal_errors($old);}
  $xp=new \DOMXPath($dom);$dates=[];$months=['जाने'=>1,'फेब्रु'=>2,'मार्च'=>3,'एप्रि'=>4,'मे'=>5,'जून'=>6,'जुलै'=>7,'ऑग'=>8,'सप्टें'=>9,'ऑक्टो'=>10,'नोव्हें'=>11,'डिसें'=>12];
  foreach($xp->query('//h1|//h2|//h3|//h4|//h5|//h6') as $h){
   if(!preg_match('/बाजारभाव\s*[-–:]?\s*\([^,]+,\s*(\d{1,2})\s+([^\s,.]+)\.?,\s*(\d{4})\s*\)/u',self::clean($h->textContent),$m))continue;
   foreach($months as $prefix=>$month){if(!str_starts_with($m[2],$prefix))continue;
    if(checkdate($month,(int)$m[1],(int)$m[3])){$d=sprintf('%04d-%02d-%02d',(int)$m[3],$month,(int)$m[1]);if($d<=$today)$dates[$d]=true;}break;
   }
  }
  return count($dates)===1?array_key_first($dates):null;
 }
 private static function fetch(string $path):string{
  if(!preg_match('~^/bajarbhav/(?:daily-bajarbhav-dates/[a-z0-9-]+|view-daily-bajarbhav/[a-z0-9-]+/\d{4}-\d{2}-\d{2})$~D',$path))throw new \RuntimeException();
  $ch=curl_init('https://apmcpune.in'.$path);$raw='';
  try{
   curl_setopt_array($ch,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_PROXY=>'',CURLOPT_CONNECTTIMEOUT=>2,CURLOPT_TIMEOUT=>4,CURLOPT_USERAGENT=>'KrishiGo-APMC/1.0',CURLOPT_HTTPHEADER=>['Accept: text/html','Accept-Language: mr,en;q=0.9'],CURLOPT_WRITEFUNCTION=>static function($c,$part)use(&$raw){if(strlen($raw)+strlen($part)>2097152)return 0;$raw.=$part;return strlen($part);}]);
   $ok=curl_exec($ch);$code=(int)curl_getinfo($ch,CURLINFO_HTTP_CODE);
   if(in_array($code,[404,410],true))return '';
   if($ok===false||$code!==200)throw new \RuntimeException();return $raw;
  }finally{curl_close($ch);}
 }
 /** $fetch is an internal test seam only; no HTTP request can supply it. */
 public static function step(string $dir,?callable $fetch=null):string{
  if(realpath($dir)!==$dir||(fileperms($dir)&0077)!==0)return 'unavailable';
  $worker=$dir.'/sync-worker.lock';$lock=$dir.'/pune.lock';
  if(is_link($worker)||is_link($lock))return 'unavailable';
  $wf=fopen($worker,'c+');if(!$wf)return 'unavailable';
  try{
   if(!flock($wf,LOCK_EX|LOCK_NB))return 'busy';
   $fp=fopen($lock,'c+');if(!$fp)return 'unavailable';
   try{
    if(!flock($fp,LOCK_EX|LOCK_NB))return 'busy';
    if(!MarketFallback::due($dir,'pune',is_file($dir.'/pune.json')))return 'not_due';
    $stamp=static fn()=>gmdate('c');
    self::atomic($dir.'/sync-heartbeat.json',['schema'=>1,'heartbeat_at'=>$stamp(),'status'=>'running','trigger'=>'php','active_source'=>'pune']);
    try{
     $cfg=self::read(dirname(__DIR__,2).'/bin/native_market/config.json');$map=self::read(dirname(__DIR__,2).'/bin/native_market/commodity_map.json');
     $feeds=$cfg['markets'];if(!is_array($feeds)||count($feeds)!==19)throw new \RuntimeException();
     $cursor=$dir.'/pune-cursor.json';$pos=is_file($cursor)?(self::read($cursor)['next']??0):0;
     if(!is_int($pos)||$pos<0||$pos>=count($feeds))throw new \RuntimeException();
     $feed=$feeds[$pos];$slug=$feed['slug'];if(!preg_match('/^[a-z0-9-]+$/D',$slug))throw new \RuntimeException();
     self::atomic($cursor,['next'=>($pos+1)%count($feeds)]);
     $target=$dir.'/pune.json';$old=is_file($target)?self::snapshot($target):null;$rows=$old['records']??[];
     $prior=array_values(array_filter($rows,static fn($r)=>$r['feed']===$slug));
     $previous='';foreach($prior as $r)$previous=max($previous,$r['report_date']);
     $today=new \DateTimeImmutable('today',new \DateTimeZone('Asia/Kolkata'));$day=$today->format('Y-m-d');
     $get=$fetch??[self::class,'fetch'];
     $dates=[$day,$today->modify('-1 day')->format('Y-m-d'),$today->modify('-2 days')->format('Y-m-d')];
     $cached=[];$heading=null;
     try{
      $listing=$get('/bajarbhav/daily-bajarbhav-dates/'.$slug);
      preg_match_all('~/(?:view|download)-daily-bajarbhav/'.preg_quote($slug,'~').'/(\d{4}-\d{2}-\d{2})~',rawurldecode($listing),$matches);
      $dates=array_merge($dates,$matches[1]??[]);
      $heading=self::reportDate($listing,$day);
      if($heading!==null&&$heading>=$previous){$dates[]=$heading;$cached=self::parse($listing,$feed,$heading,$map);}
     }catch(\Throwable $e){}
     if($previous!=='')$dates[]=$previous;
     $dates=array_values(array_unique(array_filter($dates,static function($d)use($day,$previous){$v=\DateTimeImmutable::createFromFormat('!Y-m-d',$d);return $v&&$v->format('Y-m-d')===$d&&$d<=$day&&$d>=$previous;})));
     rsort($dates,SORT_STRING);$fresh=[];
     foreach(array_slice($dates,0,3) as $date){
      if($cached&&$date===$heading){$fresh=$cached;break;}
      try{$body=$get('/bajarbhav/view-daily-bajarbhav/'.$slug.'/'.$date);$actual=self::reportDate($body,$day);if($actual!==null&&$actual!==$date)continue;$fresh=self::parse($body,$feed,$date,$map);if($fresh)break;}catch(\Throwable $e){}
     }
     if(!$fresh&&$cached)$fresh=$cached;
     if(!$fresh)throw new \RuntimeException();
     $merged=array_merge(array_values(array_filter($rows,static fn($r)=>$r['feed']!==$slug)),$fresh);
     if(count($merged)>25000||(count($rows)>=100&&count($merged)*4<=count($rows)))throw new \RuntimeException();
     usort($merged,static function($a,$b){foreach(['market_id','feed','commodity','unit'] as $k){$c=strcmp($a[$k],$b[$k]);if($c!==0)return $c;}return 0;});
     $sha=self::digest($merged);$result='unchanged';
     if(($old['sha256']??null)!==$sha){
      $doc=['schema'=>1,'partition'=>'pune','sha256'=>$sha,'imported_at'=>$stamp(),'records'=>$merged];
      $history=$dir.'/history';if(!is_dir($history)&&!mkdir($history,0700))throw new \RuntimeException();
      if(is_link($history)||realpath($history)!==$history)throw new \RuntimeException();
      $arc=$history.'/pune-'.$sha.'.json';if(!is_file($arc))self::atomic($arc,$doc);else self::snapshot($arc);
      self::atomic($target,$doc);$result='imported';
     }
     self::atomic($dir.'/pune.status.json',['status'=>$result,'attempted_at'=>$stamp(),'count'=>count($merged),'trigger'=>'php']);
     self::atomic($dir.'/sync-heartbeat.json',['schema'=>1,'heartbeat_at'=>$stamp(),'status'=>'healthy','trigger'=>'php','results'=>['pune'=>$result]]);
     $marker=$dir.'/pune.refresh-request';if(!is_link($marker)&&is_file($marker))unlink($marker);
     return $result;
    }catch(\Throwable $e){
     self::atomic($dir.'/pune.status.json',['status'=>'failed','attempted_at'=>$stamp(),'trigger'=>'php']);
     self::atomic($dir.'/sync-heartbeat.json',['schema'=>1,'heartbeat_at'=>$stamp(),'status'=>'degraded','trigger'=>'php','results'=>['pune'=>'failed']]);
     return 'failed';
    }
   }finally{fclose($fp);}
  }finally{fclose($wf);}
 }
}
