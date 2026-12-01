<?php
/** KrishiGo M2 Custom PHP API; staging fixtures and opt-in session testing only. */
declare(strict_types=1);
require_once dirname(__DIR__) . '/src/Core.php';

header('X-Content-Type-Options: nosniff');
header('Cache-Control: private, no-store');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: DENY');
header('Content-Security-Policy: default-src \'none\'; frame-ancestors \'none\'');
header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
if (kg_https()) header('Strict-Transport-Security: max-age=31536000');

$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$path = parse_url((string)($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);
if (!is_string($path)) kg_json(400, ['error' => 'invalid_path']);
$path = '/' . trim($path, '/');
if (!in_array($method, ['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'], true)) {
    kg_json(405, ['error' => 'method_not_allowed'], ['Allow' => 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS']);
}

// The existing database-free demo is the default. Production is an explicit, fail-closed mode.
if (kg_env('KRISHIGO_API_MODE') === 'production') {
    foreach (['Validation','Connection','Repository','PlatformCommon','ModuleGate','FarmFields','KnowledgeApi','TradeJourney','CommerceApi','EngagementApi','Api'] as $module) {
        require_once dirname(__DIR__) . '/src/Production/' . $module . '.php';
    }
    \KrishiGo\Production\Api::dispatch($method, $path);
}

// Administrator-only readiness: check presence of settings without exposing values.
if ($path === '/api/v1/admin/service-readiness') {
    if ($method !== 'GET') kg_json(405,['error'=>'method_not_allowed']);
    kg_require_roles(['admin']);
    require_once dirname(__DIR__).'/src/Modules/Registry.php';
    try {
        $registry = new \KrishiGo\Modules\Registry(dirname(__DIR__).'/fixtures/module-registry.json',kg_env('KRISHIGO_JSON_STORE_DIR'));
        $snapshot = $registry->snapshot();
        $flags = array_column($snapshot['modules'],'enabled','id');
        $enabled = fn(string $name):bool => kg_env($name)==='enabled';
        $present = fn(string $name):bool => trim(kg_env($name))!=='';
        $checks = [
            ['name'=>'Account registration','module'=>null,'configured'=>$enabled('KRISHIGO_JSON_REGISTRATION'),'settings'=>['KRISHIGO_JSON_REGISTRATION']],
            ['name'=>'Knowledge retrieval','module'=>18,'configured'=>$enabled('KRISHIGO_JSON_EDITORIAL')&&$snapshot['configured'],'settings'=>['KRISHIGO_JSON_EDITORIAL','KRISHIGO_JSON_STORE_DIR']],
            ['name'=>'AI-generated answers','module'=>18,'configured'=>$enabled('KRISHIGO_JSON_EDITORIAL')&&$enabled('KRISHIGO_AI_ENABLED')&&$present('KRISHIGO_AI_API_KEY')&&$present('KRISHIGO_AI_MODEL')&&function_exists('curl_init')&&$snapshot['configured'],'settings'=>['KRISHIGO_JSON_EDITORIAL','KRISHIGO_AI_ENABLED','KRISHIGO_AI_API_KEY','KRISHIGO_AI_MODEL']],
            ['name'=>'Government mandi API','module'=>1,'configured'=>$enabled('KRISHIGO_MANDI_ENABLED')&&$present('KRISHIGO_OGD_API_KEY')&&$present('KRISHIGO_MANDI_CACHE_DIR'),'settings'=>['KRISHIGO_MANDI_ENABLED','KRISHIGO_OGD_API_KEY','KRISHIGO_MANDI_CACHE_DIR']],
            ['name'=>'Imported market reports','module'=>1,'configured'=>$enabled('KRISHIGO_MARKET_IMPORT')&&$present('KRISHIGO_MARKET_DATA_DIR'),'settings'=>['KRISHIGO_MARKET_IMPORT','KRISHIGO_MARKET_DATA_DIR']],
            ['name'=>'Background market synchronization','module'=>1,'configured'=>$enabled('KRISHIGO_MARKET_SYNC')&&$enabled('KRISHIGO_MARKET_IMPORT')&&$present('KRISHIGO_MARKET_DATA_DIR'),'settings'=>['KRISHIGO_MARKET_SYNC','KRISHIGO_MARKET_IMPORT','KRISHIGO_MARKET_DATA_DIR']],
            ['name'=>'Sugar wholesale feed','module'=>1,'configured'=>$enabled('KRISHIGO_SUGAR_AUTOMATIC')&&$present('KRISHIGO_SUGAR_RIGHTS_REFERENCE')&&$present('KRISHIGO_SUGAR_WHOLESALE_URL'),'settings'=>['KRISHIGO_SUGAR_AUTOMATIC','KRISHIGO_SUGAR_RIGHTS_REFERENCE','KRISHIGO_SUGAR_WHOLESALE_URL']],
            ['name'=>'Sugar tender feed','module'=>1,'configured'=>$enabled('KRISHIGO_SUGAR_AUTOMATIC')&&$present('KRISHIGO_SUGAR_RIGHTS_REFERENCE')&&$present('KRISHIGO_SUGAR_TENDERS_URL'),'settings'=>['KRISHIGO_SUGAR_AUTOMATIC','KRISHIGO_SUGAR_RIGHTS_REFERENCE','KRISHIGO_SUGAR_TENDERS_URL']],
            ['name'=>'Weather forecasts','module'=>6,'configured'=>$enabled('KRISHIGO_WEATHER_ENABLED')&&in_array(kg_env('KRISHIGO_WEATHER_ACCESS'),['noncommercial','commercial'],true)&&$present('KRISHIGO_WEATHER_CACHE_DIR')&&(kg_env('KRISHIGO_WEATHER_ACCESS')!=='commercial'||$present('KRISHIGO_WEATHER_API_KEY')),'settings'=>['KRISHIGO_WEATHER_ENABLED','KRISHIGO_WEATHER_ACCESS','KRISHIGO_WEATHER_CACHE_DIR','KRISHIGO_WEATHER_API_KEY (commercial access)']],
            ['name'=>'Marketplace trade','module'=>2,'configured'=>$enabled('KRISHIGO_JSON_TRADE'),'settings'=>['KRISHIGO_JSON_TRADE']],
            ['name'=>'Service listings','module'=>13,'configured'=>$enabled('KRISHIGO_JSON_BOARDS'),'settings'=>['KRISHIGO_JSON_BOARDS']],
            ['name'=>'Reviewed content library','module'=>7,'configured'=>$enabled('KRISHIGO_JSON_EDITORIAL'),'settings'=>['KRISHIGO_JSON_EDITORIAL']],
            ['name'=>'Private documents','module'=>null,'configured'=>$enabled('KRISHIGO_JSON_MEDIA')&&$present('KRISHIGO_MEDIA_DIR'),'settings'=>['KRISHIGO_JSON_MEDIA','KRISHIGO_MEDIA_DIR']]
        ];
        foreach($checks as &$check) $check['module_enabled']=$check['module']===null?null:($flags[$check['module']]??false);
        unset($check);
        kg_json(200,['configured'=>$snapshot['configured'],'revision'=>$snapshot['revision'],'services'=>$checks,'live_verified'=>false]);
    } catch (\Throwable $e) { kg_json(503,['error'=>'service_readiness_unavailable']); }
}

// Connected account management is separate from legacy SQL and fixture modes.
if (in_array($path,['/api/v1/auth/register','/api/v1/account/profile','/api/v1/account/password','/api/v1/account/dashboard','/api/v1/admin/accounts'],true)) {
    require_once dirname(__DIR__).'/src/Json/AccountApi.php';
    \KrishiGo\Json\AccountApi::dispatch($method,$path);
}

// Optional government daily mandi feed. Unlike demo fixtures, this endpoint never fabricates rates.
// Enabled only on reviewed staging hosts with an OGD key and private JSON cache.
if ($path === '/api/v1/mandi/daily' && kg_env('KRISHIGO_API_MODE') !== 'production') {
    require_once dirname(__DIR__) . '/src/Json/LiveMandi.php';
    \KrishiGo\Json\LiveMandi::dispatch($method, $_GET);
}

if (str_starts_with($path,'/api/v1/community-discussions')) {
    require_once dirname(__DIR__).'/src/Json/Community.php';
    \KrishiGo\Json\Community::dispatch($method,$path);
}

if ($path==='/api/v1/resources') {
    require_once dirname(__DIR__).'/src/Json/ResourceCatalog.php';
    \KrishiGo\Json\ResourceCatalog::dispatch($method,$path);
}

// Reviewed knowledge retrieval and optional source-grounded model responses.
if (str_starts_with($path,'/api/v1/knowledge-assistant/')) {
    require_once dirname(__DIR__).'/src/Json/KnowledgeAssistant.php';
    \KrishiGo\Json\KnowledgeAssistant::dispatch($method,$path);
}

// Historical physical market observations from authorized imported reports.
if (str_starts_with($path,'/api/v1/crop-history/')) {
    require_once dirname(__DIR__).'/src/Json/CropHistory.php';
    \KrishiGo\Json\CropHistory::dispatch($method,$path);
}

// Persistent FPO membership and consent-based recognition.
if (preg_match('~^/api/v1/(fpo|recognition)(/|$)~D',$path)) {
    require_once dirname(__DIR__).'/src/Json/CivicWorkflows.php';
    \KrishiGo\Json\CivicWorkflows::dispatch($method,$path);
}

// Moderated service, job and other nonbinding user listings.
if (str_starts_with($path,'/api/v1/service-board/')) {
    require_once dirname(__DIR__).'/src/Json/ServiceBoard.php';
    \KrishiGo\Json\ServiceBoard::dispatch($method,$path);
}

// Authorized weather forecast, no fabricated fallback or official alert claims.
if (str_starts_with($path,'/api/v1/weather/')) {
    require_once dirname(__DIR__).'/src/Json/WeatherApi.php';
    \KrishiGo\Json\WeatherApi::dispatch($method,$path);
}

// Private authenticated media vault.
if ($path==='/api/v1/account/media'||str_starts_with($path,'/api/v1/account/media/')) {
    require_once dirname(__DIR__).'/src/Json/MediaApi.php';
    \KrishiGo\Json\MediaApi::dispatch($method,$path);
}

// Source-attributed editorial content; separate from sample news and guides.
if (str_starts_with($path,'/api/v1/content-library/')) {
    require_once dirname(__DIR__).'/src/Json/EditorialContent.php';
    \KrishiGo\Json\EditorialContent::dispatch($method,$path);
}

// User-entered offers and nonbinding enquiries, separate from demo data.
if (str_starts_with($path,'/api/v1/trade/')) {
    require_once dirname(__DIR__).'/src/Json/TradeApi.php';
    \KrishiGo\Json\TradeApi::dispatch($method,$path);
}

// Owner-only search, notifications and farm activity records.
if (str_starts_with($path,'/api/v1/account/activity/') || in_array($path,['/api/v1/account/search','/api/v1/account/notifications'],true)) {
    require_once dirname(__DIR__).'/src/Json/PersonalWorkspace.php';
    \KrishiGo\Json\PersonalWorkspace::dispatch($method,$path);
}

// Private, owner-scoped farm field workspace; no external publication.
if (str_starts_with($path,'/api/v1/staging/farm-fields')) {
    require_once dirname(__DIR__).'/src/Json/Store.php';
    require_once dirname(__DIR__).'/src/Modules/Registry.php';
    require_once dirname(__DIR__).'/src/Json/FarmWorkspace.php';
    \KrishiGo\Json\FarmWorkspace::dispatch($method,$path);
}

// Separate exchange EOD quotes from physical market data.
if (str_starts_with($path, '/api/v1/staging/commodities/')) {
    require_once dirname(__DIR__).'/src/Modules/Registry.php';
    require_once dirname(__DIR__).'/src/Json/CommodityData.php';
    \KrishiGo\Json\CommodityData::dispatch($method,$path);
}
// Opt-in read-only market data, independent of fictional staging drafts.
if (str_starts_with($path, '/api/v1/staging/market-data/')) {
    require_once dirname(__DIR__).'/src/Modules/Registry.php';
    require_once dirname(__DIR__).'/src/Json/MarketData.php';
    \KrishiGo\Json\MarketData::dispatch($method,$path);
}

// Private module 11 input intelligence: same-origin, staging-only, fail-closed.
if (str_starts_with($path, '/api/v1/staging/inputs/')) {
    require_once dirname(__DIR__).'/src/Modules/Registry.php';
    foreach (['Store','InputContracts','Inputs'] as $part) require_once dirname(__DIR__).'/src/Json/'.$part.'.php';
    \KrishiGo\Json\Inputs::dispatch($method,$path);
}
// All 25 modules have private staging-draft contracts (not live integration).
if (str_starts_with($path,'/api/v1/staging/module-drafts/')) {
    require_once dirname(__DIR__).'/src/Modules/Registry.php';
    require_once dirname(__DIR__).'/src/Json/Store.php';
    require_once dirname(__DIR__).'/src/Json/Contracts.php';
    require_once dirname(__DIR__).'/src/Json/ModuleDrafts.php';
    \KrishiGo\Json\ModuleDrafts::dispatch($method,$path);
}

// Staging-only JSON-backed drafts; the default mode exposes no new write routes.
if ($path === '/api/v1/staging/marketplace/matches' ||
    str_starts_with($path, '/api/v1/staging/records/') ||
    str_starts_with($path, '/api/v1/staging/admin/records/') ||
    $path === '/api/v1/staging/operations/doctor' ||
    $path === '/api/v1/staging/workflows/health' ||
    str_starts_with($path, '/api/v1/staging/jobs')) {
    require_once dirname(__DIR__).'/src/Modules/Registry.php';
    foreach (['Store','Services','Queue','Doctor','Api'] as $part) require_once dirname(__DIR__).'/src/Json/'.$part.'.php';
    \KrishiGo\Json\Api::dispatch($method,$path);
}

// Optional database-free control plane. All writes require admin + CSRF.
if ($path === '/api/v1/modules/registry' || $path === '/api/v1/modules/health' || str_starts_with($path, '/api/v1/admin/module-controls')) {
    require_once dirname(__DIR__).'/src/Modules/Registry.php';
    try {
        $modules = new \KrishiGo\Modules\Registry(dirname(__DIR__).'/fixtures/module-registry.json',kg_env('KRISHIGO_JSON_STORE_DIR'));
        if ($method==='GET' && $path==='/api/v1/modules/registry') kg_json(200,$modules->snapshot());
        if ($method==='GET' && $path==='/api/v1/modules/health') {
            $state=$modules->snapshot();
            kg_json(200,['ok'=>true,'catalog_count'=>count($state['modules']),'store_configured'=>$state['configured'],'recovered_from_snapshot'=>$state['recovered'],'database'=>'none','revision'=>$state['revision'],'enabled_count'=>$state['enabled_count'],'disabled_count'=>$state['disabled_count']]);
        }
        kg_require_roles(['admin']);
        if ($method==='GET' && $path==='/api/v1/admin/module-controls') kg_json(200,$modules->snapshot());
        if ($method==='POST') {
            kg_check_csrf();
            $body=kg_json_input(256);
            $expected=$body['expected_revision']??null;
            if($expected!==null && (!is_string($expected)||!preg_match('/^[a-f0-9]{64}$/D',$expected)))kg_json(422,['error'=>'invalid_revision']);
            if($path==='/api/v1/admin/module-controls/reset')kg_json(200,$modules->reset($expected));
            if($path==='/api/v1/admin/module-controls/rollback')kg_json(200,$modules->rollback($expected));
            if(preg_match('~^/api/v1/admin/module-controls/([1-9][0-9]{0,2})$~D',$path,$parts)===1){
                if(!isset($body['enabled'])||!is_bool($body['enabled']))kg_json(422,['error'=>'enabled_boolean_required']);
                kg_json(200,$modules->update((int)$parts[1],$body['enabled'],$expected));
            }
        }
        kg_json(405,['error'=>'method_not_allowed']);
    }catch(\RuntimeException $exception){
        $error=$exception->getMessage();
        if($error==='MODULE_UNKNOWN')kg_json(404,['error'=>'module_unknown']);
        if($error==='DEPENDENCY_REQUIRED')kg_json(409,['error'=>'module_dependency_required']);
        if($error==='MODULE_VERSION_CONFLICT')kg_json(409,['error'=>'module_state_conflict']);
        if($error==='ROLLBACK_UNAVAILABLE')kg_json(409,['error'=>'rollback_unavailable']);
        if($error==='STORE_NOT_CONFIGURED')kg_json(503,['error'=>'module_store_not_configured']);
        kg_json(503,['error'=>'module_store_unavailable']);
    }
}
// Module-off sample API routes cannot accidentally publish disabled content.
if (in_array($method,['GET','HEAD'],true)) {
    $routeIds=['/api/v1/marketplace/listings'=>2,'/api/v1/buyers/requirements'=>3,'/api/v1/community/posts'=>4,'/api/v1/services'=>13,'/api/v1/content'=>7];
    $moduleId=$routeIds[$path]??null;
    if($moduleId===null&&preg_match('~^/api/v1/marketplace/listings/[1-9][0-9]{0,8}$~D',$path))$moduleId=2;
    if($moduleId!==null){
        require_once dirname(__DIR__).'/src/Modules/Registry.php';
        try {
            $guard=new \KrishiGo\Modules\Registry(dirname(__DIR__).'/fixtures/module-registry.json',kg_env('KRISHIGO_JSON_STORE_DIR'));
            foreach($guard->snapshot()['modules'] as $row)if($row['id']===$moduleId&&!$row['enabled'])kg_json(404,['error'=>'module_disabled']);
        }catch(\RuntimeException $exception){kg_json(503,['error'=>'module_state_unavailable']);}
    }
}

if ($method === 'OPTIONS') kg_json(405, ['error' => 'cross_origin_not_supported'], ['Allow' => 'GET, HEAD, POST, PUT, PATCH, DELETE']);

if (in_array($method, ['GET','HEAD'], true)) {
    if (kg_connected_release() && $path === '/api/v1/ready') {
        require_once dirname(__DIR__).'/src/Json/RuntimeHealth.php';
        $ready=\KrishiGo\Json\RuntimeHealth::ready();
        kg_json($ready?200:503,['ok'=>$ready,'service'=>'krishigo-api']);
    }
    if ($path === '/healthz') kg_json(200, ['ok' => true, 'service' => 'krishigo-api']);
    if (kg_connected_release() && in_array($path,['/api/v1/status','/api/v1/capabilities'],true))kg_json(200,[
        'ok'=>true,'mode'=>'connected-json','database'=>'none','fixtures'=>false,
        'registration'=>kg_env('KRISHIGO_JSON_REGISTRATION')==='enabled'&&kg_stage_auth_enabled()&&kg_env('KRISHIGO_STAGE_ACCOUNTS_FILE')!=='',
        'plant_diagnosis'=>false,'verified_identity'=>false,'external_delivery'=>false
    ]);
    if ($path === '/api/v1/status' || $path === '/api/v1/capabilities') kg_json(200, [
        'ok' => true, 'service' => 'krishigo-api', 'stage' => 'M2-fixtures',
        'database' => 'disabled', 'fixtures' => 'fictional', 'public_writes' => false,
        'plant_diagnosis' => false, 'staging_auth' => kg_stage_auth_enabled(),
    ]);
    $fixtures = [
        '/api/v1/marketplace/listings' => 'listings',
        '/api/v1/community/posts' => 'posts',
        '/api/v1/buyers/requirements' => 'requirements',
        '/api/v1/services' => 'services',
        '/api/v1/content' => 'content',
        '/api/v1/modules' => 'modules',
    ];
    if (isset($fixtures[$path])) kg_fixture($fixtures[$path]);
    if (preg_match('~^/api/v1/marketplace/listings/([1-9][0-9]{0,8})$~D', $path, $matches) === 1) {
        kg_fixture_record('listings', (int)$matches[1]);
    }
    if ($path === '/api/v1/admin/review-cases') {
        if(kg_connected_release())kg_json(404,['error'=>'fixture_disabled']);
        kg_require_roles(['editor','admin']);
        kg_json(200, ['demo' => true, 'writes_enabled' => false, 'items' => [
            ['id' => 'RV-101', 'type' => 'profile', 'status' => 'sample_pending', 'reason' => 'Sample seller identity evidence required'],
            ['id' => 'RV-102', 'type' => 'listing', 'status' => 'sample_pending', 'reason' => 'Sample produce quantity documentation required'],
            ['id' => 'RV-103', 'type' => 'content', 'status' => 'sample_pending', 'reason' => 'Sample crop advice pending expert review'],
        ]], ['Cache-Control' => 'private, no-store']);
    }

    if ($path === '/api/v1/auth/csrf') {
        if(kg_connected_release()){
            require_once dirname(__DIR__).'/src/Json/RuntimeHealth.php';
            if(!\KrishiGo\Json\RuntimeHealth::ready())kg_json(503,['error'=>'account_service_unavailable']);
        }
        kg_json(200, ['csrf_token' => kg_csrf_token(), 'staging_only' => true]);
    }
    if ($path === '/api/v1/auth/me') {
        kg_json(200, ['identity' => kg_identity(), 'staging_only' => true]);
    }
    if ($path === '/api/v1/admin/moderation') {
        if(kg_connected_release())kg_json(404,['error'=>'fixture_disabled']);
        kg_require_roles(['editor','admin']);
        kg_json(200, ['items' => [
            ['id' => 'demo-1', 'type' => 'community', 'reason' => 'Example pending review', 'status' => 'sample'],
            ['id' => 'demo-2', 'type' => 'marketplace', 'reason' => 'Example seller verification', 'status' => 'sample'],
        ], 'writes_enabled' => false]);
    }
}
if ($method === 'POST' && $path === '/api/v1/auth/login') {
    if (!kg_stage_auth_enabled()) kg_json(503, ['error' => 'staging_auth_disabled']);
    kg_check_csrf();
    $input = kg_json_input();
    $username = $input['username'] ?? null;
    $password = $input['password'] ?? null;
    if (!is_string($username) || !is_string($password) || strlen($username) > 100 || strlen($password) > 200) kg_json(422, ['error' => 'invalid_credentials']);
    if(kg_connected_release()){
        require_once dirname(__DIR__).'/src/Json/AccountApi.php';
        \KrishiGo\Json\AccountApi::rate('login',strtolower($username),20,900);
    }
    kg_begin_session();
    $attempts = (int)($_SESSION['failed_logins'] ?? 0);
    $firstAttempt = (int)($_SESSION['first_failure_at'] ?? time());
    if (time() - $firstAttempt > 900) { $attempts = 0; $firstAttempt = time(); }
    if ($attempts >= 5) kg_json(429, ['error' => 'temporarily_blocked']);
    $account=kg_stage_account($username);
    $valid = password_verify($password,$account['hash']??'$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.') && $account!==null && $account['active'];
    if (!$valid) {
        $_SESSION['failed_logins'] = $attempts + 1;
        $_SESSION['first_failure_at'] = $firstAttempt;
        kg_json(401, ['error' => 'invalid_credentials']);
    }
    session_regenerate_id(true);
    $_SESSION['identity'] = ['name' => $account['name'], 'role' => $account['role']];
    $_SESSION['credential_revision']=hash('sha256',$account['hash']);
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
    unset($_SESSION['failed_logins'], $_SESSION['first_failure_at']);
    kg_json(200, ['identity' => kg_identity(), 'csrf_token' => $_SESSION['csrf'], 'staging_only' => true]);
}
if ($method === 'POST' && $path === '/api/v1/auth/logout') {
    kg_check_csrf();
    kg_begin_session();
    $_SESSION = [];
    session_regenerate_id(true);
    kg_json(200, ['ok' => true]);
}
// No real marketplace writes, moderation decisions, user registration, uploads, or diagnoses.
$protected = ['/api/v1/marketplace/listings', '/api/v1/community/posts', '/api/v1/buyers/requirements', '/api/v1/services', '/api/v1/plant-cases', '/api/v1/admin/moderation', '/api/v1/admin/review-cases', '/api/v1/onboarding', '/api/v1/enquiries'];
if (in_array($path, $protected, true) && in_array($method, ['POST','PUT','PATCH','DELETE'], true)) {
    kg_json(501, ['error' => 'writes_disabled_in_staging']);
}
kg_json(404, ['error' => 'not_found']);
