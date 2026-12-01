<?php
declare(strict_types=1);
namespace KrishiGo\Json;
final class CommodityData {
 public static function dispatch(string $method,string $path):never {
  $publicRegistry=\kg_connected_release()&&$method==='GET'&&$path==='/api/v1/staging/commodities/registry';
  $publicRead=\kg_connected_release()&&\kg_env('KRISHIGO_PUBLIC_LICENSED_MARKETS')==='enabled'&&$method==='GET';
  if(!$publicRegistry){
   if(\kg_env('KRISHIGO_MARKET_IMPORT')!=='enabled')\kg_json(404,['error'=>'market_import_disabled']);
   if(!$publicRead){
    if(!\kg_stage_auth_enabled()||\kg_env('KRISHIGO_JSON_WORKFLOWS')!=='enabled')\kg_json(503,['error'=>'protected_runtime_required']);
    \kg_require_roles(['farmer','buyer','fpo','editor','admin']);
   }
  }
  if($method!=='GET')\kg_json(405,['error'=>'method_not_allowed']);
  try{
   $registry=self::read(dirname(__DIR__,2).'/fixtures/commodity-exchanges.json');
   if($path==='/api/v1/staging/commodities/registry')\kg_json(200,$registry);
   if($path!=='/api/v1/staging/commodities/rates')\kg_json(404,['error'=>'not_found']);
   $exchange=$_GET['exchange']??'';$date=$_GET['date']??'latest';$offset=$_GET['offset']??'0';$commodity=$_GET['commodity']??'';
   if(!is_string($exchange)||!in_array($exchange,array_column($registry['exchanges'],'id'),true)
      ||!is_string($date)||($date!=='latest'&&!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$date))
      ||!is_string($offset)||!preg_match('/^\d{1,5}$/D',$offset)
      ||!is_string($commodity)||($commodity!==''&&!in_array($commodity,array_column($registry['commodities'],'id'),true)))\kg_json(422,['error'=>'invalid_query']);
   if($date!=='latest'&&!(($d=\DateTimeImmutable::createFromFormat('!Y-m-d',$date))&&$d->format('Y-m-d')===$date))\kg_json(422,['error'=>'invalid_date']);
   $dir=realpath(\kg_env('KRISHIGO_MARKET_DATA_DIR'));
   $public=realpath((string)($_SERVER['DOCUMENT_ROOT']??''));
   $configured=realpath(\kg_env('KRISHIGO_PUBLIC_ROOT'));
   if($dir===false||$public===false||$configured===false||!is_dir($dir)||($publicRead&&(fileperms($dir)&0077)!==0))throw new \RuntimeException();
   foreach([$public,$configured] as $web)if($dir===$web||str_starts_with($dir,$web.DIRECTORY_SEPARATOR)||str_starts_with($web,$dir.DIRECTORY_SEPARATOR))throw new \RuntimeException();
   $guard=new \KrishiGo\Modules\Registry(dirname(__DIR__,2).'/fixtures/module-registry.json',\kg_env('KRISHIGO_JSON_STORE_DIR'));
   foreach($guard->snapshot()['modules'] as $row)if($row['id']===1&&!$row['enabled'])\kg_json(404,['error'=>'module_disabled']);
   $file=$dir.'/exchange-'.$exchange.'-'.$date.'.json';
   if(!is_file($file))\kg_json(200,['status'=>'awaiting_import','count'=>0,'items'=>[],'live_quote'=>false]);
   $doc=self::read($file);
   if(($doc['schema']??null)!==1||($doc['exchange']??null)!==$exchange||!is_array($doc['records']??null)||!is_string($doc['trade_date']??null)||($date!=='latest'&&$doc['trade_date']!==$date))throw new \RuntimeException();
   if($publicRead&&(!is_string($doc['provenance']['rights_reference']??null)||trim($doc['provenance']['rights_reference'])===''))\kg_json(503,['error'=>'licensed_market_not_configured']);
   $rows=$doc['records'];
   if($commodity!=='')$rows=array_values(array_filter($rows,fn($row)=>($row['commodity']??null)===$commodity));
   $day=new \DateTimeImmutable($doc['trade_date'],new \DateTimeZone('Asia/Kolkata'));
   $today=new \DateTimeImmutable('today',new \DateTimeZone('Asia/Kolkata'));
   if($day>$today||$day->format('Y-m-d')!==$doc['trade_date'])throw new \RuntimeException();
   \kg_json(200,['status'=>'published_eod','count'=>count($rows),'items'=>array_map(static fn($row)=>array_intersect_key($row,array_flip(['commodity','symbol','contract_id','expiry','currency','quote_unit','open','high','low','close','settlement','volume','open_interest'])),array_slice($rows,(int)$offset,50)),'trade_date'=>$doc['trade_date'],'report_age_days'=>(int)$day->diff($today)->days,'source_url'=>$doc['provenance']['source_url']??null,'live_quote'=>false]);
  }catch(\Throwable $e){\kg_json(503,['error'=>'commodity_data_unavailable']);}
 }
 private static function read(string $path):array {
  if(is_link($path))throw new \RuntimeException();
  $raw=file_get_contents($path,false,null,0,16777217);
  if($raw===false||strlen($raw)>16777216)throw new \RuntimeException();
  $doc=json_decode($raw,true,64,JSON_THROW_ON_ERROR);
  if(!is_array($doc))throw new \RuntimeException();
  return $doc;
 }
}
