<?php
declare(strict_types=1);
require __DIR__.'/../src/Core.php';
require __DIR__.'/../src/Json/Store.php';
function check(bool $ok,string $message):void{if(!$ok)throw new RuntimeException($message);}
$dir=sys_get_temp_dir().'/kg-foundation-'.bin2hex(random_bytes(8));mkdir($dir,0700);
$public=$dir.'/public';mkdir($public,0700);$_SERVER['DOCUMENT_ROOT']=$public;
try {
 $store=new \KrishiGo\Json\Store($dir);
 $r=$store->create('farm-fields','farmer-one',['name'=>'plot','revision'=>1,'status'=>'active'],'test-key-foundations');
 $id=$r['item']['id'];
 check(count($store->records('farm-fields','farmer-two')['items'])===0,'owner isolation');
 try{$store->updateOwned('farm-fields',$id,'farmer-two',1,['name'=>'wrong']);throw new LogicException('cross-owner update');}catch(RuntimeException $e){check($e->getMessage()==='RECORD_NOT_FOUND','owner error');}
 $changed=$store->updateOwned('farm-fields',$id,'farmer-one',1,['name'=>'updated','status'=>'active']);
 check($changed['fields']['revision']===2,'revision');
 try{$store->updateOwned('farm-fields',$id,'farmer-one',1,['name'=>'stale']);throw new LogicException('stale update');}catch(RuntimeException $e){check($e->getMessage()==='REVISION_CONFLICT','revision error');}
 $state=$dir.'/workflow-farm-fields-state.json';$journal=$dir.'/workflow-farm-fields-journal.json';
 copy($state,$journal);file_put_contents($state,'broken');
 $recovered=$store->records('farm-fields','farmer-one');
 check($recovered['recovered']&&$recovered['items'][0]['fields']['name']==='updated'&&!file_exists($journal),'journal recovery');
 $accounts=$dir.'/accounts.json';$hash=password_hash('temporary-test-password',PASSWORD_DEFAULT);
 file_put_contents($accounts,json_encode(['schema'=>1,'accounts'=>[['username'=>'farmer-one','password_hash'=>$hash,'role'=>'farmer','active'=>true],['username'=>'buyer-two','password_hash'=>$hash,'role'=>'buyer','active'=>false]]]));chmod($accounts,0600);
 putenv('KRISHIGO_STAGE_AUTH=enabled');putenv('KRISHIGO_STAGE_ACCOUNTS_FILE='.$accounts);
 check(kg_stage_auth_enabled(),'roster auth enabled');
 check(kg_stage_account('farmer-one')['active']&&kg_stage_account('buyer-two')['active']===false,'account states');
 check(kg_stage_account('unknown')===null,'unknown account');
 check(chmod($accounts,0644),'set insecure test permissions');
 check(!kg_stage_auth_enabled(),'permissions fail closed');
 check(kg_stage_account('farmer-one')===null,'insecure roster cannot authenticate');
 check(chmod($accounts,0600),'restore private test permissions');
 check(kg_stage_auth_enabled(),'private roster accepted after permission recovery');
 check(kg_stage_account('farmer-one')['active'],'valid account remains available');
 echo "JSON foundations tests passed\n";
}finally{foreach(glob($dir.'/*') as $file){if(is_dir($file))rmdir($file);else unlink($file);}rmdir($dir);}
