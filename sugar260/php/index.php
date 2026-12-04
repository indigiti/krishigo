<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow');
function fail(int $status,string $code):never{http_response_code($status);echo json_encode(['error'=>$code]);exit;}
if(($_SERVER['REQUEST_METHOD']??'')!=='GET')fail(405,'method_not_allowed');
// Explicit opt-in only when the operator has publication rights. Local file review needs no server access.
if(getenv('SUGAR260_PUBLIC_READ')!=='enabled'||trim((string)getenv('SUGAR260_RIGHTS_REFERENCE'))==='')fail(403,'publication_not_configured');
try{
 $env=getenv('KRISHIGO_PRIVATE_APP_ROOT');$root=is_string($env)&&$env!==''?realpath($env):false;$web=realpath((string)($_SERVER['DOCUMENT_ROOT']??''));
 if($root===false||$web===false||$root===$web||str_starts_with($root,$web.'/')||str_starts_with($web,$root.'/'))fail(503,'private_store_unavailable');
 $app=$root.'/sugar260';$dir=$app.'/data';$store=$app.'/php/store.php';
 if(realpath($dir)!==$dir||realpath($store)!==$store||(fileperms($dir)&0077)!==0)fail(503,'private_store_unavailable');
 require_once $store;
 $doc=sugar260_read($dir.'/published.json');
 echo json_encode($doc,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
}catch(Throwable $e){fail(503,'dataset_unavailable');}
