<?php
declare(strict_types=1);
namespace KrishiGo\Json;
require_once __DIR__.'/MarketSync.php';

/** Read-only market import API, isolated from demo CRUD. No outbound requests. */
final class MarketData {
    public static function dispatch(string $method,string $path): never {
        if(\kg_env('KRISHIGO_MARKET_IMPORT')!=='enabled')\kg_json(404,['error'=>'market_import_disabled']);
        $publicRead=\kg_connected_release()&&\kg_env('KRISHIGO_PUBLIC_LICENSED_MARKETS')==='enabled'&&$method==='GET'&&$path==='/api/v1/staging/market-data/rates';
        if(!$publicRead){
            if(!\kg_stage_auth_enabled()||\kg_env('KRISHIGO_JSON_WORKFLOWS')!=='enabled')\kg_json(503,['error'=>'protected_runtime_required']);
            \kg_require_roles(['farmer','buyer','fpo','editor','admin']);
        }
        if($method!=='GET')\kg_json(405,['error'=>'method_not_allowed']);
        $key=$_GET['partition']??'pune';$limit=$_GET['limit']??'50';$offset=$_GET['offset']??'0';
        if(!is_string($key)||!preg_match('/^(pune|sugar-wholesale|sugar-tenders|agmarknet-[a-z0-9-]{1,100})$/D',$key)
            ||!is_string($limit)||!preg_match('/^[0-9]{1,3}$/D',$limit)||(int)$limit<1||(int)$limit>200
            ||!is_string($offset)||!preg_match('/^[0-9]{1,5}$/D',$offset))\kg_json(422,['error'=>'invalid_query']);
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
            $file=$dir.'/'.$key.'.json';
            $sync=MarketSync::describe($dir,$key,is_file($file));
            if(!is_file($file))\kg_json(200,['status'=>'awaiting_import','items'=>[],'count'=>0,'live_quote'=>false,'sync'=>$sync]);
            $doc=self::read($file);
            if(($doc['schema']??null)!==1||($doc['partition']??null)!==$key||!is_array($doc['records']??null)||!$doc['records']||!is_string($doc['imported_at']??null))throw new \RuntimeException();
            $items=array_slice($doc['records'],(int)$offset,(int)$limit);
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
            \kg_json(200,['status'=>'published_snapshot','demo'=>false,'live_quote'=>false,'imported_at'=>$doc['imported_at'],'count'=>count($doc['records']),'items'=>$items,'sync'=>$sync]);
        }catch(\Throwable $e){\kg_json(503,['error'=>'market_data_unavailable']);}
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
