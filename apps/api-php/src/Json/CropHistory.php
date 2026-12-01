<?php
declare(strict_types=1);
namespace KrishiGo\Json;
require_once __DIR__.'/AccountApi.php';
require_once dirname(__DIR__).'/Modules/Registry.php';

/** Observed physical-market history from the existing importer, not synthetic backfill. */
final class CropHistory {
 private const KEYS=['source','market_id','feed','commodity','commodity_mr','variety','grade','unit','currency','price_type'];
 private static function fail(int $code,string $error):never{\kg_json($code,['error'=>$error]);}
 private static function read(string $file,string $partition):array{
  if(is_link($file)||!is_file($file)||filesize($file)>16777216)throw new \RuntimeException();
  $raw=file_get_contents($file,false,null,0,16777217);
  if(!is_string($raw)||strlen($raw)>16777216)throw new \RuntimeException();
  $doc=json_decode($raw,true,32,JSON_THROW_ON_ERROR);
  if(!is_array($doc)||($doc['schema']??null)!==1||($doc['partition']??null)!==$partition||!is_string($doc['imported_at']??null)||!is_array($doc['records']??null)||!array_is_list($doc['records'])||!is_string($doc['sha256']??null)||!preg_match('/^[a-f0-9]{64}$/D',$doc['sha256']))throw new \RuntimeException();
  return $doc;
 }
 private static function identity(array $r):array{
  $out=[];
  foreach(self::KEYS as $k){
   $v=$r[$k]??'';if(!is_string($v)||strlen($v)>300)throw new \RuntimeException();$out[$k]=$v;
  }
  foreach(['source','market_id','feed','commodity','unit','currency','price_type'] as $k)if($out[$k]==='')throw new \RuntimeException();
  if($out['currency']!=='INR'||!in_array($out['price_type'],['average','modal'],true))throw new \RuntimeException();
  return $out;
 }
 private static function series(array $r):string{return hash('sha256',json_encode(self::identity($r),JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE));}
 private static function date(string $date):\DateTimeImmutable{
  $d=\DateTimeImmutable::createFromFormat('!Y-m-d',$date,new \DateTimeZone('Asia/Kolkata'));
  if(!$d||$d->format('Y-m-d')!==$date)throw new \RuntimeException();return $d;
 }
 public static function dispatch(string $method,string $path):never{
  if(\kg_env('KRISHIGO_API_MODE')!=='staging'||\kg_env('KRISHIGO_JSON_WORKFLOWS')!=='enabled'||\kg_env('KRISHIGO_MARKET_IMPORT')!=='enabled')self::fail(503,'market_import_not_enabled');
  $user=\kg_connected_release()?\kg_identity():\kg_require_roles(['farmer','buyer','fpo','editor','admin']);
  if($method!=='GET')self::fail(405,'method_not_allowed');
  $partition=$_GET['partition']??'pune';
  if(!is_string($partition)||!preg_match('/^(pune|agmarknet-[a-z0-9-]{1,100})$/D',$partition))self::fail(422,'invalid_partition');
  try{
   $dir=realpath(\kg_env('KRISHIGO_MARKET_DATA_DIR'));$public=realpath((string)($_SERVER['DOCUMENT_ROOT']??''));$configured=realpath(\kg_env('KRISHIGO_PUBLIC_ROOT'));
   if($dir===false||$public===false||$configured===false||!is_dir($dir))throw new \RuntimeException();
   foreach([$public,$configured] as $web)if($dir===$web||str_starts_with($dir,$web.DIRECTORY_SEPARATOR)||str_starts_with($web,$dir.DIRECTORY_SEPARATOR))throw new \RuntimeException();
   $reg=new \KrishiGo\Modules\Registry(dirname(__DIR__,2).'/fixtures/module-registry.json',\kg_env('KRISHIGO_JSON_STORE_DIR'));
   $snap=$reg->snapshot();if(!$snap['configured'])self::fail(503,'module_store_required');
   $enabled=array_column($snap['modules'],'enabled','id');if(!($enabled[1]??false)||!($enabled[20]??false))self::fail(404,'module_disabled');
   AccountApi::rate('crop-history',$user['name']??'public-history',60,900);
   $file=$dir.'/'.$partition.'.json';
   if(!is_file($file))\kg_json(200,['status'=>'awaiting_import','items'=>[],'total'=>0,'scan_limited'=>false]);
   $current=self::read($file,$partition);
   if($path==='/api/v1/crop-history/series'){
    $q=$_GET['q']??'';$page=$_GET['page']??'1';
    if(!is_string($q)||strlen($q)>100||!is_string($page)||!preg_match('/^[1-9][0-9]{0,3}$/D',$page))self::fail(422,'invalid_query');
    $items=[];
    foreach($current['records'] as $r){
     if(!is_array($r))throw new \RuntimeException();
     $identity=self::identity($r);
     if($q!==''&&stripos(implode(' ',$identity).' '.($r['market']??''),$q)===false)continue;
     $id=self::series($r);$items[$id]=['id'=>$id,'market'=>$r['market']??$identity['market_id']]+$identity;
    }
    $items=array_values($items);usort($items,fn($a,$b)=>strcmp($a['commodity'].' '.$a['market'].' '.$a['variety'],$b['commodity'].' '.$b['market'].' '.$b['variety']));
    \kg_json(200,['status'=>'published_snapshot','items'=>array_slice($items,((int)$page-1)*50,50),'total'=>count($items),'page'=>(int)$page,'limit'=>50]);
   }
   if($path!=='/api/v1/crop-history/rates')self::fail(404,'not_found');
   $series=$_GET['series']??'';$days=$_GET['days']??'30';
   if(!is_string($series)||!preg_match('/^[a-f0-9]{64}$/D',$series)||!in_array($days,['7','30','90'],true))self::fail(422,'invalid_query');
   $identity=null;foreach($current['records'] as $r)if(self::series($r)===$series){$identity=self::identity($r)+['market'=>$r['market']??''];break;}
   if($identity===null)self::fail(404,'series_not_found');
   $today=new \DateTimeImmutable('today',new \DateTimeZone('Asia/Kolkata'));$start=$today->modify('-'.((int)$days-1).' days')->format('Y-m-d');
   $end=$today->format('Y-m-d');$points=[];$conflicts=[];$scanned=0;$bytes=0;$limited=false;
   $collect=function(array $doc)use(&$points,&$conflicts,$series,$start,$end){
    foreach($doc['records'] as $r){
     if(!is_array($r)||self::series($r)!==$series)continue;
     $date=$r['report_date']??null;if(!is_string($date))throw new \RuntimeException();self::date($date);
     if($date<$start||$date>$end)continue;
     foreach(['price','min','max'] as $k)if(!is_int($r[$k]??null)&&!is_float($r[$k]??null)||!is_finite((float)$r[$k])||$r[$k]<0)throw new \RuntimeException();
     if($r['min']>$r['price']||$r['price']>$r['max'])throw new \RuntimeException();
     $row=['date'=>$date,'price'=>$r['price'],'min'=>$r['min'],'max'=>$r['max'],'imported_at'=>$doc['imported_at']];
     if(isset($points[$date])&&($points[$date]['price']!==$row['price']||$points[$date]['min']!==$row['min']||$points[$date]['max']!==$row['max']))$conflicts[$date]=true;
     // Keep latest imported correction, never average conflicting reports.
     if(!isset($points[$date])||strcmp($row['imported_at'],$points[$date]['imported_at'])>0)$points[$date]=$row;
    }
   };
   $collect($current);$scanned=1;$bytes=filesize($file);
   $history=$dir.'/history';$files=[];
   if(is_link($history))throw new \RuntimeException();
   if(is_dir($history)){
    $seen=0;
    foreach(new \DirectoryIterator($history) as $entry){
     if($entry->isDot())continue;
     if(++$seen>5000){$limited=true;break;}
     $name=$entry->getFilename();
     if(!preg_match('/^'.preg_quote($partition,'/').'-[a-f0-9]{64}\.json$/D',$name))continue;
     if($entry->isLink()||!$entry->isFile())throw new \RuntimeException();
     $files[]=['file'=>$entry->getPathname(),'name'=>$name,'mtime'=>$entry->getMTime(),'size'=>$entry->getSize()];
    }
    usort($files,fn($a,$b)=>($b['mtime']<=>$a['mtime'])?:strcmp($a['name'],$b['name']));
    foreach($files as $entry){
     if($scanned>=30||$bytes+$entry['size']>67108864){$limited=true;break;}
     $doc=self::read($entry['file'],$partition);
     if($entry['name']!==$partition.'-'.$doc['sha256'].'.json')throw new \RuntimeException();
     $collect($doc);$scanned++;$bytes+=$entry['size'];
    }
   }
   ksort($points);
   foreach($points as $date=>&$p)$p['revised_report']=isset($conflicts[$date]);unset($p);
   \kg_json(200,['status'=>'observed_reports','series'=>$identity,'items'=>array_values($points),'total'=>count($points),'from'=>$start,'to'=>$end,'snapshots_read'=>$scanned,'scan_limited'=>$limited,'live_quote'=>false]);
  }catch(\Throwable $e){self::fail(503,'crop_history_unavailable');}
 }
}
