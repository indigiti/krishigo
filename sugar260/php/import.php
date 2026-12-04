<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require_once __DIR__.'/store.php';
try{
 if($argc<2||$argc>3)throw new RuntimeException('Usage: php import.php /private/review.json [APPROVAL_SHA256]');
 $doc=sugar260_read($argv[1]);$raw=json_encode($doc,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);if(strlen($raw)>SUGAR260_MAX)throw new RuntimeException('oversized_dataset');
 $sha=hash('sha256',$raw);
 if($argc===2){echo json_encode(['status'=>'preview','count'=>count($doc['records']),'sha256'=>$sha]).PHP_EOL;exit;}
 if(!hash_equals($sha,$argv[2])||getenv('SUGAR260_PUBLIC_READ')!=='enabled'||trim((string)getenv('SUGAR260_RIGHTS_REFERENCE'))==='')throw new RuntimeException('approval_or_rights_missing');
 $root=realpath((string)getenv('KRISHIGO_PRIVATE_APP_ROOT'));$web=realpath((string)getenv('SUGAR260_DOCUMENT_ROOT'));
 $dir=realpath(__DIR__.'/../data');
 if($root===false||$web===false||$dir===false||$dir!==$root.'/sugar260/data'||$root===$web||str_starts_with($root,$web.'/')||str_starts_with($web,$root.'/')||(fileperms($dir)&0077)!==0)throw new RuntimeException('private_store_required');
 $lock=$dir.'/publish.lock';$target=$dir.'/published.json';
 if(is_link($lock)||is_link($target))throw new RuntimeException('unsafe_path');
 $fp=fopen($lock,'c+');if(!$fp||!flock($fp,LOCK_EX|LOCK_NB))throw new RuntimeException('import_busy');
 chmod($lock,0600);$tmp=tempnam($dir,'.sugar260-');
 try{if($tmp===false||!chmod($tmp,0600)||file_put_contents($tmp,$raw)!==strlen($raw)||!rename($tmp,$target))throw new RuntimeException('write_failed');}
 finally{if(is_string($tmp)&&is_file($tmp))unlink($tmp);flock($fp,LOCK_UN);fclose($fp);}
 echo json_encode(['status'=>'imported','count'=>count($doc['records']),'sha256'=>$sha]).PHP_EOL;
}catch(Throwable $e){fwrite(STDERR,"Import rejected. Check data, approval and private storage configuration.\n");exit(1);}
