<?php
declare(strict_types=1);
namespace KrishiGo\Json;

use RuntimeException;

/**
 * Private JSON repository for staging-only fictional workflows.
 * Files are locked, bounded, validated and atomically replaced; no SQL required.
 * This is NOT a durable production transaction engine.
 */
require_once __DIR__.'/WorkflowRepository.php';
require_once __DIR__.'/RecordGuid.php';
final class Store implements WorkflowRepository {
    private const DOMAINS = ['marketplace','buyers','community','plant','services','editorial'];
    // Isolated module-11 repositories. Existing workflow health and domain routes stay unchanged.
    private const INPUT_DOMAINS = ['input-products','input-sources','input-soil','input-applications','input-plans','input-suppliers','input-offers','input-enquiries','input-ocr','input-regulatory','input-recalls','input-expert','input-watches','farm-fields','farm-activity','source-news','source-knowledge','source-schemes','source-learning','source-finance','source-community'];
    private string $directory;

    public function __construct(string $directory) {
        $resolved = realpath($directory);
        $public = realpath((string)($_SERVER['DOCUMENT_ROOT'] ?? ''));
        if ($resolved === false || !is_dir($resolved) || !is_writable($resolved)) {
            throw new RuntimeException('JSON_STORE_UNAVAILABLE');
        }
        if ($public !== false && ($resolved === $public || str_starts_with($resolved, $public . DIRECTORY_SEPARATOR))) {
            throw new RuntimeException('JSON_PUBLIC_STORE_FORBIDDEN');
        }
        $this->directory = $resolved;
    }

    private function path(string $domain, string $kind): string {
        if (!in_array($domain, self::DOMAINS, true) &&
            !in_array($domain, self::INPUT_DOMAINS, true) &&
            preg_match('/^(?:module-(?:[1-9]|1[0-9]|2[0-5])|board-(?:request-)?(?:9|10|12|13|15|17|19|22|24))$/D', $domain)!==1)
            throw new RuntimeException('UNKNOWN_DOMAIN');
        return $this->directory . '/workflow-' . $domain . '-' . $kind . '.json';
    }
    private function empty(): array { return ['schema'=>1,'next_id'=>1,'records'=>[]]; }

    private function validate(mixed $data): ?array {
        if (!is_array($data) || ($data['schema'] ?? null) !== 1 ||
            !is_int($data['next_id'] ?? null) || $data['next_id'] < 1 || $data['next_id'] > 10000000 ||
            !is_array($data['records'] ?? null) || !array_is_list($data['records']) ||
            count($data['records']) > 500) return null;
        $seen = []; $guids = [];
        foreach ($data['records'] as $record) {
            if (!is_array($record) || !is_int($record['id'] ?? null) ||
                $record['id'] < 1 || $record['id'] >= $data['next_id'] ||
                isset($seen[$record['id']]) ||
                !is_string($record['owner'] ?? null) || strlen($record['owner']) > 100 ||
                !in_array($record['status'] ?? null, ['pending-demo','reviewed-demo','rejected-demo'], true) ||
                !is_array($record['fields'] ?? null) ||
                !is_string($record['created_at'] ?? null) ||
                !is_string($record['request_hash'] ?? null) ||
                !preg_match('/^[a-f0-9]{64}$/D', $record['request_hash'])) return null;
            $seen[$record['id']] = true;
            if (array_key_exists('guid',$record)) {
                if (!RecordGuid::valid($record['guid']) || isset($guids[$record['guid']])) return null;
                $guids[$record['guid']]=true;
            }
            if (count($record['fields']) > 12) return null;
            if (isset($record['review']) && (!is_array($record['review']) ||
                !is_string($record['review']['by']??null) || strlen($record['review']['by'])>100 ||
                !is_string($record['review']['reason']??null) || strlen($record['review']['reason'])>300 ||
                !is_string($record['review']['at']??null))) return null;
            foreach ($record['fields'] as $key=>$value) {
                if (!is_string($key) || strlen($key) > 32 ||
                    (!is_string($value) && !is_int($value)) ||
                    (is_string($value) && strlen($value) > 700)) return null;
            }
        }
        return $data;
    }

    private function loadFile(string $file): ?array {
        if (!is_file($file) || is_link($file) || filesize($file) > 900000) return null;
        $text = @file_get_contents($file);
        if (!is_string($text)) return null;
        try { return $this->validate(json_decode($text, true, 32, JSON_THROW_ON_ERROR)); }
        catch (\JsonException) { return null; }
    }

    private function saveFile(string $path, array $doc): void {
        $encoded = json_encode($doc, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if (strlen($encoded) > 900000) throw new RuntimeException('JSON_CAPACITY_REACHED');
        $tmp = tempnam($this->directory, 'kg-wf-');
        if ($tmp === false) throw new RuntimeException('JSON_WRITE_FAILED');
        try {
            if (!chmod($tmp, 0600) || file_put_contents($tmp, $encoded, LOCK_EX) !== strlen($encoded) ||
                !self::flushFile($tmp) || !rename($tmp, $path)) throw new RuntimeException('JSON_WRITE_FAILED');
        } finally { if (is_file($tmp)) @unlink($tmp); }
    }

    private static function flushFile(string $path): bool {
        $handle = @fopen($path, 'r+b');
        if ($handle === false) return false;
        try { return fflush($handle) && (!function_exists('fsync') || fsync($handle)); }
        finally { fclose($handle); }
    }

    private function state(string $domain): array {
        $current = $this->path($domain, 'state');
        $good = $this->path($domain, 'last-good');
        $initialized = $this->directory . '/workflow-' . $domain . '.initialized';
        // A durable intent is written under the same domain lock before either snapshot.
        $journal = $this->path($domain,'journal');
        if (file_exists($journal) || is_link($journal)) {
            $pending = $this->loadFile($journal);
            if ($pending === null) throw new RuntimeException('JSON_STATE_UNRECOVERABLE');
            $this->saveFile($current,$pending);
            $this->saveFile($good,$pending);
            if (!unlink($journal)) throw new RuntimeException('JSON_WRITE_FAILED');
            return ['doc'=>$pending,'recovered'=>true];
        }
        if (!is_file($current) && !is_file($good)) {
            if (file_exists($initialized)) throw new RuntimeException('JSON_STATE_UNRECOVERABLE');
            $doc = $this->empty();
            $this->saveFile($current, $doc);
            $this->saveFile($good, $doc);
            if (file_put_contents($initialized, "1\n", LOCK_EX) === false) throw new RuntimeException('JSON_WRITE_FAILED');
            return ['doc'=>$doc,'recovered'=>false];
        }
        $doc = $this->loadFile($current);
        if ($doc !== null) return ['doc'=>$doc,'recovered'=>false];
        $doc = $this->loadFile($good);
        if ($doc === null) throw new RuntimeException('JSON_STATE_UNRECOVERABLE');
        $this->saveFile($current, $doc);
        return ['doc'=>$doc,'recovered'=>true];
    }

    private function synchronized(string $domain, callable $action): mixed {
        $lock = $this->directory . '/workflow-' . $domain . '.lock';
        $fp = @fopen($lock, 'c+');
        if ($fp === false) throw new RuntimeException('JSON_LOCK_FAILED');
        try {
            if (!flock($fp, LOCK_EX)) throw new RuntimeException('JSON_LOCK_FAILED');
            $state=$this->state($domain);
            $changed=false;$used=[];
            foreach($state['doc']['records'] as $row)if(isset($row['guid']))$used[$row['guid']]=true;
            foreach($state['doc']['records'] as &$row){
                if(isset($row['guid']))continue;
                do{$id=RecordGuid::create();}while(isset($used[$id]));
                $row['guid']=$id;$used[$id]=true;$changed=true;
            }
            unset($row);
            if($changed)$this->persist($domain,$state['doc']);
            return $action($state);
        } finally { flock($fp, LOCK_UN); fclose($fp); }
    }

    private function persist(string $domain, array $doc): void {
        if ($this->validate($doc) === null) throw new RuntimeException('JSON_RECORD_INVALID');
        $journal = $this->path($domain,'journal');
        $this->saveFile($journal,$doc);
        $this->saveFile($this->path($domain,'state'), $doc);
        $this->saveFile($this->path($domain,'last-good'), $doc);
        if (!unlink($journal)) throw new RuntimeException('JSON_WRITE_FAILED');
    }

    public function records(string $domain, ?string $owner = null, bool $reviewQueue = false): array {
        return $this->synchronized($domain, function(array $state) use ($owner,$reviewQueue) {
            $items = array_filter($state['doc']['records'], function(array $record) use ($owner,$reviewQueue) {
                if ($reviewQueue) return $record['status'] === 'pending-demo';
                if ($owner !== null) return hash_equals($record['owner'], $owner);
                return $record['status'] === 'reviewed-demo';
            });
            $items = array_values(array_reverse(array_slice(array_values($items), -30)));
            // Never expose private idempotency hashes to clients.
            return ['items'=>array_map(self::visible(...),$items), 'recovered'=>$state['recovered']];
        });
    }

    private static function visible(array $record): array {
        unset($record['request_hash']);
        return $record;
    }

    /** Find a private case by owner, not by untrusted browser assertions. */
    public function owned(string $domain, int|string $id, string $owner): array {
        return $this->synchronized($domain, function(array $state) use ($id,$owner) {
            foreach($state['doc']['records'] as $record) {
                if(RecordGuid::matches($record,$id) && hash_equals($record['owner'],$owner))
                    return self::visible($record);
            }
            throw new RuntimeException('RECORD_NOT_FOUND');
        });
    }

    public function create(string $domain, string $owner, array $fields, string $requestKey): array {
        return $this->synchronized($domain, function(array $state) use ($domain,$owner,$fields,$requestKey) {
            $doc = $state['doc'];
            $hash = hash('sha256', $owner . ':' . $domain . ':' . $requestKey);
            foreach ($doc['records'] as $record) {
                if (hash_equals($record['request_hash'], $hash)) {
                    if ($record['fields'] !== $fields) throw new RuntimeException('IDEMPOTENCY_CONFLICT');
                    return ['item'=>self::visible($record),'created'=>false,'recovered'=>$state['recovered']];
                }
            }
            if (count($doc['records']) >= 500) throw new RuntimeException('JSON_CAPACITY_REACHED');
            $record = [
                'id'=>$doc['next_id']++,
                'guid'=>RecordGuid::create(),
                'owner'=>$owner,
                'status'=>'pending-demo',
                'fields'=>$fields,
                'request_hash'=>$hash,
                'created_at'=>gmdate('c')
            ];
            $doc['records'][] = $record;
            $this->persist($domain,$doc);
            return ['item'=>self::visible($record),'created'=>true,'recovered'=>$state['recovered']];
        });
    }

    public function review(string $domain, int|string $id, string $decision, ?string $reviewer = null, ?string $reason = null): array {
        return $this->synchronized($domain, function(array $state) use ($domain,$id,$decision,$reviewer,$reason) {
            $doc=$state['doc'];
            foreach ($doc['records'] as &$record) {
                if (!RecordGuid::matches($record,$id)) continue;
                if ($record['status'] !== 'pending-demo') throw new RuntimeException('ALREADY_REVIEWED');
                if ((str_starts_with($domain,'source-')||str_starts_with($domain,'board-')) && ($reviewer===null || hash_equals($record['owner'],$reviewer))) throw new RuntimeException('SELF_REVIEW_FORBIDDEN');
                $record['status'] = $decision === 'approve' ? 'reviewed-demo' : 'rejected-demo';
                if ($reviewer !== null && $reason !== null) {
                    if (strlen($reviewer)>100 || strlen($reason)>300) throw new RuntimeException('FIELD_INVALID');
                    $record['review']=['by'=>$reviewer,'reason'=>$reason,'at'=>gmdate('c')];
                }
                $visible = self::visible($record);
                unset($record);
                $this->persist($domain,$doc);
                return $visible;
            }
            throw new RuntimeException('RECORD_NOT_FOUND');
        });
    }

    /** Delete a caller-owned private staging record (e.g., revoke batch-watch consent). */
    public function deleteOwned(string $domain, int|string $id, string $owner): bool {
        return $this->synchronized($domain, function(array $state) use ($domain,$id,$owner) {
            $doc=$state['doc'];
            foreach($doc['records'] as $index=>$record) {
                if(!RecordGuid::matches($record,$id))continue;
                if(!hash_equals($record['owner'],$owner))throw new RuntimeException('RECORD_NOT_FOUND');
                array_splice($doc['records'],$index,1);
                $this->persist($domain,$doc);
                return true;
            }
            throw new RuntimeException('RECORD_NOT_FOUND');
        });
    }

    /** Bounded, newest-first page. Filtering occurs under the domain lock. */
    public function ownerPage(string $domain,string $owner,int $page,int $limit): array {
        if($page<1||$page>500||$limit<1||$limit>50)throw new RuntimeException('FIELD_INVALID');
        return $this->synchronized($domain,function(array $state)use($owner,$page,$limit){
            $items=array_values(array_filter($state['doc']['records'],fn($r)=>hash_equals($r['owner'],$owner)));
            $total=count($items);
            return ['items'=>array_map(self::visible(...),array_slice(array_reverse($items),($page-1)*$limit,$limit)),
                    'page'=>$page,'limit'=>$limit,'total'=>$total,'recovered'=>$state['recovered']];
        });
    }

    /** Paginated reviewed collection, never pending records. */
    public function reviewedPage(string $domain,int $page,int $limit): array {
        if($page<1||$page>500||$limit<1||$limit>50)throw new RuntimeException('FIELD_INVALID');
        return $this->synchronized($domain,function(array $state)use($page,$limit){
            $items=array_values(array_filter($state['doc']['records'],fn($r)=>$r['status']==='reviewed-demo'));
            return ['items'=>array_map(self::visible(...),array_slice(array_reverse($items),($page-1)*$limit,$limit)),
                    'page'=>$page,'limit'=>$limit,'total'=>count($items)];
        });
    }

    /** Only explicitly public-intent, reviewed records; never promotes old protected submissions. */
    public function publicReviewedPage(string $domain,int $page,int $limit): array {
        if($page<1||$page>500||$limit<1||$limit>50)throw new RuntimeException('FIELD_INVALID');
        return $this->synchronized($domain,function(array $state)use($page,$limit){
            $items=array_values(array_filter($state['doc']['records'],fn($r)=>$r['status']==='reviewed-demo'&&($r['fields']['public_browse']??null)==='yes'));
            return ['items'=>array_map(self::visible(...),array_slice(array_reverse($items),($page-1)*$limit,$limit)),
                    'page'=>$page,'limit'=>$limit,'total'=>count($items)];
        });
    }

    /** Service board lookup: only published listings may receive nonbinding enquiries. */
    public function reviewedRecord(string $domain,string $guid): array {
        return $this->synchronized($domain,function(array $state)use($guid){
            foreach($state['doc']['records'] as $r)if(RecordGuid::matches($r,$guid)&&$r['status']==='reviewed-demo')return self::visible($r);
            throw new RuntimeException('RECORD_NOT_FOUND');
        });
    }

    public function boardWithdraw(string $domain,string $guid,string $owner): array {
        return $this->synchronized($domain,function(array $state)use($domain,$guid,$owner){
            $doc=$state['doc'];
            foreach($doc['records'] as &$r){
                if(!RecordGuid::matches($r,$guid)||!hash_equals($r['owner'],$owner))continue;
                if(($r['fields']['listing_state']??'')==='withdrawn')return self::visible($r);
                if(!in_array($r['status'],['pending-demo','reviewed-demo'],true))throw new RuntimeException('ALREADY_REVIEWED');
                $r['status']='rejected-demo';$r['fields']['listing_state']='withdrawn';$r['fields']['withdrawn_at']=gmdate('c');
                $visible=self::visible($r);unset($r);$this->persist($domain,$doc);return $visible;
            }
            throw new RuntimeException('RECORD_NOT_FOUND');
        });
    }

    /** Both participants, never moderators or other customers, may read a private enquiry. */
    public function boardRequestPage(string $domain,string $owner,int $page): array {
        if($page<1||$page>500)throw new RuntimeException('FIELD_INVALID');
        return $this->synchronized($domain,function(array $state)use($owner,$page){
            $rows=array_values(array_filter($state['doc']['records'],fn($r)=>hash_equals($r['owner'],$owner)||hash_equals((string)($r['fields']['recipient']??''),$owner)));
            return ['items'=>array_map(self::visible(...),array_slice(array_reverse($rows),($page-1)*30,30)),'total'=>count($rows),'page'=>$page,'limit'=>30];
        });
    }

    public function boardRequestDecision(string $domain,string $guid,string $actor,int $revision,string $decision,string $response): array {
        return $this->synchronized($domain,function(array $state)use($domain,$guid,$actor,$revision,$decision,$response){
            $doc=$state['doc'];
            foreach($doc['records'] as &$r){
                if(!RecordGuid::matches($r,$guid))continue;
                $sender=hash_equals($r['owner'],$actor);$recipient=hash_equals((string)($r['fields']['recipient']??''),$actor);
                if(!$sender&&!$recipient)throw new RuntimeException('RECORD_NOT_FOUND');
                if(($r['fields']['revision']??1)!==$revision||($r['fields']['request_state']??'')!=='open')throw new RuntimeException('REVISION_CONFLICT');
                if($sender&&$decision==='cancel')$next='cancelled';
                elseif($recipient&&in_array($decision,['respond','decline'],true))$next=$decision==='respond'?'responded':'declined';
                else throw new RuntimeException('DECISION_FORBIDDEN');
                $r['fields']['request_state']=$next;$r['fields']['revision']=$revision+1;
                if($next==='responded')$r['fields']['response']=$response;
                $r['fields']['updated_at']=gmdate('c');
                $visible=self::visible($r);unset($r);$this->persist($domain,$doc);return $visible;
            }
            throw new RuntimeException('RECORD_NOT_FOUND');
        });
    }

    /** Owner-scoped optimistic update; fields are validated by the domain service. */
    public function updateOwned(string $domain,int|string $id,string $owner,int $expected,array $fields): array {
        return $this->synchronized($domain,function(array $state) use($domain,$id,$owner,$expected,$fields){
            $doc=$state['doc'];
            foreach($doc['records'] as &$record){
                if(!RecordGuid::matches($record,$id) || !hash_equals($record['owner'],$owner)) continue;
                if(($record['fields']['revision']??1)!==$expected) throw new RuntimeException('REVISION_CONFLICT');
                if(($record['fields']['status']??'active')==='archived') throw new RuntimeException('REVISION_CONFLICT');
                $record['fields']=$fields+['revision'=>$expected+1];
                $visible=self::visible($record);unset($record);
                $this->persist($domain,$doc);
                return $visible;
            }
            throw new RuntimeException('RECORD_NOT_FOUND');
        });
    }

    public function health(): array {
        $result = [];
        foreach (self::DOMAINS as $domain) {
            $result[$domain] = $this->synchronized($domain, function(array $state) {
                $records = $state['doc']['records'];
                return ['ok'=>true,'records'=>count($records),'pending'=>count(array_filter($records,fn($r)=>$r['status']==='pending-demo')),'recovered'=>$state['recovered']];
            });
        }
        return ['ok'=>true,'mode'=>'fictional-json-staging','database'=>'none','domains'=>$result];
    }
}
