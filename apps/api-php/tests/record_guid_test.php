<?php
declare(strict_types=1);
require_once __DIR__.'/../src/Core.php';
require_once __DIR__.'/../src/Json/Store.php';
use KrishiGo\Json\Store;
use KrishiGo\Json\RecordGuid;
function check(bool $ok,string $msg):void{if(!$ok)throw new RuntimeException($msg);}
$dir=sys_get_temp_dir().'/kg-guid-'.bin2hex(random_bytes(8));mkdir($dir,0700);
try{
 $store=new Store($dir);
 $a=$store->create('farm-fields','one',['name'=>'legacy','revision'=>1],'legacy-key-0000001')['item'];
 check(RecordGuid::valid($a['guid']),'new UUID');
 // Simulate previous schema by removing UUID from both durable copies.
 foreach(['state','last-good'] as $kind){
  $file=$dir.'/workflow-farm-fields-'.$kind.'.json';
  $doc=json_decode(file_get_contents($file),true,32,JSON_THROW_ON_ERROR);
  unset($doc['records'][0]['guid']);file_put_contents($file,json_encode($doc,JSON_THROW_ON_ERROR));
 }
 $m=$store->ownerPage('farm-fields','one',1,30)['items'][0];
 check(RecordGuid::valid($m['guid']),'legacy migration');
 check($store->owned('farm-fields',$m['guid'],'one')['id']===$a['id'],'same legacy identity');
 check($store->owned('farm-fields',$m['guid'],'one')['guid']===$m['guid'],'stable UUID');
 try{$store->owned('farm-fields',$m['guid'],'two');throw new LogicException('cross owner');}catch(RuntimeException $e){check($e->getMessage()==='RECORD_NOT_FOUND','owner denial');}
 $b=$store->updateOwned('farm-fields',$m['guid'],'one',1,['name'=>'new','status'=>'active']);
 check($b['guid']===$m['guid'],'update preserves UUID');
 check(RecordGuid::route('123')===123,'legacy route');
 putenv('KRISHIGO_GUID_ONLY=enabled');
 try{RecordGuid::route('123');throw new LogicException('legacy allowed');}catch(RuntimeException $e){check($e->getMessage()==='RECORD_NOT_FOUND','strict mode');}
 check(RecordGuid::route($m['guid'])===$m['guid'],'strict UUID route');
 $other=$store->create('farm-fields','one',['name'=>'second'],'other-key-0000001')['item'];
 check($other['guid']!==$m['guid'],'unique record');
 echo "GUID migration and ownership checks passed\n";
}finally{putenv('KRISHIGO_GUID_ONLY');foreach(glob($dir.'/*') as $f)unlink($f);rmdir($dir);}
