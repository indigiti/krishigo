<?php
declare(strict_types=1);
require_once __DIR__.'/store.php';
$r=['dataset'=>'spot','market'=>'CI market','grade'=>'M30','unit'=>'INR/q','price'=>5000,'date'=>'2025-01-01','private_field'=>'not published'];
$d=sugar260_validate(['schema'=>1,'records'=>[$r]]);
if(count($d['records'])!==1||isset($d['records'][0]['private_field']))exit(1);
try{sugar260_validate(['schema'=>1,'records'=>[array_replace($r,['date'=>'2025-02-31'])]]);exit(1);}catch(RuntimeException $e){}
echo "Sugar260 PHP store validation passed\n";
