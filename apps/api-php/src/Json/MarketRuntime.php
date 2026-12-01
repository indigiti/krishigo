<?php
declare(strict_types=1);
namespace KrishiGo\Json;
/** Independent read-only market runtime. Never activates account or mutation APIs. */
final class MarketRuntime {
 private static string $failure='not_initialized';
 public static function failure():string{return self::$failure;}
 private static function fail(string $code):bool{self::$failure=$code;return false;}
 public static function safeDir(string $path):bool {
  clearstatcache(true,$path);
  return !is_link($path)&&is_dir($path)&&realpath($path)===$path&&(fileperms($path)&0077)===0&&is_readable($path)&&is_writable($path);
 }
 public static function configure(string $root,string $public,bool $create):bool {
  if(!function_exists('putenv'))return self::fail('environment_write_unavailable');
  if(realpath($root)!==$root||realpath($public)!==$public||$root===$public||str_starts_with($root,$public.DIRECTORY_SEPARATOR)||str_starts_with($public,$root.DIRECTORY_SEPARATOR))return self::fail('private_root_invalid');
  if(!is_file($root.'/api-service/bin/market_sync.py')||realpath($root.'/api-service')!==$root.'/api-service')return self::fail('collector_payload_missing');
  $explicit=getenv('KRISHIGO_MARKET_DATA_DIR');
  if(is_string($explicit)&&$explicit!==''){$dir=realpath($explicit);if($dir!==$explicit)return self::fail('configured_storage_path_invalid');}
  else{
   $independent=$root.'/market-state';$legacy=$root.'/host-state/markets';
   // Once independent storage exists it remains authoritative after account provisioning.
   if(is_link($independent)||is_link($root.'/host-state')||is_link($legacy))return self::fail('unsafe_storage_link');
   $dir=is_dir($independent)?$independent:(is_dir($legacy)?$legacy:$independent);
   if(!is_dir($dir)&&$create&&getenv('KRISHIGO_PUBLIC_MARKETS')!=='disabled'&&getenv('KRISHIGO_MARKET_IMPORT')!=='disabled'){
    @mkdir($dir,0700);
   }
  }
  if(!is_string($dir)||$dir===$public||str_starts_with($dir,$public.DIRECTORY_SEPARATOR)||str_starts_with($public,$dir.DIRECTORY_SEPARATOR) )return self::fail('storage_outside_private_boundary');
  if(!is_dir($dir))return self::fail('storage_missing_or_creation_denied');
  if(!self::safeDir($dir))return self::fail('storage_permissions_or_ownership');
  foreach(['KRISHIGO_MARKET_DATA_DIR'=>$dir,'KRISHIGO_PUBLIC_ROOT'=>$public,'KRISHIGO_MARKET_IMPORT'=>'enabled','KRISHIGO_MARKET_SYNC'=>'enabled','KRISHIGO_PUBLIC_MARKETS'=>'enabled','KRISHIGO_VISITOR_SYNC'=>'enabled','KRISHIGO_PHP_MARKET_FALLBACK'=>'enabled'] as $k=>$v)if(getenv($k)===false&&!putenv($k.'='.$v))return self::fail('environment_write_failed');
  self::$failure='';return true;
 }
}
