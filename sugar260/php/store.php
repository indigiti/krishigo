<?php
declare(strict_types=1);
const SUGAR260_MAX=8388608;
function sugar260_read(string $file):array{
 if(is_link($file)||!is_file($file))throw new RuntimeException('dataset_missing');
 $raw=file_get_contents($file,false,null,0,SUGAR260_MAX+1);
 if(!is_string($raw)||strlen($raw)>SUGAR260_MAX)throw new RuntimeException('invalid_size');
 $doc=json_decode($raw,true,16,JSON_THROW_ON_ERROR);
 return sugar260_validate($doc);
}
function sugar260_validate(mixed $doc):array{
 if(!is_array($doc)||($doc['schema']??null)!==1||!is_array($doc['records']??null)||!array_is_list($doc['records'])||count($doc['records'])<1||count($doc['records'])>25000)throw new RuntimeException('invalid_dataset');
 $allowed=['ex-mill','wholesale','retail','spot','london','new-york'];$fields=['dataset','market','grade','unit','price','date','season','state','mill_code','tax','lifting','payment','contract','change','volume'];
 $out=['schema'=>1,'records'=>[]];
 foreach($doc['records'] as $r){
  if(!is_array($r)||!in_array($r['dataset']??null,$allowed,true)||!array_key_exists('date',$r)||(!is_int($r['price']??null)&&!is_float($r['price']??null))||!is_finite((float)$r['price'])||$r['price']<=0)throw new RuntimeException('invalid_record');
  foreach(['market','grade','unit'] as $k)if(!is_string($r[$k]??null)||strlen($r[$k])>500)throw new RuntimeException('invalid_record');
  foreach(['season','state','mill_code','tax','lifting','payment','contract','change'] as $k)if(isset($r[$k])&&(!is_string($r[$k])||strlen($r[$k])>500))throw new RuntimeException('invalid_record');
  if($r['date']!==null&&(!is_string($r['date'])||!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D',$r['date'],$m)||!checkdate((int)$m[2],(int)$m[3],(int)$m[1])))throw new RuntimeException('invalid_date');
  if(in_array($r['dataset'],['london','new-york'],true)&&(!is_string($r['contract']??null)||!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/D',$r['contract'])))throw new RuntimeException('invalid_contract');
  if(isset($r['volume'])&&((!is_int($r['volume'])&&!is_float($r['volume']))||!is_finite((float)$r['volume'])||$r['volume']<0))throw new RuntimeException('invalid_volume');
  $out['records'][]=array_intersect_key($r,array_flip($fields));
 }
 if(isset($doc['label'])&&is_string($doc['label'])&&strlen($doc['label'])<=500)$out['label']=$doc['label'];
 if(isset($doc['notes'])&&is_array($doc['notes'])&&array_is_list($doc['notes'])&&count($doc['notes'])<=100){foreach($doc['notes'] as $n)if(!is_string($n)||strlen($n)>500)throw new RuntimeException('invalid_note');$out['notes']=$doc['notes'];}
 return $out;
}
