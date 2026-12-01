<?php
declare(strict_types=1);
namespace KrishiGo\Json;

/** Opaque public record identifier; not a substitute for ownership/role checks. */
final class RecordGuid {
 public const UUID='[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
 public const ROUTE='(?:[1-9][0-9]{0,8}|'.self::UUID.')';
 public static function valid(mixed $value):bool {
  return is_string($value)&&preg_match('/^'.self::UUID.'$/D',$value)===1;
 }
 public static function create():string {
  $b=random_bytes(16);
  $b[6]=chr((ord($b[6])&15)|64);
  $b[8]=chr((ord($b[8])&63)|128);
  $h=bin2hex($b);
  return substr($h,0,8).'-'.substr($h,8,4).'-'.substr($h,12,4).'-'.substr($h,16,4).'-'.substr($h,20);
 }
 public static function route(string $value):int|string {
  if(self::valid($value))return $value;
  if(\kg_env('KRISHIGO_GUID_ONLY')!=='enabled'&&preg_match('/^[1-9][0-9]{0,8}$/D',$value))return (int)$value;
  throw new \RuntimeException('RECORD_NOT_FOUND');
 }
 public static function matches(array $row,int|string $value):bool {
  return is_int($value)?$row['id']===$value:(self::valid($value)&&isset($row['guid'])&&hash_equals($row['guid'],$value));
 }
}
