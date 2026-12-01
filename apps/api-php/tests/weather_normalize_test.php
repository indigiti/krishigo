<?php
declare(strict_types=1);
require __DIR__.'/../src/Json/WeatherApi.php';
use KrishiGo\Json\WeatherApi;
function check(bool $ok):void{if(!$ok)throw new RuntimeException('weather test failed');}
$dates=['2026-01-01','2026-01-02','2026-01-03','2026-01-04','2026-01-05','2026-01-06','2026-01-07'];
$fields=['temperature_2m_max'=>'°C','temperature_2m_min'=>'°C','precipitation_sum'=>'mm','precipitation_probability_max'=>'%','wind_speed_10m_max'=>'km/h'];
$doc=['timezone'=>'Asia/Kolkata','daily_units'=>$fields,'daily'=>['time'=>$dates]];
foreach($fields as $field=>$unit)$doc['daily'][$field]=array_fill(0,7,10);
$doc['daily']['precipitation_sum'][3]=null;
$rows=WeatherApi::normalize($doc);check(count($rows)===7&&$rows[3]['precipitation_sum']===null);
$doc['daily']['precipitation_probability_max'][0]=101;
try{WeatherApi::normalize($doc);throw new LogicException('bad probability accepted');}catch(RuntimeException $e){check($e->getMessage()==='invalid_forecast_value');}
echo "Weather normalization tests passed\n";
