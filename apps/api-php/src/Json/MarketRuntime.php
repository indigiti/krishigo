<?php
declare(strict_types=1);
namespace KrishiGo\Json;
/** Independent read-only market runtime. Never activates account or mutation APIs. */
final class MarketRuntime {
 public static function safeDir(string $path):bool {
  clearstatcache(true,$path);
  return !is_link($path)&&is_dir($path)&&realpath($path)===$path&&(fileperms($path)&0077)===0&&is_readable($path)&&is_writable($path);
 }
 public static function configure(string $root,string $public,bool $create):bool {
  if(!function_exists('putenv')||realpath($root)!==$root||realpath($public)!==$public||$root===$public||str_starts_with($root,$public.DIRECTORY_SEPARATOR)||str_starts_with($public,$root.DIRECTORY_SEPARATOR))return false;
  if(!is_file($root.'/api-service/bin/market_sync.py')||realpath($root.'/api-service')!==$root.'/api-service')return false;
  $explicit=getenv('KRISHIGO_MARKET_DATA_DIR');
  if(is_string($explicit)&&$explicit!==''){$dir=realpath($explicit);if($dir!==$explicit)return false;}
  else{
   $independent=$root.'/market-state';$legacy=$root.'/host-state/markets';
   // Once independent storage exists it remains authoritative after account provisioning.
   if(is_link($independent)||is_link($root.'/host-state')||is_link($legacy))return false;
   $dir=is_dir($independent)?$independent:(is_dir($legacy)?$legacy:$independent);
   if(!is_dir($dir)&&$create&&getenv('KRISHIGO_PUBLIC_MARKETS')!=='disabled'&&getenv('KRISHIGO_MARKET_IMPORT')!=='disabled'){
    @mkdir($dir,0700);
   }
  }
  if(!is_string($dir)||$dir===$public||str_starts_with($dir,$public.DIRECTORY_SEPARATOR)||str_starts_with($public,$dir.DIRECTORY_SEPARATOR)||!self::safeDir($dir))return false;
  foreach(['KRISHIGO_MARKET_DATA_DIR'=>$dir,'KRISHIGO_PUBLIC_ROOT'=>$public,'KRISHIGO_MARKET_IMPORT'=>'enabled','KRISHIGO_MARKET_SYNC'=>'enabled','KRISHIGO_PUBLIC_MARKETS'=>'enabled','KRISHIGO_VISITOR_SYNC'=>'enabled','KRISHIGO_PHP_MARKET_FALLBACK'=>'enabled'] as $k=>$v)if(getenv($k)===false)putenv($k.'='.$v);
  return true;
 }
}
