<?php
declare(strict_types=1);
namespace KrishiGo\Json;
require_once dirname(__DIR__).'/Modules/Registry.php';
/** Read-only public projection of operator-authorized resource snapshots. */
final class ResourceCatalog {
 public static function dispatch(string $method,string $path):never{
  if($method!=='GET')\kg_json(405,['error'=>'method_not_allowed']);
  if(!\kg_connected_release()||\kg_env('KRISHIGO_JSON_WORKFLOWS')!=='enabled'||$path!=='/api/v1/resources')\kg_json(404,['error'=>'not_found']);
  $module=$_GET['module']??'';$q=$_GET['q']??'';
  if(!is_string($module)||!preg_match('/^(?:[1-9]|1[0-9]|2[0-5])$/D',$module)||!is_string($q)||strlen($q)>100)\kg_json(422,['error'=>'invalid_query']);
  try{
   $dir=realpath(\kg_env('KRISHIGO_JSON_STORE_DIR'));$web=realpath((string)($_SERVER['DOCUMENT_ROOT']??''));
   if($dir===false||$web===false||$dir===$web||str_starts_with($dir,$web.DIRECTORY_SEPARATOR)||str_starts_with($web,$dir.DIRECTORY_SEPARATOR))throw new \RuntimeException();
   $reg=new \KrishiGo\Modules\Registry(dirname(__DIR__,2).'/fixtures/module-registry.json',$dir);
   if(!(array_column($reg->snapshot()['modules'],'enabled','id')[(int)$module]??false))\kg_json(404,['error'=>'module_disabled']);
   $catalog=json_decode((string)file_get_contents(dirname(__DIR__,2).'/fixtures/official-sources.json'),true,32,JSON_THROW_ON_ERROR);$items=[];
   foreach($catalog['sources'] as $s){
    if(!in_array((int)$module,$s['modules'],true))continue;
    $file=$dir.'/resource-'.$s['id'].'.json';
    if(!file_exists($file))continue;
    if(is_link($file)||!is_file($file)||(fileperms($file)&0077)!==0||filesize($file)>2000000)throw new \RuntimeException();
    $d=json_decode((string)file_get_contents($file),true,32,JSON_THROW_ON_ERROR);
    if(($d['schema']??null)!==1||($d['public_redistribution_authorized']??null)!==true||($d['source_id']??null)!==$s['id']||empty($d['rights_reference'])||empty($d['reviewed_by'])||!is_array($d['records']??null)||count($d['records'])>500)throw new \RuntimeException();
    foreach($d['records'] as $r){
     if(!is_array($r)||!is_array($r['modules']??null)||!in_array((int)$module,$r['modules'],true))continue;
     foreach(['guid','title','summary','url','source_date'] as $k)if(!is_string($r[$k]??null)||strlen($r[$k])>700)throw new \RuntimeException();
     $p=parse_url($r['url']);$host=parse_url($s['url'],PHP_URL_HOST);
     if(!is_array($p)||($p['scheme']??'')!=='https'||($p['host']??'')!==$host||($p['port']??443)!==443||isset($p['user'])||isset($p['pass'])||isset($p['fragment']))throw new \RuntimeException();
     if($q!==''&&stripos($r['title'].' '.$r['summary'],$q)===false)continue;
     $items[]=array_intersect_key($r,array_flip(['guid','title','summary','url','source_date']))+['source'=>$s['title'],'imported_at'=>$d['imported_at']];
    }
   }
   usort($items,static fn($a,$b)=>strcmp($b['source_date'],$a['source_date']));
   \kg_json(200,['items'=>array_slice($items,0,50),'total'=>count($items),'status'=>count($items)?'published_resources':'awaiting_authorized_import']);
  }catch(\Throwable $e){\kg_json(503,['error'=>'resources_unavailable']);}
 }
}
