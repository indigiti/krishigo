"""Exercise the packaged connected entrypoint with no feature env variables."""
import http.cookiejar
import importlib.util
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from unittest.mock import patch
from package_php_pilot import package

class ConnectedRuntime(unittest.TestCase):
 def test_operator_provision_and_fail_closed(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);bundle=root/'bundle';package(bundle,connected=True)
   public=root/'public_html';public.mkdir()
   shutil.move(str(bundle/'public'),str(public/'krishigo'))
   private=root/'private_html'/'krishigo';private.parent.mkdir()
   shutil.move(str(bundle/'private'),str(private))
   env={k:v for k,v in os.environ.items() if not k.startswith('KRISHIGO_')}
   env['KRISHIGO_ALLOW_HTTP_LOCAL']='1'
   env['KRISHIGO_VISITOR_SYNC']='disabled' # never contact real upstream in CI
   sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
   front=public/'krishigo/api/v1/index.php'
   server=subprocess.Popen(['php','-S',f'127.0.0.1:{port}','-t',str(public),str(front)],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
   client=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
   def request(path,body=None,token=None):
    headers={'Accept':'application/json','Content-Type':'application/json'}
    if token:headers['X-CSRF-Token']=token
    req=urllib.request.Request(f'http://127.0.0.1:{port}/krishigo/api/v1'+path,headers=headers,data=None if body is None else json.dumps(body).encode())
    try:
     with client.open(req,timeout=5) as r:return r.status,json.load(r)
    except urllib.error.HTTPError as e:
     with e:return e.code,json.load(e)
   try:
    for _ in range(80):
     try:code,_=request('/auth/csrf');break
     except OSError:time.sleep(.05)
    else:self.fail('PHP server unavailable')
    self.assertEqual(code,503)
    self.assertEqual(request('/ready')[0],503)
    self.assertEqual(request('/public-weather/locations')[0],200)
    self.assertEqual(request('/staging/commodities/registry')[0],200)
    self.assertEqual(request('/staging/commodities/rates?exchange=mcx')[1]['error'],'licensed_market_not_configured')
    self.assertEqual(request('/staging/market-data/rates?partition=sugar-wholesale')[1]['error'],'licensed_market_not_configured')
    self.assertEqual(request('/public-weather/forecast?location=invalid')[0],422)
    self.assertEqual(request('/public-weather/forecast?location=pune',{})[0],405)
    # Seed a controlled MET Norway model response in CI only; no external network.
    from datetime import datetime,timezone,timedelta
    now=datetime.now(timezone.utc);series=[{'time':(now+timedelta(hours=i)).strftime('%Y-%m-%dT%H:%M:%SZ'),'data':{'instant':{'details':{'air_temperature':20+i,'relative_humidity':60,'wind_speed':2}},'next_1_hours':{'summary':{'symbol_code':'cloudy'}}}} for i in range(8)]
    cache=private/'weather-state';cache.mkdir(mode=0o700)
    report=cache/'met-pune.json';report.write_text(json.dumps({'schema':1,'retrieved':int(now.timestamp()),'expires':int(now.timestamp())+1800,'raw':{'properties':{'meta':{'units':{'air_temperature':'celsius','relative_humidity':'%','wind_speed':'m/s'}},'timeseries':series}}}));report.chmod(0o600)
    code,forecast=request('/public-weather/forecast?location=pune');self.assertEqual(code,200);self.assertEqual(forecast['source'],'MET Norway');self.assertEqual(forecast['current']['humidity'],60)
    self.assertEqual(request('/auth/csrf')[0],503)
    code,market=request('/public-markets/latest');self.assertEqual(code,200);self.assertEqual(market['data']['records'],[])
    self.assertTrue((private/'market-state').is_dir())
    self.assertEqual((private/'market-state').stat().st_mode&0o777,0o700)
    code,health=request('/public-markets/status');self.assertEqual(code,200);self.assertEqual(health['pune_feeds_configured'],19);self.assertEqual(health['pune_feeds_published'],0)
    self.assertTrue(health['sources']['pune']['configured'])
    self.assertFalse(health['sources']['sugar-wholesale']['configured'])
    self.assertEqual(request('/public-markets/status',{})[0],405)
    self.assertFalse((private/'host-state').exists())
    (private/'market-state').chmod(0o755)
    self.assertEqual(request('/public-markets/latest')[0],503)
    code,diagnosis=request('/public-markets/status');self.assertEqual(code,503);self.assertEqual(diagnosis['reason'],'storage_permissions_or_ownership')
    (private/'market-state').chmod(0o700)
    self.assertEqual(request('/auth/csrf')[0],503)
    spec=importlib.util.spec_from_file_location('provision_runtime',private/'api-service/bin/provision_runtime.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    password='CI-'+secrets.token_hex(16)
    with patch.dict(os.environ,env,clear=True):
     self.assertTrue(module.provision(private,public,'ci-admin',password)['ok'])
     with self.assertRaises(ValueError):module.provision(private,public,'other-admin',password)
    code,readiness=request('/ready');self.assertEqual(code,200);self.assertEqual(readiness,{'ok':True,'service':'krishigo-api'})
    code,csrf=request('/auth/csrf');self.assertEqual(code,200)
    code,library=request('/content-library/schemes?scope=published');self.assertEqual(code,200);self.assertEqual(library['items'],[])
    self.assertEqual(request('/content-library/schemes?scope=review')[0],401)
    self.assertEqual(request('/content-library/finance?scope=published')[0],401)
    self.assertEqual(request('/trade/offers')[0],200)
    self.assertEqual(request('/trade/offers?scope=mine')[0],401)
    self.assertEqual(request('/trade/enquiries')[0],401)
    self.assertEqual(request('/service-board/13/schema')[0],200)
    self.assertEqual(request('/service-board/13/listings')[0],200)
    self.assertEqual(request('/service-board/13/listings?scope=mine')[0],401)
    self.assertEqual(request('/service-board/13/requests')[0],401)
    self.assertEqual(request('/community-discussions')[0],200)
    self.assertEqual(request('/community-discussions?scope=review')[0],401)
    self.assertEqual(request('/community-discussions?scope=mine')[0],401)
    self.assertEqual(request('/community-discussions',{'topic':'Not permitted'})[0],401)
    self.assertEqual(request('/fpo')[0],200)
    self.assertEqual(request('/fpo?scope=mine')[0],401)
    self.assertEqual(request('/recognition')[0],200)
    self.assertEqual(request('/admin/service-readiness')[0],401)
    code,report=request('/public-markets/latest');self.assertEqual(code,200);self.assertEqual(report['data']['records'],[])
    self.assertEqual(request('/public-markets/mandis/invalid/rates')[0],404)
    # Only the published allowlisted fields may leave private storage.
    markets=private/'market-state'
    row={'market_id':'main-market-yard','market':'CI Market','commodity':'CI Onion','unit':'kg','report_date':'2025-01-01','min':10,'max':20,'price':15,'price_type':'average','source':'Pune APMC','private_test_field':'must not leak'}
    (markets/'pune.json').write_text(json.dumps({'schema':1,'partition':'pune','records':[row]}))
    code,report=request('/public-markets/latest');self.assertEqual(code,200)
    self.assertEqual(report['data']['records'][0]['average'],15)
    self.assertNotIn('private_test_field',report['data']['records'][0])
    code,login=request('/auth/login',{'username':'ci-admin','password':password},csrf['csrf_token']);self.assertEqual(code,200)
    code,health=request('/admin/service-readiness');self.assertEqual(code,200)
    self.assertTrue(next(x for x in health['services'] if x['name']=='Marketplace trade')['configured'])
    self.assertTrue(next(x for x in health['services'] if x['name']=='Service listings')['configured'])
    self.assertTrue(next(x for x in health['services'] if x['name']=='Knowledge retrieval')['configured'])
    self.assertFalse(next(x for x in health['services'] if x['name']=='AI-generated answers')['configured'])
    self.assertEqual(request('/admin/module-controls')[0],200)
    # The three previously unavailable screens must reach genuine protected workflows.
    self.assertEqual(request('/trade/offers')[0],200)
    self.assertEqual(request('/service-board/13/schema')[0],200)
    self.assertEqual(request('/service-board/13/listings')[0],200)
    code,answer=request('/knowledge-assistant/query',{'query':'irrigation water','generate':False},login['csrf_token']);self.assertEqual(code,200)
    self.assertEqual(answer['sources'],[]);self.assertFalse(answer['generated'])
    marker=private/'host-state/activation.json';marker.chmod(0o644)
    self.assertEqual(request('/auth/csrf')[0],503)
    self.assertEqual(request('/public-markets/latest')[0],200)
    self.assertEqual(request('/public-markets/latest')[1]['data']['records'][0]['average'],15)
   finally:
    server.terminate();server.wait(timeout=5)

if __name__=='__main__':unittest.main()
