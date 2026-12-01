"""Exercise the *packaged* public PHP entrypoint with private PHP payload via localhost."""
import http.cookiejar
import base64
import datetime
import hashlib
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from package_php_pilot import package

PWD='staging-pilot-'+secrets.token_hex(10)
PWD_HASH=subprocess.check_output(
 ['php','-r','echo password_hash($argv[1],PASSWORD_DEFAULT);',PWD],text=True).strip()

class PilotHTTP(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.temp=tempfile.TemporaryDirectory()
  cls.folder=Path(cls.temp.name)/'pilot'
  package(cls.folder)
  cls.storage=cls.folder/'private'/'runtime'
  cls.storage.mkdir()
  cls.market=cls.folder/'private'/'markets';cls.market.mkdir(mode=0o700);(cls.market/'history').mkdir(mode=0o700)
  cls.media=cls.folder/'private'/'media';cls.media.mkdir(mode=0o700)
  cls.accounts=cls.folder/'private'/'accounts.json'
  cls.roster={'schema':1,'accounts':[
   {'username':'pilot-admin','password_hash':PWD_HASH,'role':'admin','active':True},
   {'username':'pilot-farmer','password_hash':PWD_HASH,'role':'farmer','active':True},
   {'username':'pilot-buyer','password_hash':PWD_HASH,'role':'buyer','active':True},
   {'username':'pilot-editor','password_hash':PWD_HASH,'role':'editor','active':True},
   {'username':'pilot-fpo','password_hash':PWD_HASH,'role':'fpo','active':True}]}
  cls.accounts.write_text(json.dumps(cls.roster));cls.accounts.chmod(0o600)
  sock=socket.socket();sock.bind(('127.0.0.1',0));cls.port=sock.getsockname()[1];sock.close()
  cls.base='http://127.0.0.1:'+str(cls.port)
  env=dict(os.environ,
   KRISHIGO_API_MODE='staging',
   KRISHIGO_STAGE_AUTH='enabled',
   KRISHIGO_JSON_WORKFLOWS='enabled',
   KRISHIGO_MANDI_ENABLED='disabled',
   KRISHIGO_CONNECTED_RELEASE='enabled',
   KRISHIGO_JSON_REGISTRATION='enabled',
   KRISHIGO_JSON_TRADE='enabled',
   KRISHIGO_JSON_EDITORIAL='enabled',
   KRISHIGO_PUBLIC_LIBRARY='enabled',
   KRISHIGO_JSON_MEDIA='enabled',
   KRISHIGO_WEATHER_ENABLED='disabled',
   KRISHIGO_MARKET_IMPORT='enabled',
   KRISHIGO_MARKET_SYNC='enabled',
   KRISHIGO_OGD_API_KEY='ci-only-no-external-requests',
   KRISHIGO_VISITOR_SYNC='disabled',
   KRISHIGO_SUGAR_AUTOMATIC='disabled',
   KRISHIGO_MARKET_DATA_DIR=str(cls.market),
   KRISHIGO_PUBLIC_ROOT=str(cls.folder/'public'),
   KRISHIGO_JSON_BOARDS='enabled',
   KRISHIGO_MEDIA_DIR=str(cls.media),
   KRISHIGO_STAGE_ACCOUNTS_FILE=str(cls.accounts),
   KRISHIGO_STAGE_USERNAME='pilot-admin',
   KRISHIGO_STAGE_PASSWORD_HASH=PWD_HASH,
   KRISHIGO_STAGE_ROLE='admin',
   KRISHIGO_ALLOW_HTTP_LOCAL='1',
   KRISHIGO_PRIVATE_APP_ROOT=str(cls.folder/'private'),
   KRISHIGO_JSON_STORE_DIR=str(cls.storage))
  cls.process=subprocess.Popen(
   ['php','-S',f'127.0.0.1:{cls.port}','-t',str(cls.folder/'public'),
    str(cls.folder/'public/api/v1/index.php')],
   env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  for _ in range(80):
   try:
    with urllib.request.urlopen(cls.base+'/krishigo/api/v1/auth/csrf',timeout=.25):
     break
   except Exception:time.sleep(.05)
 @classmethod
 def tearDownClass(cls):
  cls.process.terminate();cls.process.wait(timeout=5);cls.temp.cleanup()
 def setUp(self):
  # Independent rate-limit windows per isolated HTTP test; no production reset route.
  rate=self.storage/'account-rate.json'
  if rate.exists():rate.unlink()
  self.client=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
 def request(self,method,path,payload=None,csrf=None,key=None):
  headers={'Content-Type':'application/json','Accept':'application/json'}
  if csrf:headers['X-CSRF-Token']=csrf
  if key:headers['Idempotency-Key']=key
  req=urllib.request.Request(self.base+'/krishigo/api/v1'+path,method=method,headers=headers,
     data=None if payload is None else json.dumps(payload).encode())
  try:
   with self.client.open(req,timeout=6) as reply:return reply.status,json.load(reply)
  except urllib.error.HTTPError as err:
   with err:return err.code,json.load(err)
 def test_real_bootstrap_and_protected_doctor(self):
  code,csrf=self.request('GET','/auth/csrf')
  self.assertEqual(code,200)
  token=csrf['csrf_token']
  code,_=self.request('GET','/staging/operations/doctor')
  self.assertEqual(code,401)
  code,_=self.request('POST','/auth/login',{'username':'pilot-admin','password':PWD})
  self.assertEqual(code,419)
  code,login=self.request('POST','/auth/login',{'username':'pilot-admin','password':PWD},token)
  self.assertEqual(code,200)
  code,doctor=self.request('GET','/staging/operations/doctor')
  self.assertEqual(code,200)
  self.assertEqual(doctor['status'],'healthy')
  self.assertEqual(doctor['database'],'none')
  self.assertEqual(doctor['summary']['diagnostic_domains'],6)
  code,modules=self.request('GET','/admin/module-controls')
  self.assertEqual(code,200)
  self.assertEqual(len(modules['modules']),25)
  code,mandi=self.request('GET','/mandi/daily')
  self.assertEqual(code,503)
  self.assertEqual(mandi['error'],'mandi_feed_disabled')
  code,unknown=self.request('GET','/not-a-real-endpoint')
  self.assertEqual(code,404)
  self.assertEqual(unknown['error'],'not_found')
 def sign_in(self,name):
  self.client=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
  code,csrf=self.request('GET','/auth/csrf');self.assertEqual(code,200)
  code,login=self.request('POST','/auth/login',{'username':name,'password':PWD},csrf['csrf_token'])
  self.assertEqual(code,200);return login['csrf_token']
 def test_farm_fields_persist_and_isolate(self):
  base='/staging/farm-fields'
  token=self.sign_in('pilot-farmer')
  fields={'name':'test plot','district':'Pune','crop':'Onion','area_sqm':500}
  code,new=self.request('POST',base,fields,token,'farm-http-test-key-0001')
  self.assertEqual(code,201);record=new['item'];identifier=record['id']
  code,mine=self.request('GET',base+'?page=1');self.assertEqual(code,200);self.assertEqual(mine['total'],1)
  admin=self.sign_in('pilot-admin')
  code,other=self.request('GET',base);self.assertEqual(code,200);self.assertEqual(other['total'],0)
  code,_=self.request('PATCH',base+'/'+str(identifier),dict(fields,revision=1),admin);self.assertEqual(code,404)
  self.sign_in('pilot-buyer')
  code,_=self.request('GET',base);self.assertEqual(code,403)
  token=self.sign_in('pilot-farmer')
  code,changed=self.request('PATCH',base+'/'+str(identifier),dict(fields,revision=1,crop='Tomato'),token)
  self.assertEqual(code,200);self.assertEqual(changed['item']['fields']['revision'],2)
  code,_=self.request('PATCH',base+'/'+str(identifier),dict(fields,revision=1),token);self.assertEqual(code,409)
  code,archived=self.request('PATCH',base+'/'+str(identifier),dict(fields,revision=2,status='archived'),token)
  self.assertEqual(code,200);self.assertEqual(archived['item']['fields']['status'],'archived')
  code,_=self.request('GET',base+'?page=0');self.assertEqual(code,422)
 def test_account_registration_and_privacy(self):
  code,_=self.request('GET','/marketplace/listings');self.assertEqual(code,404)
  code,_=self.request('GET','/staging/records/marketplace');self.assertEqual(code,401)
  code,csrf=self.request('GET','/auth/csrf');self.assertEqual(code,200)
  token=csrf['csrf_token']
  user={'username':'new-farmer','display_name':'Test Farmer','password':PWD,'role':'farmer'}
  code,_=self.request('POST','/auth/register',dict(user,role='admin'),token);self.assertEqual(code,422)
  code,registered=self.request('POST','/auth/register',user,token);self.assertEqual(code,201)
  self.assertEqual(registered['status'],'pending_admin_approval')
  code,_=self.request('POST','/auth/login',{'username':user['username'],'password':PWD},token);self.assertEqual(code,401)
  admin=self.sign_in('pilot-admin')
  code,accounts=self.request('GET','/admin/accounts');self.assertEqual(code,200)
  self.assertNotIn('password_hash',str(accounts))
  self.assertTrue(next(x for x in accounts['accounts'] if x['username']=='new-farmer')['guid'])
  code,_=self.request('POST','/admin/accounts',{'username':'new-farmer','active':True},admin);self.assertEqual(code,200)
  token=self.sign_in('new-farmer')
  code,_=self.request('GET','/admin/accounts');self.assertEqual(code,403)
  code,profile=self.request('PATCH','/account/profile',{'display_name':'Updated name','district':'Pune','language':'mr'},token);self.assertEqual(code,200)
  self.assertEqual(profile['profile']['language'],'mr')
  token=self.sign_in('new-farmer')
  code,profile=self.request('GET','/account/profile');self.assertEqual(code,200);self.assertEqual(profile['profile']['display_name'],'Updated name')
  code,summary=self.request('GET','/account/dashboard');self.assertEqual(code,200);self.assertTrue(all(r['count']==0 for r in summary['collections']))
  code,_=self.request('POST','/account/password',{'current_password':PWD,'new_password':PWD+'-changed'},token);self.assertEqual(code,200)
  code,_=self.request('GET','/account/profile');self.assertEqual(code,401)
  admin=self.sign_in('pilot-admin')
  code,_=self.request('POST','/admin/accounts',{'username':'new-farmer','active':False},admin);self.assertEqual(code,200)
 def test_community_public_consent_and_moderation(self):
  path='/community-discussions'
  token=self.sign_in('pilot-farmer')
  fields={'topic':'CI public discussion','body':'CI test only, never deployed','category':'Crops'}
  code,_=self.request('POST',path,fields,token,'community-consent-test-0001');self.assertEqual(code,422)
  code,new=self.request('POST',path,dict(fields,public_consent=True),token,'community-consent-test-0002');self.assertEqual(code,201)
  guid=new['item']['guid']
  self.client=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
  code,rows=self.request('GET',path);self.assertEqual(code,200);self.assertEqual(rows['total'],0)
  self.assertEqual(self.request('GET',path+'?scope=mine')[0],401)
  self.assertEqual(self.request('POST',path,fields)[0],401)
  editor=self.sign_in('pilot-editor')
  code,_=self.request('POST',path+'/'+guid+'/review',{'decision':'approve','reason':'Reviewed test discussion'},editor);self.assertEqual(code,200)
  self.client=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
  code,rows=self.request('GET',path);self.assertEqual(code,200);self.assertEqual(rows['total'],1)
  self.assertEqual(set(rows['items'][0]),{'guid','status','created_at','fields'})
  self.assertEqual(set(rows['items'][0]['fields']),{'topic','body','category'})
 def test_trade_submission_review_and_enquiry(self):
  token=self.sign_in('pilot-farmer')
  code,new=self.request('POST','/trade/offers',{'crop':'Test Onion','district':'Pune','grade':'A','quantity_kg':100,'price_paise_kg':2500,'public_consent':True},token,'trade-test-key-offer-01')
  self.assertEqual(code,201);offer=new['item']['guid']
  code,market=self.request('GET','/trade/offers');self.assertEqual(code,200);self.assertEqual(market['total'],0)
  admin=self.sign_in('pilot-admin')
  code,_=self.request('POST','/trade/offers/'+offer+'/decision',{'decision':'publish','revision':1},admin,'trade-test-key-review-01');self.assertEqual(code,200)
  self.client=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
  code,public=self.request('GET','/trade/offers');self.assertEqual(code,200);self.assertEqual(public['total'],1);self.assertNotIn('owner',public['items'][0]);self.assertNotIn('public_browse',public['items'][0])
  self.assertEqual(self.request('GET','/trade/enquiries')[0],401)
  buyer=self.sign_in('pilot-buyer')
  code,market=self.request('GET','/trade/offers');self.assertEqual(code,200);self.assertEqual(market['total'],1);self.assertNotIn('owner',market['items'][0])
  code,new=self.request('POST','/trade/enquiries',{'offer_guid':offer,'quantity_kg':20,'message':'Test enquiry'},buyer,'trade-test-key-enquiry-01')
  self.assertEqual(code,201);enquiry=new['item']['guid'];self.assertFalse(new['binding_order'])
  admin=self.sign_in('pilot-admin')
  code,rows=self.request('GET','/trade/enquiries');self.assertEqual(code,200);self.assertEqual(rows['total'],0)
  token=self.sign_in('pilot-farmer')
  code,rows=self.request('GET','/trade/enquiries');self.assertEqual(code,200);self.assertEqual(rows['total'],1)
  code,reply=self.request('POST','/trade/enquiries/'+enquiry+'/decision',{'decision':'respond','revision':1,'response':'Test reply'},token,'trade-test-key-response-01')
  self.assertEqual(code,200);self.assertEqual(reply['item']['status'],'responded')
 def test_source_content_two_person_review(self):
  editor=self.sign_in('pilot-editor')
  fields={'title':'Test source item','summary':'Test-only summary','source_url':'https://example.org/report','source_date':'2025-01-01'}
  code,new=self.request('POST','/content-library/news',fields,editor,'content-test-key-0001');self.assertEqual(code,201)
  guid=new['item']['guid']
  self.client=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
  code,rows=self.request('GET','/content-library/news');self.assertEqual(code,200);self.assertEqual(rows['total'],0)
  code,_=self.request('GET','/content-library/news?scope=review');self.assertEqual(code,401)
  editor=self.sign_in('pilot-editor')
  code,_=self.request('POST','/content-library/news/'+guid+'/review',{'decision':'approve','reason':'Reviewed source test'},editor);self.assertEqual(code,403)
  self.sign_in('pilot-buyer')
  code,rows=self.request('GET','/content-library/news');self.assertEqual(code,200);self.assertEqual(rows['total'],0)
  admin=self.sign_in('pilot-admin')
  code,_=self.request('POST','/content-library/news/'+guid+'/review',{'decision':'approve','reason':'Reviewed source test'},admin);self.assertEqual(code,200)
  self.client=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
  code,rows=self.request('GET','/content-library/news');self.assertEqual(code,200);self.assertEqual(rows['total'],1);self.assertEqual(rows['items'][0]['status'],'published');self.assertEqual(set(rows['items'][0]),{'guid','status','created_at','fields'});self.assertEqual(set(rows['items'][0]['fields']),{'title','summary','source_url','source_date'})
  code,_=self.request('GET','/content-library/news?scope=mine');self.assertEqual(code,401)
  code,_=self.request('GET','/content-library/finance');self.assertEqual(code,401)
 def test_private_media_owner_isolation(self):
  token=self.sign_in('pilot-farmer')
  png=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lxoAAAAASUVORK5CYII=')
  boundary='kg-boundary-test-123'
  payload=('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="pixel.png"\r\nContent-Type: image/png\r\n\r\n').encode()+png+('\r\n--'+boundary+'--\r\n').encode()
  req=urllib.request.Request(self.base+'/krishigo/api/v1/account/media',method='POST',headers={'Content-Type':'multipart/form-data; boundary='+boundary,'X-CSRF-Token':token},data=payload)
  with self.client.open(req,timeout=6) as res:
   self.assertEqual(res.status,201);guid=json.load(res)['item']['guid']
  code,items=self.request('GET','/account/media');self.assertEqual(code,200);self.assertEqual(len(items['items']),1)
  with self.client.open(self.base+'/krishigo/api/v1/account/media/'+guid,timeout=6) as res:
   self.assertEqual(res.headers['Content-Type'],'application/octet-stream');self.assertEqual(res.read(),png)
  self.sign_in('pilot-buyer')
  code,_=self.request('GET','/account/media/'+guid);self.assertEqual(code,404)
  token=self.sign_in('pilot-farmer')
  code,_=self.request('DELETE','/account/media/'+guid,{},token);self.assertEqual(code,200)
 def test_rental_board_request_lifecycle(self):
  farmer=self.sign_in('pilot-farmer')
  fields={'name':'Test tractor','district':'Pune','rate_inr_day':1200,'available_from':'2027-01-01','description':'Test equipment','public_consent':True}
  code,new=self.request('POST','/service-board/10/listings',fields,farmer,'board-test-listing-001');self.assertEqual(code,201)
  guid=new['item']['guid']
  buyer=self.sign_in('pilot-buyer')
  code,rows=self.request('GET','/service-board/10/listings');self.assertEqual(code,200);self.assertEqual(rows['total'],0)
  editor=self.sign_in('pilot-editor')
  code,_=self.request('POST','/service-board/10/listings/'+guid+'/review',{'decision':'approve','reason':'Test review evidence'},editor);self.assertEqual(code,200)
  self.client=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
  code,public=self.request('GET','/service-board/10/listings');self.assertEqual(code,200);self.assertEqual(public['total'],1);self.assertNotIn('public_browse',public['items'][0]['fields'])
  self.assertEqual(self.request('GET','/service-board/10/requests')[0],401)
  buyer=self.sign_in('pilot-buyer')
  code,new=self.request('POST','/service-board/10/requests',{'listing_guid':guid,'message':'Test rental quote'},buyer,'board-test-request-001');self.assertEqual(code,201)
  rid=new['item']['guid'];self.assertFalse(new['binding_booking'])
  self.sign_in('pilot-admin')
  code,rows=self.request('GET','/service-board/10/requests');self.assertEqual(code,200);self.assertEqual(rows['total'],0)
  farmer=self.sign_in('pilot-farmer')
  code,rows=self.request('GET','/service-board/10/requests');self.assertEqual(code,200);self.assertEqual(rows['total'],1);self.assertNotIn('recipient',rows['items'][0]['fields'])
  code,row=self.request('POST','/service-board/10/requests/'+rid+'/decision',{'decision':'respond','revision':1,'response':'Test quote reply'},farmer);self.assertEqual(code,200);self.assertEqual(row['item']['status'],'responded')
 def test_fpo_membership_lifecycle(self):
  token=self.sign_in('pilot-fpo')
  code,new=self.request('POST','/fpo',{'title':'CI cooperative','district':'Pune','description':'Test only'},token,'fpo-test-create-0001');self.assertEqual(code,201)
  guid=new['item']['guid'];path='/fpo/'+guid+'/action'
  farmer=self.sign_in('pilot-farmer')
  code,rows=self.request('GET','/fpo');self.assertEqual(code,200);self.assertEqual(rows['total'],0)
  code,_=self.request('POST',path,{'action':'approve','revision':1,'reason':'Unauthorized'},farmer,'fpo-test-invalid-0001');self.assertEqual(code,403)
  admin=self.sign_in('pilot-admin')
  code,_=self.request('POST',path,{'action':'approve','revision':1,'reason':'Test approval'},admin,'fpo-test-approve-0001');self.assertEqual(code,200)
  farmer=self.sign_in('pilot-farmer')
  code,joined=self.request('POST',path,{'action':'join','revision':2},farmer,'fpo-test-join-0001');self.assertEqual(code,200);self.assertEqual(joined['item']['my_membership'],'pending');self.assertNotIn('members',joined['item'])
  owner=self.sign_in('pilot-fpo')
  code,accepted=self.request('POST',path,{'action':'accept_member','revision':3,'member':'pilot-farmer'},owner,'fpo-test-accept-0001');self.assertEqual(code,200);self.assertEqual(accepted['item']['member_count'],2)
  farmer=self.sign_in('pilot-farmer')
  code,rows=self.request('GET','/fpo?scope=mine');self.assertEqual(code,200);self.assertEqual(rows['items'][0]['my_membership'],'member')
  code,left=self.request('POST',path,{'action':'leave','revision':4},farmer,'fpo-test-leave-0001');self.assertEqual(code,200);self.assertEqual(left['item']['my_membership'],'left')
 def test_recognition_consent_and_withdrawal(self):
  token=self.sign_in('pilot-buyer')
  code,new=self.request('POST','/recognition',{'title':'CI nomination','district':'Pune','description':'Test only','nominee':'pilot-farmer'},token,'recognition-test-create-01');self.assertEqual(code,201)
  guid=new['item']['guid'];path='/recognition/'+guid+'/action'
  admin=self.sign_in('pilot-admin')
  code,_=self.request('POST',path,{'action':'approve','revision':1,'reason':'Test approval'},admin,'recognition-test-no-consent');self.assertEqual(code,403)
  farmer=self.sign_in('pilot-farmer')
  code,consent=self.request('POST',path,{'action':'consent','revision':1},farmer,'recognition-test-consent');self.assertEqual(code,200);self.assertEqual(consent['item']['status'],'pending_review')
  admin=self.sign_in('pilot-admin')
  code,_=self.request('POST',path,{'action':'approve','revision':2,'reason':'Test approval'},admin,'recognition-test-approve');self.assertEqual(code,200)
  buyer=self.sign_in('pilot-buyer')
  code,rows=self.request('GET','/recognition');self.assertEqual(code,200);self.assertEqual(rows['total'],1);self.assertNotIn('nominee',rows['items'][0])
  farmer=self.sign_in('pilot-farmer')
  code,_=self.request('POST',path,{'action':'withdraw','revision':3},farmer,'recognition-test-withdraw');self.assertEqual(code,200)
  code,rows=self.request('GET','/recognition');self.assertEqual(code,200);self.assertEqual(rows['total'],0)
 def test_crop_history_uses_observations_only(self):
  today=datetime.date.today();yesterday=today-datetime.timedelta(days=1)
  base={'source':'CI source','market_id':'pune','feed':'pune','market':'Pune','commodity':'Test Onion','commodity_mr':'','variety':'Red','grade':'A','unit':'quintal','currency':'INR','price_type':'average'}
  def snap(rows,stamp):
   h=hashlib.sha256(json.dumps(rows).encode()).hexdigest()
   return {'schema':1,'partition':'pune','imported_at':stamp,'sha256':h,'records':rows}
  current=snap([dict(base,report_date=str(today),price=20,min=15,max=25)],str(today)+'T12:00:00Z')
  previous=snap([dict(base,report_date=str(yesterday),price=18,min=10,max=25),dict(base,variety='White',report_date=str(yesterday),price=99,min=90,max=100)],str(yesterday)+'T12:00:00Z')
  (self.market/'pune.json').write_text(json.dumps(current))
  (self.market/'history'/('pune-'+previous['sha256']+'.json')).write_text(json.dumps(previous))
  self.sign_in('pilot-farmer')
  code,rows=self.request('GET','/crop-history/series?partition=pune&q=Onion');self.assertEqual(code,200);self.assertEqual(rows['total'],1)
  series=rows['items'][0]['id']
  code,history=self.request('GET','/crop-history/rates?partition=pune&days=7&series='+series);self.assertEqual(code,200)
  self.assertEqual([p['price'] for p in history['items']],[18,20])
  self.assertFalse(history['live_quote'])
 def test_knowledge_retrieval_and_finance_directory(self):
  editor=self.sign_in('pilot-editor')
  fields={'title':'CI irrigation reference','summary':'Test irrigation water management content','source_url':'https://example.org/test','source_date':'2025-01-01'}
  code,new=self.request('POST','/content-library/knowledge',fields,editor,'knowledge-test-create-01');self.assertEqual(code,201);guid=new['item']['guid']
  finance=dict(fields,title='CI official finance reference',provider='Test authority',category='financial_education',authorization_reference='CI-TEST')
  code,new=self.request('POST','/content-library/finance',finance,editor,'finance-test-create-01');self.assertEqual(code,201);fid=new['item']['guid']
  admin=self.sign_in('pilot-admin')
  for kind,record in [('knowledge',guid),('finance',fid)]:
   code,_=self.request('POST','/content-library/'+kind+'/'+record+'/review',{'decision':'approve','reason':'CI independent review'},admin);self.assertEqual(code,200)
  farmer=self.sign_in('pilot-farmer')
  code,result=self.request('POST','/knowledge-assistant/query',{'query':'irrigation water','generate':False},farmer);self.assertEqual(code,200);self.assertEqual(result['sources'][0]['guid'],guid);self.assertFalse(result['generated'])
  code,result=self.request('POST','/knowledge-assistant/query',{'query':'irrigation water','generate':True},farmer);self.assertEqual(code,422)
  code,result=self.request('GET','/content-library/finance');self.assertEqual(code,200);self.assertEqual(result['items'][0]['fields']['authorization_reference'],'CI-TEST')
 def test_market_refresh_signal_and_last_good(self):
  self.sign_in('pilot-farmer')
  key='agmarknet-ci-sync';base='/staging/market-data/rates?partition='+key
  (self.market/'national-heartbeat.json').write_text(json.dumps({'schema':1,'heartbeat_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'status':'healthy'}))
  self.market.chmod(0o755)
  try:
   code,r=self.request('GET',base);self.assertEqual(code,200);self.assertEqual(r['sync']['state'],'scheduler_unavailable');self.assertFalse(r['sync']['queued'])
  finally:self.market.chmod(0o700)
  code,r=self.request('GET',base);self.assertEqual(code,200);self.assertEqual(r['count'],0);self.assertEqual(r['sync']['state'],'queued')
  marker=self.market/'national.refresh-request';self.assertTrue(marker.is_file())
  code,r=self.request('GET',base);self.assertEqual(code,200);self.assertTrue(r['sync']['queued'])
  row={'source':'CI only','market':'CI market','commodity':'Test crop','report_date':'2026-01-01','price':20,'min':15,'max':25,'unit':'quintal','price_type':'modal'}
  (self.market/(key+'.json')).write_text(json.dumps({'schema':1,'partition':key,'imported_at':'2026-01-01T00:00:00Z','records':[row]}))
  (self.market/'national.status.json').write_text(json.dumps({'status':'failed','attempted_at':datetime.datetime.now(datetime.timezone.utc).isoformat()}))
  code,r=self.request('GET',base);self.assertEqual(code,200);self.assertEqual(r['sync']['state'],'retry_cooldown');self.assertEqual(r['items'][0]['price'],20)
  code,r=self.request('GET','/staging/market-data/rates?partition=sugar-wholesale');self.assertEqual(code,200);self.assertFalse(r['sync']['enabled'])
 def test_service_readiness_admin_only(self):
  code,_=self.request('GET','/admin/service-readiness');self.assertEqual(code,401)
  self.sign_in('pilot-farmer')
  code,_=self.request('GET','/admin/service-readiness');self.assertEqual(code,403)
  self.sign_in('pilot-editor')
  code,_=self.request('GET','/admin/service-readiness');self.assertEqual(code,403)
  token=self.sign_in('pilot-admin')
  code,health=self.request('GET','/admin/service-readiness');self.assertEqual(code,200)
  self.assertFalse(health['live_verified'])
  ai=next(s for s in health['services'] if s['name']=='AI-generated answers')
  self.assertFalse(ai['configured'])
  self.assertNotIn('KRISHIGO_AI_API_KEY=',json.dumps(health))
  revision=health['revision']
  code,_=self.request('POST','/admin/module-controls/18',{'enabled':False,'expected_revision':revision},token);self.assertEqual(code,200)
  code,health=self.request('GET','/admin/service-readiness');self.assertEqual(code,200)
  self.assertFalse(next(s for s in health['services'] if s['name']=='Knowledge retrieval')['module_enabled'])
  code,_=self.request('POST','/admin/module-controls/18',{'enabled':True,'expected_revision':health['revision']},token);self.assertEqual(code,200)
if __name__=='__main__':unittest.main()
