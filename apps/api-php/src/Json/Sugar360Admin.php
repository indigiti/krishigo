<?php
declare(strict_types=1);
namespace KrishiGo\Json;

/** Admin-only inbox; Python cron performs the same reviewed imports as the CLI. */
final class Sugar360Admin {
 private const DATASETS=['ex-mill','wholesale','retail','spot','london','new-york','locations'];
 private static function reply(array $job):never{
  \kg_json(200,array_intersect_key($job,array_flip(['id','dataset','status','created_at','updated_at','result','error'])));
 }
 private static function save(string $file,array $doc):void{
  $tmp=tempnam(dirname($file),'.sugar-job-');if($tmp===false)throw new \RuntimeException();
  try{
   $raw=json_encode($doc,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
   if(strlen($raw)>2100000||!chmod($tmp,0600)||file_put_contents($tmp,$raw)!==strlen($raw)||!rename($tmp,$file))throw new \RuntimeException();
  }finally{if(is_file($tmp))unlink($tmp);}
 }
 public static function dispatch(string $method):never{
  if(!\kg_stage_auth_enabled()||\kg_env('KRISHIGO_JSON_WORKFLOWS')!=='enabled')\kg_json(503,['error'=>'protected_runtime_required']);
  \kg_require_roles(['admin']);
  if(!in_array($method,['GET','POST'],true))\kg_json(405,['error'=>'method_not_allowed']);
  $body=[];
  if($method==='POST'){\kg_check_csrf();$body=\kg_json_input(2100000);}
  $dataset=$method==='GET'?($_GET['dataset']??''):($body['dataset']??'');
  if(!in_array($dataset,self::DATASETS,true))\kg_json(422,['error'=>'invalid_dataset']);
  try{
   $root=realpath(\kg_env('KRISHIGO_MARKET_DATA_DIR'));$web=realpath((string)($_SERVER['DOCUMENT_ROOT']??''));$configured=realpath(\kg_env('KRISHIGO_PUBLIC_ROOT'));
   if($root===false||$web===false||$configured===false||!is_dir($root)||!is_writable($root)||(fileperms($root)&0077)!==0)throw new \RuntimeException();
   foreach([$web,$configured] as $p)if($root===$p||str_starts_with($root,$p.'/')||str_starts_with($p,$root.'/'))throw new \RuntimeException();
   $dir=$root.'/sugar360-inbox';
   if(is_link($dir)||(!is_dir($dir)&&!mkdir($dir,0700)&&!is_dir($dir))||realpath($dir)!==$dir||(fileperms($dir)&0077)!==0)throw new \RuntimeException();
   $file=$dir.'/'.$dataset.'.json';$lock=$dir.'/'.$dataset.'.lock';
   if(is_link($file)||is_link($lock))throw new \RuntimeException();
   $fp=fopen($lock,'c+');if(!$fp)throw new \RuntimeException();
   try{
    chmod($lock,0600);if(!flock($fp,LOCK_EX|LOCK_NB))\kg_json(409,['error'=>'import_busy']);
    $job=[];
    if(is_file($file)){
     $raw=file_get_contents($file,false,null,0,2100001);
     if(!is_string($raw)||strlen($raw)>2100000)throw new \RuntimeException();
     $job=json_decode($raw,true,12,JSON_THROW_ON_ERROR);
     if(!is_array($job)||($job['dataset']??null)!==$dataset)throw new \RuntimeException();
    }
    if($method==='GET')self::reply($job?:['dataset'=>$dataset,'status'=>'empty']);
    $action=$body['action']??'';
    if($action==='preview'){
     if(in_array($job['status']??'',['queued_preview','queued_approval'],true))\kg_json(409,['error'=>'import_busy']);
     $text=$body['text']??null;$unit=$body['unit']??null;$tax=$body['tax']??null;$date=$body['quote_date']??null;$public=$body['public']??false;
     if(!is_string($text)||trim($text)===''||strlen($text)>1000000||!is_bool($public))\kg_json(422,['error'=>'invalid_import_input']);
     if($dataset!=='locations'){
      if(!is_string($unit)||!in_array($unit,['kg','quintal','tonne','50kg','USD/tonne','US-cent/lb'],true)||!is_string($tax)||!in_array($tax,['inclusive','exclusive','unknown','not-applicable'],true)||!is_string($date)||($date!==''&&!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$date)))\kg_json(422,['error'=>'invalid_metadata']);
      if(trim(\kg_env('KRISHIGO_SUGAR360_RIGHTS_REFERENCE'))==='')\kg_json(422,['error'=>'sugar_rights_not_configured']);
     }else{$unit='';$tax='';$date='';$public=false;}
     $job=['id'=>bin2hex(random_bytes(16)),'dataset'=>$dataset,'status'=>'queued_preview','text'=>$text,'unit'=>$unit,'tax'=>$tax,'quote_date'=>$date,'public'=>$public,'created_at'=>gmdate('c'),'updated_at'=>gmdate('c')];
    }elseif($action==='approve'){
     if(($job['status']??'')!=='previewed'||!is_string($body['id']??null)||!hash_equals($job['id'],$body['id'])||!is_string($body['sha256']??null)||!hash_equals((string)($job['result']['sha256']??''),$body['sha256']))\kg_json(409,['error'=>'preview_changed']);
     $job['status']='queued_approval';$job['updated_at']=gmdate('c');
    }elseif($action==='cancel'){
     if(!is_string($body['id']??null)||!hash_equals((string)($job['id']??''),$body['id']))\kg_json(409,['error'=>'preview_changed']);
     $job=['id'=>$job['id'],'dataset'=>$dataset,'status'=>'cancelled','created_at'=>$job['created_at'],'updated_at'=>gmdate('c')];
    }else \kg_json(422,['error'=>'invalid_action']);
    self::save($file,$job);self::reply($job);
   }finally{flock($fp,LOCK_UN);fclose($fp);}
  }catch(\Throwable $e){\kg_json(503,['error'=>'sugar_import_inbox_unavailable']);}
 }
}
