<?php
declare(strict_types=1);
namespace KrishiGo\Json;
require_once __DIR__.'/RecordGuid.php';
require_once __DIR__.'/AccountApi.php';

/** Owner-private file vault: no public serving, no inline executable content. */
final class MediaApi {
 private const MAX_FILE=5242880;
 private const MAX_TOTAL=52428800;
 private const TYPES=['image/png'=>'png','image/jpeg'=>'jpg','application/pdf'=>'pdf'];
 private static function fail(int $code,string $error):never{\kg_json($code,['error'=>$error]);}
 private static function manifest(string $file):array{
  if(is_link($file))throw new \RuntimeException();
  if(!is_file($file))return ['schema'=>1,'files'=>[]];
  $raw=file_get_contents($file,false,null,0,65537);
  if(!is_string($raw)||strlen($raw)>65536)throw new \RuntimeException();
  $data=json_decode($raw,true,12,JSON_THROW_ON_ERROR);
  if(!is_array($data)||($data['schema']??null)!==1||!is_array($data['files']??null)||count($data['files'])>30)throw new \RuntimeException();
  foreach($data['files'] as $id=>$row){
   if(!RecordGuid::valid($id)||!is_array($row)||($row['guid']??null)!==$id||
      !is_string($row['name']??null)||strlen($row['name'])>180||
      !isset(self::TYPES[$row['mime']??''])||!is_int($row['bytes']??null)||$row['bytes']<1||$row['bytes']>self::MAX_FILE||
      !is_string($row['created_at']??null)||!is_string($row['sha256']??null)||!preg_match('/^[a-f0-9]{64}$/D',$row['sha256']))throw new \RuntimeException();
  }
  return $data;
 }
 private static function save(string $file,array $doc):void{
  $tmp=tempnam(dirname($file),'.kg-media-');if($tmp===false)throw new \RuntimeException();
  try{
   $raw=json_encode($doc,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
   if(strlen($raw)>65536||!chmod($tmp,0600)||file_put_contents($tmp,$raw)!==strlen($raw))throw new \RuntimeException();
   $fp=fopen($tmp,'r+b');if(!$fp)throw new \RuntimeException();
   try{if(!fflush($fp)||(function_exists('fsync')&&!fsync($fp)))throw new \RuntimeException();}finally{fclose($fp);}
   if(!rename($tmp,$file))throw new \RuntimeException();
  }finally{if(is_file($tmp))unlink($tmp);}
 }
 public static function dispatch(string $method,string $path):never{
  if(\kg_env('KRISHIGO_API_MODE')!=='staging'||\kg_env('KRISHIGO_JSON_WORKFLOWS')!=='enabled'||\kg_env('KRISHIGO_JSON_MEDIA')!=='enabled')self::fail(503,'media_not_enabled');
  $user=\kg_require_roles(['farmer','buyer','fpo','editor','admin']);
  try{
   $dir=realpath(\kg_env('KRISHIGO_MEDIA_DIR'));$web=realpath((string)($_SERVER['DOCUMENT_ROOT']??''));
   if($dir===false||$web===false||!is_dir($dir)||!is_writable($dir)||($dir===$web||str_starts_with($dir,$web.DIRECTORY_SEPARATOR)||str_starts_with($web,$dir.DIRECTORY_SEPARATOR))||(fileperms($dir)&0077)!==0)throw new \RuntimeException();
   $owner=$dir.'/'.hash('sha256',$user['name']);
   if(is_link($owner))throw new \RuntimeException();
   if(!is_dir($owner)&&!mkdir($owner,0700)&&!is_dir($owner))throw new \RuntimeException();
   if(realpath($owner)!==$owner||(fileperms($owner)&0077)!==0)throw new \RuntimeException();
   $lock=$owner.'/vault.lock';if(is_link($lock))throw new \RuntimeException();
   if(!in_array($method,['GET','POST','DELETE'],true))self::fail(405,'method_not_allowed');
   if($method!=='GET'){\kg_check_csrf();AccountApi::rate('media',$user['name'],30,900);}
   $fp=fopen($lock,'c+');if(!$fp)throw new \RuntimeException();
   try{
    chmod($lock,0600);if(!flock($fp,LOCK_EX))throw new \RuntimeException();
    $file=$owner.'/manifest.json';$doc=self::manifest($file);
    $used=array_sum(array_column($doc['files'],'bytes'));
    if($method==='GET'&&$path==='/api/v1/account/media'){
     \kg_json(200,['items'=>array_values(array_reverse($doc['files'])),'used_bytes'=>$used,'quota_bytes'=>self::MAX_TOTAL,'max_file_bytes'=>self::MAX_FILE]);
    }
    if($method==='POST'&&$path==='/api/v1/account/media'){
     if(count($doc['files'])>=30)self::fail(507,'media_quota_reached');
     $upload=$_FILES['file']??null;
     if(!is_array($upload)||($upload['error']??null)!==UPLOAD_ERR_OK||!is_string($upload['tmp_name']??null)||!is_uploaded_file($upload['tmp_name']))self::fail(422,'invalid_upload');
     $size=filesize($upload['tmp_name']);
     if(!is_int($size)||$size<1||$size>self::MAX_FILE||$used+$size>self::MAX_TOTAL)self::fail(413,'media_size_limit');
     if(!class_exists('finfo'))self::fail(503,'file_type_inspection_unavailable');
     $mime=(new \finfo(FILEINFO_MIME_TYPE))->file($upload['tmp_name']);
     if(!is_string($mime)||!isset(self::TYPES[$mime]))self::fail(415,'file_type_not_allowed');
     if(str_starts_with($mime,'image/')){
      $dimensions=@getimagesize($upload['tmp_name']);if(!$dimensions||$dimensions[0]<1||$dimensions[1]<1||$dimensions[0]*$dimensions[1]>24000000||($dimensions['mime']??null)!==$mime)self::fail(422,'invalid_image');
     }
     $original=$upload['name']??'';if(!is_string($original)||!preg_match('//u',$original))$original='document';
     $original=trim(preg_replace('/[\x00-\x1f\x7f]/u','',basename(str_replace('\\','/',$original)))??'');
     if($original===''||strlen($original)>180)$original='document.'.self::TYPES[$mime];
     $id=RecordGuid::create();$target=$owner.'/'.$id.'.'.self::TYPES[$mime];
     $hash=hash_file('sha256',$upload['tmp_name']);if(!is_string($hash))throw new \RuntimeException();
     $row=['guid'=>$id,'name'=>$original,'mime'=>$mime,'bytes'=>$size,'sha256'=>$hash,'created_at'=>gmdate('c')];
     if(!move_uploaded_file($upload['tmp_name'],$target))throw new \RuntimeException();
     try{
      if(!chmod($target,0600))throw new \RuntimeException();
      $doc['files'][$id]=$row;self::save($file,$doc);
     }catch(\Throwable $e){@unlink($target);throw $e;}
     \kg_json(201,['item'=>$row,'malware_scan'=>false,'private'=>true]);
    }
    if(!preg_match('~^/api/v1/account/media/('.RecordGuid::UUID.')$~D',$path,$m))self::fail(404,'not_found');
    $id=$m[1];$row=$doc['files'][$id]??null;if(!$row)self::fail(404,'file_not_found');
    $target=$owner.'/'.$id.'.'.self::TYPES[$row['mime']];
    if(is_link($target)||!is_file($target)||filesize($target)!==$row['bytes']||!hash_equals($row['sha256'],(string)hash_file('sha256',$target)))self::fail(503,'file_integrity_failed');
    if($method==='GET'){
     header('Content-Type: application/octet-stream');header('Content-Disposition: attachment; filename="'.$id.'.'.self::TYPES[$row['mime']].'"');
     header('Content-Length: '.$row['bytes']);header('Cache-Control: private, no-store');header('X-Content-Type-Options: nosniff');
     readfile($target);exit;
    }
    if($method==='DELETE'){
     // Metadata removal first prevents subsequent access. A failed unlink needs operator cleanup.
     unset($doc['files'][$id]);self::save($file,$doc);
     if(!unlink($target))self::fail(503,'file_cleanup_required');
     \kg_json(200,['deleted'=>true]);
    }
    self::fail(405,'method_not_allowed');
   }finally{flock($fp,LOCK_UN);fclose($fp);}
  }catch(\Throwable $e){self::fail(503,'media_store_unavailable');}
 }
}
