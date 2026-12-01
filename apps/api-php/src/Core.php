<?php
declare(strict_types=1);

/** Small PHP 8.3+ HTTP boundary. Database-free; neither Laravel nor a general-purpose framework. */
function kg_json(int $status, array $payload, array $headers = []): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    foreach ($headers as $name => $value) header($name . ': ' . $value);
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'HEAD') {
        echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }
    exit;
}
function kg_env(string $name): string { $val = getenv($name); return is_string($val) ? $val : ''; }
function kg_https(): bool {
    if (($_SERVER['HTTPS'] ?? '') === 'on' || (string)($_SERVER['SERVER_PORT'] ?? '') === '443') return true;
    $peers = array_filter(array_map('trim', explode(',', kg_env('KRISHIGO_TRUSTED_PROXY_IPS'))));
    $peer = (string)($_SERVER['REMOTE_ADDR'] ?? '');
    return $peer !== '' && in_array($peer, $peers, true) && strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
}
function kg_secure_transport(): bool {
    if (kg_https()) return true;
    $remote = (string)($_SERVER['REMOTE_ADDR'] ?? '');
    return kg_env('KRISHIGO_ALLOW_HTTP_LOCAL') === '1' && in_array($remote, ['127.0.0.1', '::1'], true);
}
function kg_begin_session(): void {
    if (!kg_secure_transport()) kg_json(403, ['error' => 'https_required']);
    if (session_status() === PHP_SESSION_ACTIVE) return;
    session_name(kg_env('KRISHIGO_API_MODE') === 'production' ? 'krishigo_prod' : 'krishigo_stage');
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.cookie_httponly', '1');
    session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => kg_https(), 'httponly' => true, 'samesite' => 'Lax']);
    session_start();
}
function kg_csrf_token(): string {
    kg_begin_session();
    if (!isset($_SESSION['csrf']) || !is_string($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return $_SESSION['csrf'];
}
function kg_check_csrf(): void {
    $token = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
    if ($token === '' || !hash_equals(kg_csrf_token(), $token)) kg_json(419, ['error' => 'csrf_invalid']);
    $origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
    if ($origin !== '') {
        $host = (string)($_SERVER['HTTP_HOST'] ?? '');
        $expected = (kg_https() ? 'https' : 'http') . '://' . $host;
        if ($host === '' || !hash_equals($expected, rtrim($origin, '/'))) kg_json(403, ['error' => 'origin_forbidden']);
    }
}
function kg_json_input(int $max = 2048): array {
    $type = strtolower(trim(explode(';', (string)($_SERVER['CONTENT_TYPE'] ?? ''))[0]));
    if ($type !== 'application/json') kg_json(415, ['error' => 'json_required']);
    $raw = file_get_contents('php://input', false, null, 0, $max + 1);
    if (!is_string($raw) || strlen($raw) > $max) kg_json(413, ['error' => 'body_too_large']);
    try { $data = json_decode($raw, true, 8, JSON_THROW_ON_ERROR); }
    catch (JsonException $e) { kg_json(400, ['error' => 'invalid_json']); }
    // json_decode(..., true) maps both {} and [] to []; accept an empty JSON
    // object but continue rejecting an array as the request body's root.
    if (!is_array($data) || (array_is_list($data) && preg_match('/^\\{\\s*\\}$/D', trim($raw)) !== 1)) kg_json(422, ['error' => 'object_required']);
    return $data;
}
/** Optional host-provisioned roster, outside the document root, no public registration. */
function kg_stage_accounts(): ?array {
    $path=kg_env('KRISHIGO_STAGE_ACCOUNTS_FILE');
    if($path==='') return null;
    // Recheck permissions on every access, including changes within one PHP request.
    clearstatcache(true);
    $real=realpath($path);$public=realpath((string)($_SERVER['DOCUMENT_ROOT']??''));
    if($real===false || $public===false || is_link($path) ||
       $real===$public || str_starts_with($real,$public.DIRECTORY_SEPARATOR)) throw new RuntimeException('accounts_unavailable');
    $before=@lstat($real);
    if(!is_array($before)||($before['mode']&0170000)!==0100000||($before['mode']&0077)!==0||$before['size']>262144)throw new RuntimeException('accounts_unavailable');
    $fp=@fopen($real,'rb');
    if($fp===false)throw new RuntimeException('accounts_unavailable');
    try {
        // Inspect the opened descriptor rather than trusting PHP's cached path metadata.
        $opened=fstat($fp);
        if(!is_array($opened)||($opened['mode']&0170000)!==0100000||($opened['mode']&0077)!==0||
           $opened['size']>262144||$opened['dev']!==$before['dev']||$opened['ino']!==$before['ino'])throw new RuntimeException('accounts_unavailable');
        $raw=stream_get_contents($fp,262145);
        $after=fstat($fp);
        if(!is_string($raw)||strlen($raw)>262144||!is_array($after)||($after['mode']&0077)!==0)throw new RuntimeException('accounts_unavailable');
    } finally {fclose($fp);}
    try {$doc=json_decode($raw,true,16,JSON_THROW_ON_ERROR);}
    catch(JsonException $e){throw new RuntimeException('accounts_unavailable');}
    if(!is_array($doc)||($doc['schema']??null)!==1||!is_array($doc['accounts']??null)||
       !array_is_list($doc['accounts'])||count($doc['accounts'])>500)throw new RuntimeException('accounts_unavailable');
    $out=[];
    foreach($doc['accounts'] as $row){
        if(!is_array($row))throw new RuntimeException('accounts_unavailable');
        $name=$row['username']??null;$hash=$row['password_hash']??null;$role=$row['role']??null;
        if(!is_string($name)||!preg_match('/^[a-z][a-z0-9_.-]{2,79}$/D',$name)||isset($out[$name])||
           !is_string($hash)||!in_array(password_get_info($hash)['algoName'],['bcrypt','argon2i','argon2id'],true)||
           !in_array($role,['farmer','buyer','fpo','editor','admin'],true)||!is_bool($row['active']??null))
            throw new RuntimeException('accounts_unavailable');
        $out[$name]=['name'=>$name,'hash'=>$hash,'role'=>$role,'active'=>$row['active']];
    }
    return $out;
}
function kg_stage_account(string $username): ?array {
    try {$accounts=kg_stage_accounts();}catch(RuntimeException $e){return null;}
    if($accounts!==null)return $accounts[$username]??null;
    if(!hash_equals(kg_env('KRISHIGO_STAGE_USERNAME'),$username))return null;
    $role=kg_env('KRISHIGO_STAGE_ROLE');
    if(!in_array($role,['farmer','buyer','fpo','editor','admin'],true))$role='farmer';
    return ['name'=>$username,'hash'=>kg_env('KRISHIGO_STAGE_PASSWORD_HASH'),'role'=>$role,'active'=>true];
}
function kg_stage_auth_enabled(): bool {
    if(kg_env('KRISHIGO_STAGE_AUTH')!=='enabled')return false;
    try {if(kg_env('KRISHIGO_STAGE_ACCOUNTS_FILE')!=='')return count(kg_stage_accounts()??[])>0;}
    catch(RuntimeException $e){return false;}
    return kg_env('KRISHIGO_STAGE_USERNAME')!=='' && kg_env('KRISHIGO_STAGE_PASSWORD_HASH')!=='';
}
function kg_identity(): ?array {
    kg_begin_session();
    if (!kg_stage_auth_enabled()) return null;
    $id = $_SESSION['identity'] ?? null;
    if (!is_array($id) || !is_string($id['role'] ?? null) || !is_string($id['name'] ?? null)) return null;
    if (!in_array($id['role'], ['farmer', 'buyer', 'fpo', 'editor', 'admin'], true)) return null;
    $account=kg_stage_account($id['name']);
    if(!$account||!$account['active']||$account['role']!==$id['role']||
       !hash_equals(hash('sha256',$account['hash']),(string)($_SESSION['credential_revision']??''))){
        unset($_SESSION['identity'],$_SESSION['credential_revision']);return null;
    }
    return ['name' => $id['name'], 'role' => $id['role'], 'demo' => true];
}
function kg_require_roles(array $roles): array {
    $identity = kg_identity();
    if ($identity === null) kg_json(401, ['error' => 'unauthorized']);
    if (!in_array($identity['role'], $roles, true)) kg_json(403, ['error' => 'permission_denied']);
    return $identity;
}
function kg_connected_release(): bool {return defined('KG_CONNECTED_RELEASE') && KG_CONNECTED_RELEASE===true || kg_env('KRISHIGO_CONNECTED_RELEASE')==='enabled';}
function kg_fixture(string $key): never {
    if(kg_connected_release())kg_json(404,['error'=>'fixture_disabled']);
    $path = dirname(__DIR__) . '/fixtures/catalog.json';
    $payload = json_decode((string)file_get_contents($path), true, 16, JSON_THROW_ON_ERROR);
    if (!isset($payload[$key]) || !is_array($payload[$key])) kg_json(500, ['error' => 'fixture_not_found']);
    kg_json(200, $payload[$key], ['X-KrishiGo-Data' => 'fictional-demo', 'Cache-Control' => 'public, max-age=60']);
}

/** Allowlisted, read-only fixture detail lookup; never takes a filesystem path from a request. */
function kg_fixture_record(string $key, int $recordId): never {
    if(kg_connected_release())kg_json(404,['error'=>'fixture_disabled']);
    $path = dirname(__DIR__) . '/fixtures/catalog.json';
    $catalog = json_decode((string)file_get_contents($path), true, 16, JSON_THROW_ON_ERROR);
    foreach (($catalog[$key] ?? []) as $entry) {
        if (is_array($entry) && ($entry['id'] ?? null) === $recordId) {
            kg_json(200, $entry + ['demo' => true], [
                'X-KrishiGo-Data' => 'fictional-demo', 'Cache-Control' => 'public, max-age=60'
            ]);
        }
    }
    kg_json(404, ['error' => 'listing_not_found']);
}
