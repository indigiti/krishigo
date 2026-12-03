<?php
declare(strict_types=1);
namespace KrishiGo\Json;
require_once __DIR__.'/MarketSync.php';

/** Read-only market import API, isolated from demo CRUD. No outbound requests. */
final class MarketData {
    public static function dispatch(string $method,string $path): never {
        if(\kg_env('KRISHIGO_MARKET_IMPORT')!=='enabled')\kg_json(404,['error'=>'market_import_disabled']);
        if($path==='/api/v1/staging/market-data/sugar360-admin'){require_once __DIR__.'/Sugar360Admin.php';Sugar360Admin::dispatch($method);}
        $publicRead=\kg_connected_release()&&\kg_env('KRISHIGO_PUBLIC_LICENSED_MARKETS')==='enabled'&&$method==='GET'&&$path==='/api/v1/staging/market-data/rates';
        if(!$publicRead){
            if(!\kg_stage_auth_enabled()||\kg_env('KRISHIGO_JSON_WORKFLOWS')!=='enabled')\kg_json(503,['error'=>'protected_runtime_required']);
            \kg_require_roles(['farmer','buyer','fpo','editor','admin']);
        }
        if($method!=='GET')\kg_json(405,['error'=>'method_not_allowed']);
        $key=$_GET['partition']??'pune';$limit=$_GET['limit']??'50';$offset=$_GET['offset']??'0';
        if(!is_string($key)||!preg_match('/^(pune|sugar-wholesale|sugar-tenders|sugar360-(?:ex-mill|wholesale|retail|spot|london|new-york)|agmarknet-[a-z0-9-]{1,100})$/D',$key)
            ||!is_string($limit)||!preg_match('/^[0-9]{1,3}$/D',$limit)||(int)$limit<1||(int)$limit>200
            ||!is_string($offset)||!preg_match('/^[0-9]{1,5}$/D',$offset))\kg_json(422,['error'=>'invalid_query']);
        $history=$_GET['history']??'0';
        if(!is_string($history)||!in_array($history,['0','1'],true)||($history==='1'&&$key!=='sugar-tenders'))\kg_json(422,['error'=>'invalid_query']);
        try{
            $dir=realpath(\kg_env('KRISHIGO_MARKET_DATA_DIR'));
            $public=realpath((string)($_SERVER['DOCUMENT_ROOT']??''));
            $configured=realpath(\kg_env('KRISHIGO_PUBLIC_ROOT'));
            if($dir===false||$public===false||$configured===false||!is_dir($dir)||($publicRead&&(fileperms($dir)&0077)!==0))throw new \RuntimeException();
            foreach([$public,$configured] as $web)if($dir===$web||str_starts_with($dir,$web.DIRECTORY_SEPARATOR)||str_starts_with($web,$dir.DIRECTORY_SEPARATOR))throw new \RuntimeException();
            if($path==='/api/v1/staging/market-data/status'){
                \kg_require_roles(['admin','editor']);
                $sources=[];
                foreach(['pune','sugar-wholesale','sugar-tenders',$key] as $source){
                    $file=$dir.'/'.$source.'.status.json';
                    $state=is_file($file)?self::read($file):['status'=>'awaiting_import'];
                    $sources[$source]=['status'=>$state['status']??'unknown','attempted_at'=>$state['attempted_at']??null,'count'=>$state['count']??null];
                }
                \kg_json(200,['sources'=>$sources,'storage'=>'json','sugar_automatic'=>MarketSync::describe($dir,'sugar-wholesale',is_file($dir.'/sugar-wholesale.json'),false)['enabled']||MarketSync::describe($dir,'sugar-tenders',is_file($dir.'/sugar-tenders.json'),false)['enabled'],'sync'=>MarketSync::describe($dir,$key,is_file($dir.'/'.$key.'.json'),false)]);
            }
            if($path!=='/api/v1/staging/market-data/rates')\kg_json(404,['error'=>'not_found']);
            $guard=new \KrishiGo\Modules\Registry(dirname(__DIR__,2).'/fixtures/module-registry.json',\kg_env('KRISHIGO_JSON_STORE_DIR'));
            foreach($guard->snapshot()['modules'] as $row)if($row['id']===1&&!$row['enabled'])\kg_json(404,['error'=>'module_disabled']);
            if(str_starts_with($key,'sugar360-')){
                $dataset=substr($key,9);
                $file=$dir.'/'.$key.'.json';
                if(!is_file($file))\kg_json(200,['status'=>'awaiting_import','items'=>[],'count'=>0,'live_quote'=>false]);
                $doc=self::read($file);
                if(($doc['schema']??null)!==1||($doc['dataset']??null)!==$dataset||!is_array($doc['records']??null)||count($doc['records'])>25000||!is_string($doc['imported_at']??null))throw new \RuntimeException();
                if($publicRead&&(($doc['public']??false)!==true||trim(\kg_env('KRISHIGO_SUGAR360_RIGHTS_REFERENCE'))===''||!hash_equals((string)($doc['rights_sha256']??''),hash('sha256',\kg_env('KRISHIGO_SUGAR360_RIGHTS_REFERENCE')))))\kg_json(403,['error'=>'licensed_market_not_configured']);
                $rows=$doc['records'];$locations=[];
                if($dataset==='ex-mill'&&is_file($dir.'/sugar360-locations.json')){
                    $geo=self::read($dir.'/sugar360-locations.json');
                    if(($geo['schema']??null)!==1||!is_array($geo['records']??null)||count($geo['records'])>10000)throw new \RuntimeException();
                    foreach($geo['records'] as $g){
                        if(!is_array($g)||!is_string($g['mill_code']??null)||!preg_match('/^[A-Z0-9]{1,20}$/D',$g['mill_code'])||!is_numeric($g['latitude']??null)||!is_numeric($g['longitude']??null)||$g['latitude']<6||$g['latitude']>38||$g['longitude']<68||$g['longitude']>98||isset($locations[$g['mill_code']]))throw new \RuntimeException();
                        $locations[$g['mill_code']]=$g;
                    }
                }
                $items=array_slice($rows,(int)$offset,(int)$limit);
                $today=(new \DateTimeImmutable('today',new \DateTimeZone('Asia/Kolkata')))->format('Y-m-d');
                foreach($items as &$item){
                    if(!is_array($item)||($item['dataset']??null)!==$dataset||!is_string($item['guid']??null)||!is_string($item['report_date']??null)||$item['report_date']>$today||!is_numeric($item['price']??null)||(float)$item['price']<=0)throw new \RuntimeException();
                    $g=$locations[$item['mill_code']??'']??null;
                    if($g!==null&&strcasecmp(trim((string)($item['state_zone']??'')),trim((string)($g['state']??'')))===0){
                        $item['location']=array_intersect_key($g,array_flip(['guid','latitude','longitude','district','verified_date']));
                    }
                    $item=array_intersect_key($item,array_flip(['guid','dataset','report_date','market','grade','season','unit','currency','tax_basis','price','mill_code','state_zone','rate_ex_gst','gst_amount','payment_date','lifting_date','contract_month','change_raw','volume','location']));
                }
                unset($item);
                \kg_json(200,['status'=>'published_snapshot','items'=>$items,'count'=>count($rows),'snapshot_id'=>hash('sha256',json_encode([$rows,$locations],JSON_THROW_ON_ERROR)),'imported_at'=>$doc['imported_at'],'live_quote'=>false]);
            }
            $file=$dir.'/'.$key.'.json';
            $sync=MarketSync::describe($dir,$key,is_file($file));
            if(!is_file($file))\kg_json(200,['status'=>'awaiting_import','items'=>[],'count'=>0,'live_quote'=>false,'sync'=>$sync]);
            $doc=self::read($file);
            if(($doc['schema']??null)!==1||($doc['partition']??null)!==$key||!is_array($doc['records']??null)||!$doc['records']||!is_string($doc['imported_at']??null))throw new \RuntimeException();
            $records=$doc['records'];$historyLimited=false;
            if($history==='1')[$records,$historyLimited]=self::tenderHistory($dir,$records);
            // Secondary reports require independent public-display authorization.
            if($publicRead&&$key==='sugar-tenders')$records=array_values(array_filter($records,static fn($r)=>self::publicTenderAllowed($r)));
            $snapshotId=hash('sha256',json_encode($records,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE));
            $items=array_slice($records,(int)$offset,(int)$limit);
            $today=new \DateTimeImmutable('today',new \DateTimeZone('Asia/Kolkata'));
            foreach($items as &$item){
                if(!is_array($item)||!is_string($item['report_date']??null))throw new \RuntimeException();
                $date=new \DateTimeImmutable($item['report_date'],new \DateTimeZone('Asia/Kolkata'));
                if($date->format('Y-m-d')!==$item['report_date']||$date>$today)throw new \RuntimeException();
                $item['report_age_days']=(int)$date->diff($today)->days;
                $item['stale']=$item['report_age_days']>1;
                $item=array_intersect_key($item,array_flip(['source','market_id','feed','market','commodity','commodity_mr','variety','grade','unit','currency','report_date','min','max','price','price_type','tax_basis','tender_id','payment_date','lifting_date','arrival','mill_code','state_zone','season','tender_number','rate_ex_gst','gst_amount','report_age_days','stale']));
            }
            unset($item);
            \kg_json(200,['status'=>'published_snapshot','demo'=>false,'live_quote'=>false,'imported_at'=>$doc['imported_at'],'count'=>count($records),'items'=>$items,'sync'=>$sync,'snapshot_id'=>$snapshotId,'history_limited'=>$historyLimited]);
        }catch(\Throwable $e){\kg_json(503,['error'=>'market_data_unavailable']);}
    }
    private static function publicTenderAllowed(array $row):bool{
        $source=$row['source']??'';
        if($source==='ChiniMandi tenders')return true;
        $providers=['eBuySugar tenders'=>'ebuysugar','WeBuySugar tenders'=>'webuysugar','SugarMart tenders'=>'sugarmart'];
        if(!isset($providers[$source]))return false;
        $provider=$providers[$source];
        $allowed=array_map('trim',explode(',',\kg_env('KRISHIGO_TENDER_PUBLIC_PROVIDERS')));
        return in_array($provider,$allowed,true)&&trim(\kg_env('KRISHIGO_TENDER_'.strtoupper($provider).'_RIGHTS_REFERENCE'))!=='';
    }
    /** Read only bounded archives already published by the approved importer.
     * Current rows win exact duplicate identities; distinct dated quotes stay separate.
     * Do not follow links or expose paths, filenames or provider credentials.
     */
    private static function tenderHistory(string $dir,array $current):array{
        $history=$dir.'/history';$rows=[];$limited=false;$files=[];$scanned=0;$bytes=0;
        $add=static function(array $records)use(&$rows,&$limited):void{
            foreach($records as $row){
                if(!is_array($row)||!is_string($row['tender_id']??null)||!is_string($row['market_id']??null)||!is_string($row['report_date']??null))throw new \RuntimeException();
                $identity=hash('sha256',json_encode([$row['source']??null,$row['market_id'],$row['tender_id'],$row['report_date'],$row['grade']??null,$row['unit']??null,$row['price']??null,$row['tax_basis']??null,$row['payment_date']??null,$row['lifting_date']??null],JSON_THROW_ON_ERROR));
                if(isset($rows[$identity]))continue;
                if(count($rows)>=25000){$limited=true;break;}
                $rows[$identity]=$row;
            }
        };
        $add($current);
        if(is_dir($history)&&!is_link($history)&&realpath($history)===$history){
            foreach(new \FilesystemIterator($history,\FilesystemIterator::SKIP_DOTS) as $entry){
                if(++$scanned>5000){$limited=true;break;}
                if(!$entry->isLink()&&$entry->isFile()&&preg_match('/^sugar-tenders-[a-f0-9]{64}\.json$/D',$entry->getFilename()))$files[]=['path'=>$entry->getPathname(),'mtime'=>$entry->getMTime(),'size'=>$entry->getSize()];
            }
            usort($files,static fn($a,$b)=>$b['mtime']<=>$a['mtime']?:strcmp($b['path'],$a['path']));
            if(count($files)>30)$limited=true;
            foreach(array_slice($files,0,30) as $file){
                if($file['size']>16777216||$bytes+$file['size']>33554432){$limited=true;break;}
                $bytes+=$file['size'];
                try{
                    $doc=self::read($file['path']);
                    if(($doc['schema']??null)!==1||($doc['partition']??null)!=='sugar-tenders'||!is_array($doc['records']??null)||count($doc['records'])>25000)throw new \RuntimeException();
                    $add($doc['records']);
                }catch(\Throwable $e){$limited=true;}
            }
        }elseif(file_exists($history)||is_link($history))$limited=true;
        $out=array_values($rows);
        usort($out,static fn($a,$b)=>strcmp($b['report_date'],$a['report_date'])?:strcmp($a['market_id'],$b['market_id'])?:strcmp($a['tender_id'],$b['tender_id']));
        return [$out,$limited];
    }
    private static function read(string $path):array{
        if(is_link($path))throw new \RuntimeException();
        $raw=file_get_contents($path,false,null,0,16777217);
        if($raw===false||strlen($raw)>16777216)throw new \RuntimeException();
        $data=json_decode($raw,true,64,JSON_THROW_ON_ERROR);
        if(!is_array($data))throw new \RuntimeException();
        return $data;
    }
}
