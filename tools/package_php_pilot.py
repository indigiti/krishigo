#!/usr/bin/env python3
"""Create an opt-in, *separate* DigiOps-compatible protected JSON pilot package.
NEVER overwrites the default digiops-release artifact. No databases or credentials.
"""
from __future__ import annotations
import argparse
import json
import os
import shutil
from datetime import datetime, timezone
from pathlib import Path
from package_digiops import package as package_static
from package_staging import ROOT

SRC = ROOT / 'apps' / 'api-php'
BACKEND = (
    'public/index.php', 'src/Core.php', 'src/Json/AccountApi.php', 'src/Json/RuntimeHealth.php', 'bin/runtime_check.py', 'src/Json/PersonalWorkspace.php', 'src/Json/TradeApi.php', 'src/Json/EditorialContent.php', 'src/Json/Community.php', 'src/Json/ResourceCatalog.php', 'bin/resource_import.py', 'src/Json/MediaApi.php', 'src/Json/WeatherApi.php', 'src/Json/PublicWeather.php', 'fixtures/weather-cities.json', 'src/Json/ServiceBoard.php', 'src/Json/CivicWorkflows.php', 'src/Json/CropHistory.php', 'src/Json/KnowledgeAssistant.php',
    'src/Modules/Registry.php',
    'src/Json/Api.php', 'src/Json/Doctor.php',
    'src/Json/Services.php', 'src/Json/Store.php', 'src/Json/WorkflowRepository.php', 'src/Json/RecordGuid.php', 'src/Json/FarmWorkspace.php',
    'src/Json/Queue.php', 'src/Json/ModuleDrafts.php', 'src/Json/LiveMandi.php',
    'src/Json/InputContracts.php', 'src/Json/Inputs.php',
    'src/Json/MarketData.php', 'src/Json/Sugar360Admin.php', 'src/Json/MarketRuntime.php', 'bin/market_runtime.py', 'bin/market_doctor.py', 'src/Json/PublicMarket.php', 'src/Json/MarketSync.php', 'src/Json/MarketFallback.php', 'src/Json/PunePhpFallback.php', 'bin/market_launch.py', 'bin/market_import.py', 'bin/market_sync.py', 'bin/native_market/__init__.py', 'bin/native_market/pune.py', 'bin/native_market/national.py', 'bin/native_market/sugar.py', 'bin/sugar360_import.py', 'bin/sugar360_locations.py', 'bin/sugar360_inbox.py', 'bin/native_market/config.json', 'bin/native_market/commodity_map.json',
    'src/Json/CommodityData.php', 'bin/commodity_import.py', 'bin/provision_runtime.py', 'fixtures/commodity-exchanges.json',
    'fixtures/catalog.json', 'fixtures/module-registry.json', 'fixtures/official-sources.json',
    'fixtures/module-workflow-contracts.json', 'src/Json/Contracts.php',
)

FRONT = r'''<?php
declare(strict_types=1);
header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');
// The private code path comes from trusted *server* configuration, never a request.
if (getenv('KRISHIGO_API_MODE') !== 'staging' ||
    getenv('KRISHIGO_JSON_WORKFLOWS') !== 'enabled' ||
    getenv('KRISHIGO_STAGE_AUTH') !== 'enabled') {
    http_response_code(503);
    header('Content-Type: application/json');
    echo '{"error":"protected_staging_api_inactive"}';
    exit;
}
$env = getenv('KRISHIGO_PRIVATE_APP_ROOT');
$root = is_string($env) && $env !== '' ? realpath($env) : false;
if ($root === false || !is_dir($root) || !is_dir($root . '/api-service')) {
    http_response_code(503);
    header('Content-Type: application/json');
    echo '{"error":"private_runtime_unavailable"}';
    exit;
}
$public = realpath((string)($_SERVER['DOCUMENT_ROOT'] ?? ''));
if ($public === false || $root === $public || str_starts_with($root, $public . DIRECTORY_SEPARATOR)) {
    http_response_code(503);
    header('Content-Type: application/json');
    echo '{"error":"private_root_must_be_outside_document_root"}';
    exit;
}
$file = realpath($root . '/api-service/public/index.php');
if ($file === false || !str_starts_with($file, $root . DIRECTORY_SEPARATOR . 'api-service' . DIRECTORY_SEPARATOR)) {
    http_response_code(503);
    header('Content-Type: application/json');
    echo '{"error":"private_router_unavailable"}';
    exit;
}
$uri = (string)($_SERVER['REQUEST_URI'] ?? '');
$path = parse_url($uri, PHP_URL_PATH);
$prefix = '/krishigo/api/v1';
if (!is_string($path) || ($path !== $prefix && !str_starts_with($path, $prefix . '/'))) {
    http_response_code(404);
    exit;
}
$tail = substr($path, strlen($prefix));
$query = parse_url($uri, PHP_URL_QUERY);
$_SERVER['REQUEST_URI'] = '/api/v1' . $tail . (is_string($query) && $query !== '' ? '?' . $query : '');
require $file;
'''
CONNECTED_BOOTSTRAP = r'''
// Connected release only: fixed DigiOps sibling location, or an explicit trusted root.
// A missing/invalid activation marker does not enable the runtime.
$kgPublic = realpath((string)($_SERVER['DOCUMENT_ROOT'] ?? ''));
$kgRootEnv = getenv('KRISHIGO_PRIVATE_APP_ROOT');
// Resolve the installed public application path from this trusted entrypoint, not request input.
$kgInstalledWeb=realpath(dirname(__DIR__,3));
$kgCandidate = is_string($kgRootEnv) && $kgRootEnv !== '' ? $kgRootEnv :
    ($kgInstalledWeb!==false&&basename($kgInstalledWeb)==='public_html'&&$kgPublic!==false&&($kgPublic===$kgInstalledWeb||$kgPublic===$kgInstalledWeb.'/krishigo') ? dirname($kgInstalledWeb).'/private_html/krishigo' :
    ($kgPublic!==false&&basename($kgPublic)==='public_html'?dirname($kgPublic).'/private_html/krishigo':''));

$kgRoot = $kgCandidate !== '' ? realpath($kgCandidate) : false;
if($kgRoot!==false&&$kgInstalledWeb!==false&&basename($kgInstalledWeb)==='public_html'&&($kgRoot===$kgInstalledWeb||str_starts_with($kgRoot,$kgInstalledWeb.'/')||str_starts_with($kgInstalledWeb,$kgRoot.'/')))$kgRoot=false;
if ($kgRoot !== false && $kgPublic !== false && $kgRoot !== $kgPublic &&
    !str_starts_with($kgRoot, $kgPublic.DIRECTORY_SEPARATOR) &&
    !str_starts_with($kgPublic, $kgRoot.DIRECTORY_SEPARATOR) &&
    is_dir($kgRoot.'/api-service') && realpath($kgRoot.'/api-service') === $kgRoot.'/api-service') {
    $kgState = $kgRoot.'/host-state';
    $kgMarker = $kgState.'/activation.json';
    $kgAccounts = $kgState.'/accounts.json';
    $kgSafeDir = static function(string $p):bool {
        return is_dir($p) && !is_link($p) && realpath($p)===$p && (fileperms($p)&0077)===0;
    };
    $kgSafeFile = static function(string $p,int $max):bool {
        return is_file($p) && !is_link($p) && realpath($p)===$p && (fileperms($p)&0077)===0 && filesize($p)<=$max;
    };
    $kgMarketReady=false;
    // Independent market storage; existing account settings are not touched.
    $kgMarketRuntime=realpath($kgRoot.'/api-service/src/Json/MarketRuntime.php');
    if($kgMarketRuntime===$kgRoot.'/api-service/src/Json/MarketRuntime.php'){
        require_once $kgMarketRuntime;
        $kgRequestPath=parse_url((string)($_SERVER['REQUEST_URI']??''),PHP_URL_PATH);
        $kgMarketReady=\KrishiGo\Json\MarketRuntime::configure($kgRoot,$kgPublic,is_string($kgRequestPath)&&(str_starts_with($kgRequestPath,'/krishigo/api/v1/public-markets/')||str_starts_with($kgRequestPath,'/krishigo/api/v1/staging/commodities/')||str_starts_with($kgRequestPath,'/krishigo/api/v1/staging/market-data/')));
    }
    if (function_exists('putenv') && $kgSafeDir($kgState) && $kgSafeDir($kgState.'/json') && $kgSafeFile($kgMarker,4096) && $kgSafeFile($kgAccounts,262144)) {
        try {
            $kgActivation = json_decode((string)file_get_contents($kgMarker),true,8,JSON_THROW_ON_ERROR);
            if ($kgActivation === ['schema'=>1,'active'=>true]) {
                // Host env overrides these defaults, including explicit disabled values.
                $kgDefaults = [
                    'KRISHIGO_PRIVATE_APP_ROOT'=>$kgRoot,
                    'KRISHIGO_PUBLIC_ROOT'=>$kgPublic,
                    'KRISHIGO_API_MODE'=>'staging',
                    'KRISHIGO_STAGE_AUTH'=>'enabled',
                    'KRISHIGO_JSON_WORKFLOWS'=>'enabled',
                    'KRISHIGO_STAGE_ACCOUNTS_FILE'=>$kgAccounts,
                    'KRISHIGO_JSON_STORE_DIR'=>$kgState.'/json',
                    'KRISHIGO_JSON_REGISTRATION'=>'enabled',
                    'KRISHIGO_JSON_TRADE'=>'enabled',
                    'KRISHIGO_JSON_EDITORIAL'=>'enabled',
                    'KRISHIGO_JSON_BOARDS'=>'enabled',
                ];
                // Do not automatically republish existing editorial collections.
                $kgLibrary=$kgState.'/public-library.json';
                if($kgSafeFile($kgLibrary,4096)&&json_decode((string)file_get_contents($kgLibrary),true)===['schema'=>1,'enabled'=>true])$kgDefaults['KRISHIGO_PUBLIC_LIBRARY']='enabled';
                foreach ($kgDefaults as $kgKey=>$kgValue) if (getenv($kgKey)===false) putenv($kgKey.'='.$kgValue);
            }
        } catch (\Throwable $e) { /* fail closed; no configuration details sent to browser */ }
    }
}
// Public routes remain read-only and separate from the authentication bootstrap.
$kgPath=parse_url((string)($_SERVER['REQUEST_URI']??''),PHP_URL_PATH);
$kgLicensedRoutes=['/krishigo/api/v1/staging/market-data/rates'=>'MarketData','/krishigo/api/v1/staging/commodities/registry'=>'CommodityData','/krishigo/api/v1/staging/commodities/rates'=>'CommodityData'];
if(is_string($kgPath)&&isset($kgLicensedRoutes[$kgPath])&&($_SERVER['REQUEST_METHOD']??'')==='GET'){
    $kgRegistryOnly=$kgPath==='/krishigo/api/v1/staging/commodities/registry';
    $kgPublicLicensed=getenv('KRISHIGO_PUBLIC_LICENSED_MARKETS')==='enabled';
    // Existing protected reads remain available to authenticated users when public sharing is off.
    if($kgRegistryOnly||$kgPublicLicensed){
        if($kgRoot===false||$kgPublic===false||$kgRoot===$kgPublic||str_starts_with($kgRoot,$kgPublic.'/')||str_starts_with($kgPublic,$kgRoot.'/')||($kgInstalledWeb!==false&&str_starts_with($kgRoot,$kgInstalledWeb.'/'))){
            http_response_code(503);header('Content-Type: application/json');echo '{"error":"private_runtime_unavailable"}';exit;
        }
        $kgClass=$kgLicensedRoutes[$kgPath];$kgFile=$kgRoot.'/api-service/src/Json/'.$kgClass.'.php';
        $kgCore=$kgRoot.'/api-service/src/Core.php';$kgRegistry=$kgRoot.'/api-service/src/Modules/Registry.php';
        if(realpath($kgFile)!==$kgFile||realpath($kgCore)!==$kgCore||realpath($kgRegistry)!==$kgRegistry){http_response_code(503);header('Content-Type: application/json');echo '{"error":"private_router_unavailable"}';exit;}
        require_once $kgCore;require_once $kgRegistry;require_once $kgFile;
        $kgClass='KrishiGo\\Json\\'.$kgClass;
        $kgClass::dispatch('GET',substr($kgPath,strlen('/krishigo')));
    }
    if(getenv('KRISHIGO_API_MODE')!=='staging'||getenv('KRISHIGO_STAGE_AUTH')!=='enabled'||getenv('KRISHIGO_JSON_WORKFLOWS')!=='enabled'){
        http_response_code(503);header('Content-Type: application/json');echo '{"error":"licensed_market_not_configured"}';exit;
    }
}
if(is_string($kgPath)&&str_starts_with($kgPath,'/krishigo/api/v1/public-weather/')){
    $kgWeather=$kgRoot!==false?realpath($kgRoot.'/api-service/src/Json/PublicWeather.php'):false;
    if($kgPublic===false||$kgWeather===false||$kgWeather!==$kgRoot.'/api-service/src/Json/PublicWeather.php'||$kgRoot===$kgPublic||str_starts_with($kgRoot,$kgPublic.'/')||str_starts_with($kgPublic,$kgRoot.'/')){
        http_response_code(503);header('Content-Type: application/json');echo '{"error":"weather_runtime_unavailable"}';exit;
    }
    require_once $kgWeather;
    \KrishiGo\Json\PublicWeather::dispatch($kgPath,$kgRoot,$kgPublic);
}
if(is_string($kgPath)&&str_starts_with($kgPath,'/krishigo/api/v1/public-markets/')){
    if($kgRoot===false||$kgPublic===false||$kgRoot===$kgPublic||str_starts_with($kgRoot,$kgPublic.DIRECTORY_SEPARATOR)||str_starts_with($kgPublic,$kgRoot.DIRECTORY_SEPARATOR)){
        http_response_code(503);header('Content-Type: application/json');echo '{"error":"market_private_runtime_unavailable"}';exit;
    }
    $kgReader=realpath($kgRoot.'/api-service/src/Json/PublicMarket.php');
    if($kgReader!==$kgRoot.'/api-service/src/Json/PublicMarket.php'){
        http_response_code(503);header('Content-Type: application/json');echo '{"error":"published_market_unavailable"}';exit;
    }
    if(empty($kgMarketReady)){
        http_response_code(503);header('Content-Type: application/json');
        $kgError=['error'=>'market_storage_or_configuration_unavailable'];
        if($kgPath==='/krishigo/api/v1/public-markets/status')$kgError['reason']=class_exists('KrishiGo\\Json\\MarketRuntime')?\KrishiGo\Json\MarketRuntime::failure():'runtime_payload_missing';
        echo json_encode($kgError);exit;
    }
    require_once $kgReader;
    \KrishiGo\Json\PublicMarket::dispatch($kgPath,$kgRoot,$kgPublic);
}
'''
CHILD_RULES = '''Options -Indexes
DirectoryIndex index.php
<IfModule mod_rewrite.c>
 RewriteEngine On
 RewriteBase /krishigo/api/v1/
 RewriteRule ^index\\.php$ - [L]
 RewriteRule ^.*$ index.php [L]
</IfModule>
<IfModule mod_headers.c>
 Header always set Cache-Control "private, no-store"
 Header always set X-Content-Type-Options "nosniff"
 Header always set X-Robots-Tag "noindex, nofollow"
</IfModule>
'''

def package(destination: Path, connected: bool = False) -> dict:
    destination = destination.resolve()
    if destination == SRC.resolve() or SRC.resolve() in destination.parents:
        raise ValueError('Output must not be inside API source')
    from package_staging import DIST
    marker = '<meta name="krishigo-build" content="connected-json">'
    marked = marker in (DIST / 'index.html').read_text(encoding='utf-8')
    if marked != connected:
        raise ValueError('Frontend build mode does not match protected package mode')
    info = package_static(destination)
    public = destination / 'public'
    private = destination / 'private' / 'api-service'
    payload = tuple(p for p in BACKEND if not connected or p != 'fixtures/catalog.json')
    for relative in payload:
        source = ROOT / 'apps/web/src/config' / Path(relative).name if relative in ('fixtures/official-sources.json','fixtures/weather-cities.json') else SRC / relative
        if not source.is_file() or source.is_symlink():
            raise ValueError('Missing or unsafe private source: ' + relative)
        target = private / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
    api = public / 'api' / 'v1'
    api.mkdir(parents=True, exist_ok=True)
    entry = FRONT.replace('declare(strict_types=1);', "declare(strict_types=1);\ndefine('KG_CONNECTED_RELEASE', true);\n"+CONNECTED_BOOTSTRAP, 1) if connected else FRONT
    (api / 'index.php').write_text(entry, encoding='utf-8')
    (api / '.htaccess').write_text(CHILD_RULES, encoding='utf-8')
    apache = public / '.htaccess'
    rules = apache.read_text(encoding='utf-8')
    needle = ' RewriteCond %{REQUEST_FILENAME} !-f'
    if needle not in rules:
        raise ValueError('Unexpected SPA rewrite rules; refusing to expose API incorrectly')
    rules = rules.replace(needle, ' RewriteRule ^api/v1(/|$) - [L]\n' + needle, 1)
    if connected:
        rules = rules.replace('geolocation=()', 'geolocation=(self)')
    apache.write_text(rules, encoding='utf-8')
    # Independent Sugar260 source/runtime stays separate from the connected API.
    if connected and (public / 'sugar260/index.html').is_file():
        independent = destination / 'private' / 'sugar260'
        for relative in ('php/store.php','php/import.php','ai/main.py','ai/requirements.txt'):
            source = ROOT / 'sugar260' / relative
            if not source.is_file() or source.is_symlink():
                raise ValueError('Missing or unsafe Sugar260 runtime: ' + relative)
            target = independent / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
        (independent / 'data').mkdir(mode=0o700, exist_ok=True)
        endpoint = public / 'sugar260/api'
        endpoint.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / 'sugar260/php/index.php', endpoint / 'index.php')
    meta = json.loads((destination / 'RELEASE.json').read_text())
    meta.update({
        'version': 'm14-protected-pilot',
        'private': 'private',
        'apiMode': 'staging-opt-in',
        'requiresPrivateRootEnv': 'KRISHIGO_PRIVATE_APP_ROOT',
        'publicWritesEnabledByDefault': False,
        'requiresProtectedHostAcceptance': True,
        'database': 'none',
    })
    if connected:
        meta.update({'version': 'm41-m60-connected-json-candidate', 'dataMode': 'connected-json',
                     'providerVerification': 'required', 'operationalStatus': 'protected-pilot'})
        (public / 'STAGING_ONLY.txt').write_text(
            'Protected JSON candidate. No database, real commerce or diagnosis. '
            'Mandi provider requires separate authorized host configuration.\n', encoding='utf-8')
    (destination / 'RELEASE.json').write_text(json.dumps(meta, indent=2)+'\n')
    return {'destination': str(destination), 'private_files': len(payload),
            'public_api_bootstrap': 'public/api/v1/index.php',
            'source_sha': os.getenv('GITHUB_SHA', 'local'),
            'static_files': info['publicFiles']}

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--connected', action='store_true')
    args = parser.parse_args()
    print(json.dumps(package(args.output, connected=args.connected), indent=2))
