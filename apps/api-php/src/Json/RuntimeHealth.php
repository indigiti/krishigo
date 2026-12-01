<?php
declare(strict_types=1);
namespace KrishiGo\Json;
require_once dirname(__DIR__).'/Modules/Registry.php';
/** Public readiness is boolean only; never exposes paths, settings or account details. */
final class RuntimeHealth {
 public static function ready():bool{
  try{
   if(\kg_env('KRISHIGO_API_MODE')!=='staging'||\kg_env('KRISHIGO_JSON_WORKFLOWS')!=='enabled'||!\kg_stage_auth_enabled())return false;
   $path=\kg_env('KRISHIGO_JSON_STORE_DIR');$dir=realpath($path);$web=realpath((string)($_SERVER['DOCUMENT_ROOT']??''));
   if($dir===false||$web===false||is_link($path)||!is_dir($dir)||!is_readable($dir)||!is_writable($dir)||($dir===$web)||str_starts_with($dir,$web.DIRECTORY_SEPARATOR)||str_starts_with($web,$dir.DIRECTORY_SEPARATOR))return false;
   $registry=new \KrishiGo\Modules\Registry(dirname(__DIR__,2).'/fixtures/module-registry.json',$dir);
   return ($registry->snapshot()['configured']??false)===true;
  }catch(\Throwable $e){return false;}
 }
}
