import {test,expect} from '@playwright/test';
test('connected shell offers 25 routes, localized navigation and no sample dashboard',async({page})=>{
 test.skip(process.env.KG_TEST_CONNECTED_RELEASE!=='1','Connected release only');
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'provider_unavailable'})}));
 await page.goto('/krishigo/');
 await expect(page.getByRole('heading',{name:'Your agricultural workspace'})).toBeVisible();
 await expect(page.getByText('Good morning, farmer')).toHaveCount(0);
 await expect(page.locator('.kg-connected-grid button')).toHaveCount(25);
 await page.getByLabel('Find a module').fill('mandi');
 await expect(page.locator('.kg-connected-grid button')).toHaveCount(1);
 await page.getByLabel('Navigation language').selectOption('mr');
 await expect(page.locator('.kg-connected-grid button')).toContainText('बाजारभाव');
 await page.getByLabel('Find a module').fill('');
 await page.getByRole('link',{name:/Manage fields/}).click();
 await expect(page).toHaveURL(/\/krishigo\/farm\/$/);
 await expect(page.getByRole('heading',{name:'My farm fields'})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('heading',{name:'My farm fields'})).toBeVisible();
});

test('direct canonical links and legacy hashes resolve independently of API',async({page})=>{
 test.skip(process.env.KG_TEST_CONNECTED_RELEASE!=='1','Connected release only');
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'provider_unavailable'})}));
 await page.goto('/krishigo/sugar/tenders/');
 await expect(page.getByRole('navigation',{name:'Sugar markets'})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('navigation',{name:'Sugar markets'})).toBeVisible();
 await page.goto('/krishigo/#operations');
 await expect(page).toHaveURL(/\/krishigo\/admin\/imports\/$/);
 await page.goto('/krishigo/unknown-route/');
 await expect(page.getByRole('heading',{name:'Page not found'})).toBeVisible();
});


test('all five formerly draft-only modules have dedicated screens even during API downtime',async({page})=>{
 test.skip(process.env.KG_TEST_CONNECTED_RELEASE!=='1','Connected release only');
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'provider_unavailable'})}));
 for(const route of [{"key":"fpo-cooperative-hub","heading":"FPO and cooperative membership"},{"key":"ai-farming-assistant","heading":"Farming knowledge assistant"},{"key":"crop-price-intelligence","heading":"Crop price intelligence"},{"key":"finance-insurance","heading":"Finance and insurance source directory"},{"key":"farmer-recognition","heading":"Farmer recognition"}]){
  await page.goto('/krishigo/'+route.key+'/');
  await expect(page.getByRole('heading',{name:route.heading,exact:true})).toBeVisible();
  await expect(page.getByText('Private planning only. The operational service is not connected.')).toHaveCount(0);
 }
});


test('guest preview is a visual preference, not an account login',async({page})=>{
 test.skip(process.env.KG_TEST_CONNECTED_RELEASE!=='1','Connected release only');
 const writes:string[]=[];
 await page.route('**/api/v1/**',r=>{if(r.request().method()!=='GET')writes.push(r.request().url());return r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'protected_staging_api_inactive'})});});
 await page.goto('/krishigo/account/');
 await expect(page.getByRole('button',{name:'Sign in',exact:true})).toBeDisabled();
 await expect(page.getByRole('button',{name:'Continue as guest'})).toBeDisabled();
 await page.getByRole('checkbox',{name:'Temporarily skip login (guest preview)'}).check();
 await page.getByRole('button',{name:'Continue as guest'}).click();
 await expect(page).toHaveURL(url=>url.pathname==='/krishigo/'&&!url.hash);
 await expect(page.getByRole('heading',{name:'Your agricultural workspace'})).toBeVisible();
 await expect(page.getByRole('note')).toContainText('Guest preview');
 await expect(page.locator('.kg-product-hero')).toBeVisible();
 await expect(page.getByRole('link',{name:'Explore mandi prices'})).toHaveAttribute('href','/krishigo/mandi/');
 await expect(page.locator('.kg-market-preview')).toContainText('No source report available');
 await expect(page.locator('.kg-connected-nav').getByText('Administration',{exact:true})).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
 if((page.viewportSize()?.width??1440)<=900){
  await page.getByRole('button',{name:'Open navigation'}).click();
  await expect(page.getByRole('complementary',{name:'Main navigation'})).toBeVisible();
  await page.getByRole('button',{name:'All modules'}).click();
  await expect(page.getByRole('navigation',{name:'Additional modules'})).toBeVisible();
  const drawer=page.getByRole('complementary',{name:'Main navigation'});
  await drawer.getByRole('button',{name:'Close navigation',exact:true}).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('button',{name:'Open navigation'})).toHaveAttribute('aria-expanded','false');
  await page.getByRole('button',{name:'Open navigation'}).click();
  await expect(drawer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
 }
 await page.getByRole('button',{name:'Night theme'}).click();
 await expect(page.locator('.kg-connected')).toHaveClass(/theme-night/);
 await page.reload();
 await expect(page.getByRole('note')).toContainText('Guest preview');
 await page.getByRole('button',{name:'Exit preview'}).click();
 await expect(page.getByRole('note')).toHaveCount(0);
 expect(writes).toEqual([]);
});

test('published Pune rates work without private API or sign-in',async({page})=>{
 test.skip(process.env.KG_TEST_CONNECTED_RELEASE!=='1','Connected release only');
 const row={market_id:'pune-ci',market_name:'CI market',name_en:'CI crop',date:'2025-01-01',min:100,max:200,average:150,unit:'kg'};
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'protected_staging_api_inactive'})}));
 await page.route('**/krishigo/api/v1/public-markets/latest',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,data:{meta:{records:1},records:[row]}})}));
 await page.goto('/krishigo/mandi/');
 await expect(page.getByRole('heading',{name:'Pune APMC mandi prices'})).toBeVisible();
 await expect(page.getByRole('cell',{name:'₹150',exact:true})).toBeVisible();
 await expect(page.getByRole('cell',{name:'kg',exact:true})).toBeVisible();
 await expect(page.locator('.kg-market-source').getByText('Pune APMC',{exact:true})).toBeVisible();
 await expect(page.getByRole('link',{name:'Pune APMC',exact:true}).last()).toHaveCSS('text-decoration-line','none');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
 await page.getByRole('button',{name:'Night theme'}).click();
 await expect(page.locator('.kg-market-filters')).toBeVisible();
 await page.getByRole('link',{name:'National mandi rates'}).click();
 await expect(page.getByRole('heading',{name:'National mandi prices'})).toBeVisible();
});
test('national report retains modal semantics and rejects invalid price range',async({page})=>{
 test.skip(process.env.KG_TEST_CONNECTED_RELEASE!=='1','Connected release only');
 const id='agmarknet-ci-market';
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,contentType:'application/json',body:'{}'}));
 await page.route('**/krishigo/api/v1/public-markets/markets',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,data:{count:1,markets:[{market_id:id,name_en:'CI national market',state:'Maharashtra',district:'Pune',records:1}]}})}));
 let invalid=false;
 await page.route('**/krishigo/api/v1/public-markets/mandis/'+id+'/rates?limit=2000',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,data:{count:1,records:[{market_id:id,market_name:'CI national market',name_en:'CI crop',date:'2025-01-01',min:100,max:200,average:invalid?300:150,unit:'quintal',price_type:'modal'}]}})}));
 await page.goto('/krishigo/mandi/india/');
 await page.getByRole('region',{name:'Published mandi rates'}).getByRole('combobox',{name:'Market',exact:true}).selectOption(id);
 await expect(page.getByRole('columnheader',{name:'Modal'})).toBeVisible();
 await expect(page.getByRole('cell',{name:'₹150',exact:true})).toBeVisible();
 invalid=true;await page.getByRole('button',{name:'Refresh data'}).click();
 await expect(page.getByText(/The source did not return a valid market report/)).toBeVisible();
 await expect(page.getByRole('cell',{name:'₹300',exact:true})).toHaveCount(0);
 await expect(page.getByRole('cell',{name:'₹150',exact:true})).toBeVisible();
});


test('every connected module preserves viewport width during service downtime',async({page})=>{
 test.skip(process.env.KG_TEST_CONNECTED_RELEASE!=='1','Connected release only');
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'provider_unavailable'})}));
 await page.goto('/krishigo/');
 const routes=await page.locator('.kg-connected-grid button').count();expect(routes).toBe(25);
 const links=await page.locator('.kg-connected-nav nav a').count();expect(links).toBeGreaterThan(10);
 // Navigate via the actual discovery controls, not hardcoded or invented routes.
 for(let i=0;i<routes;i++){
  await page.goto('/krishigo/');
  await page.locator('.kg-connected-grid button').nth(i).click();
  await expect(page.locator('.kg-connected-content')).toBeVisible();
  await expect(page.locator('.kg-connected-content')).not.toContainText('This route is unavailable. No fallback data is presented.');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
 }
 expect(errors).toEqual([]);
});

test('customer screens hide server diagnostics and admin controls during downtime',async({page})=>{
 test.skip(process.env.KG_TEST_CONNECTED_RELEASE!=='1','Connected release only');
 let adminRequests=0;
 await page.route('**/api/v1/**',r=>{if(r.request().url().includes('/admin/service-readiness'))adminRequests++;return r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'protected_staging_api_inactive'})});});
 await page.goto('/krishigo/ai-farming-assistant/');
 await expect(page.getByRole('heading',{name:'Farming knowledge assistant'})).toBeVisible();
 await expect(page.getByText('The farming assistant is temporarily unavailable. Please try again later.')).toBeVisible();
 await expect(page.locator('body')).not.toContainText('protected_staging_api_inactive');
 await expect(page.locator('body')).not.toContainText('Account services are not connected');
 await page.goto('/krishigo/admin/overview/');
 await expect(page.getByText('This service is temporarily unavailable. Please try again later.')).toBeVisible();
 await expect(page.getByText('Service activation & readiness')).toHaveCount(0);
 expect(adminRequests).toBe(0);
});


test('official scheme portals stay usable without the account runtime',async({page})=>{
 test.skip(process.env.KG_TEST_CONNECTED_RELEASE!=='1','Connected release only');
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'protected_staging_api_inactive'})}));
 await page.goto('/krishigo/government-schemes/');
 const portals=page.getByRole('region',{name:'Official government portals'});
 await expect(portals.getByRole('link')).toHaveCount(4);
 await expect(portals.getByRole('link').first()).toHaveAttribute('href','https://pmkisan.gov.in/');
 await expect(page.getByText(/Publication requires a different editor/)).toHaveCount(0);
 await expect(page.getByRole('link',{name:'Sign in',exact:true})).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
});


test('central login returns to community, and public browsing does not require credentials',async({page})=>{
 test.skip(process.env.KG_TEST_CONNECTED_RELEASE!=='1','Connected release only');
 let signedIn=false;
 await page.route('**/api/v1/**',r=>{
  const p=new URL(r.request().url()).pathname;
  const response=(body:unknown,status=200)=>r.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
  if(p.endsWith('/auth/csrf'))return response({csrf_token:'ci-token'});
  if(p.endsWith('/auth/me'))return response({identity:signedIn?{name:'ci-farmer',role:'farmer',demo:false}:null});
  if(p.endsWith('/auth/login')){signedIn=true;return response({identity:{name:'ci-farmer',role:'farmer',demo:false},csrf_token:'ci-token'});}
  if(p.endsWith('/community-discussions'))return response({items:[],total:0,page:1,limit:30});
  return response({error:'provider_unavailable'},503);
 });
 await page.goto('/krishigo/farmer-community/');
 await expect(page.getByRole('heading',{name:'Farmer Community',exact:true})).toBeVisible();
 await expect(page.getByText('No reviewed discussions have been published yet.',{exact:false})).toBeVisible();
 await expect(page.getByLabel('Password')).toHaveCount(0);
 await page.getByRole('link',{name:'Start discussion'}).click();
 await expect(page).toHaveURL(/\/krishigo\/account\/\?returnTo=farmer-community/);
 await page.getByLabel('Username').fill('ci-farmer');
 await page.getByLabel('Password').fill('CI-password');
 await page.getByRole('button',{name:'Sign in',exact:true}).click();
 await expect(page).toHaveURL(/\/krishigo\/farmer-community\/$/);
 await page.getByRole('button',{name:'Start discussion'}).click();
 await expect(page.getByRole('heading',{name:'Start a discussion'})).toBeVisible();
});
test('return route cannot redirect outside KrishiGo',async({page})=>{
 test.skip(process.env.KG_TEST_CONNECTED_RELEASE!=='1','Connected release only');
 await page.route('**/api/v1/**',r=>{
  const p=new URL(r.request().url()).pathname;
  return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(p.endsWith('/auth/csrf')?{csrf_token:'ci-token'}:p.endsWith('/auth/me')?{identity:{name:'ci-farmer',role:'farmer',demo:false}}:{collections:[],profile:null})});
 });
 await page.goto('/krishigo/account/?returnTo=https%3A%2F%2Fexample.com');
 await expect(page.getByRole('heading',{name:'My account',exact:true})).toBeVisible();
 await expect(page).toHaveURL(/\/krishigo\/account\/\?returnTo=/);
});


test('connected agricultural inputs uses the centralized login instead of pilot credentials',async({page})=>{
 test.skip(process.env.KG_TEST_CONNECTED_RELEASE!=='1','Connected release only');
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'protected_staging_api_inactive'})}));
 await page.goto('/krishigo/agricultural-inputs/');
 const panel=page.locator('.agri-connected');
 await expect(panel.getByRole('heading',{name:'Agricultural inputs',exact:true})).toBeVisible();
 await expect(panel.getByLabel('Password')).toHaveCount(0);
 await expect(panel.getByRole('link',{name:'Sign in',exact:true})).toHaveAttribute('href','/krishigo/account/?returnTo=agricultural-inputs');
});


test('weather card works without an account and location selection sends only a city identifier',async({page})=>{
 test.skip(process.env.KG_TEST_CONNECTED_RELEASE!=='1','Connected release only');
 await page.context().grantPermissions(['geolocation']);
 await page.context().setGeolocation({latitude:19.997,longitude:73.79});
 const requested:string[]=[];
 await page.route('**/api/v1/**',r=>{
  const u=new URL(r.request().url());
  if(u.pathname.endsWith('/public-weather/forecast')){
   requested.push(u.search);
   const id=u.searchParams.get('location');
   return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({location:id==='nashik'?'Nashik':'Pune',location_id:id,source:'MET Norway',source_url:'https://api.met.no/',license_url:'https://creativecommons.org/licenses/by/4.0/',retrieved_at:'2026-12-01T00:00:00Z',stale:false,days:[{date:'2026-12-01',temperature_2m_max:27,temperature_2m_min:17}],current:{temperature:24,humidity:58,wind_kmh:7,valid_at:'2026-12-01T00:00:00Z',symbol:'cloudy'},official_alerts_connected:false})});
  }
  return r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'protected_staging_api_inactive'})});
 });
 await page.goto('/krishigo/');
 const card=page.getByRole('region',{name:'Weather outlook'});
 await expect(card).toContainText('24°C');
 await card.getByRole('button',{name:'Use my location'}).click();
 await expect(card).toContainText('cloudy · Nashik');
 expect(requested.every(q=>/^\?location=(pune|nashik)$/.test(q))).toBeTruthy();
});

test('public sugar benchmarks survive licensed feed outage without mislabeling mill prices',async({page})=>{
 test.skip(process.env.KG_TEST_CONNECTED_RELEASE!=='1','Connected release only');
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'licensed_market_not_configured'})}));
 await page.goto('/krishigo/sugar/wholesale/');
 const panel=page.getByRole('region',{name:'Public sugar benchmarks'});
 await expect(panel.getByRole('heading',{name:'Global sugar price benchmarks'})).toBeVisible();
 await expect(panel.getByText('$0.43',{exact:true})).toBeVisible();
 await expect(panel.getByText('2026-10',{exact:true})).toBeVisible();
 await expect(panel.getByText(/Not Indian mill prices, tenders or executable futures quotes/)).toBeVisible();
 await expect(page.getByText(/Indian mill-level prices are not connected/)).toBeVisible();
 await page.goto('/krishigo/sugar/tenders/');
 await expect(page.getByRole('region',{name:'Public sugar benchmarks'})).toHaveCount(0);
 await expect(page.getByText(/Mill tender reports are not connected/)).toBeVisible();
});

test('Pune date defaults to India today, falls back to last report, and respects manual date selection',async({page})=>{
 test.skip(process.env.KG_TEST_CONNECTED_RELEASE!=='1','Connected release only');
 const istDate=(time:number)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(time));
 const now=Date.now(),today=istDate(now),yesterday=istDate(now-86400000),older=istDate(now-172800000);
 const base={market_id:'main-market-yard',market_name:'CI Pune',name_en:'CI crop',unit:'kg',min:100,max:200,average:150};
 let current=false;
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'market_storage_or_configuration_unavailable'})}));
 await page.route('**/krushiworld/api/v1/latest',r=>{
  const rows=[{...base,date:yesterday},{...base,date:older,average:130},{...base,date:yesterday,average:999},...(current?[{...base,date:today,average:170}]:[])];
  return r.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,data:{meta:{records:rows.length},records:rows}})});
 });
 await page.goto('/krishigo/mandi/pune/');
 const date=page.getByLabel('Observation date');
 await expect(date).toHaveValue(yesterday);
 await expect(page.getByText(/Today's report is not yet available/)).toBeVisible();
 await expect(page.getByText(/1 source rows excluded/)).toBeVisible();
 await expect(page.getByRole('cell',{name:'₹150',exact:true})).toBeVisible();
 await expect(page.getByRole('cell',{name:'₹999',exact:true})).toHaveCount(0);
 await date.fill(older);
 await expect(page.getByRole('cell',{name:'₹130',exact:true})).toBeVisible();
 current=true;
 await page.getByRole('button',{name:'Refresh data'}).click();
 await expect(date).toHaveValue(older);
 await page.getByRole('button',{name:'Auto latest'}).click();
 await expect(date).toHaveValue(today);
 await expect(page.getByRole('cell',{name:'₹170',exact:true})).toBeVisible();
});

test('tender intelligence selects latest report, filters mill and exports approved observations',async({page})=>{
 test.skip(process.env.KG_TEST_CONNECTED_RELEASE!=='1','Connected release only');
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()-86400000));
 const older=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()-172800000));
 const row={market:'CI Mill A',commodity:'Sugar',source:'ChiniMandi tenders',unit:'quintal',grade:'M-30',season:'2026-27',state_zone:'Maharashtra',mill_code:'123',price_type:'quoted',tax_basis:'inclusive',report_date:day,rate_ex_gst:5000,gst_amount:250,price:5250,min:5250,max:5250,tender_id:'ci-a',payment_date:today,lifting_date:today,stale:false};
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,contentType:'application/json',body:'{}'}));
 await page.route('**/staging/market-data/rates?*',r=>{
  const archive=new URL(r.request().url()).searchParams.get('history')==='1';
  const items=[row,{...row,market:'CI Mill B',mill_code:'456',tender_id:'ci-b'},...(archive?[{...row,report_date:older,tender_id:'ci-old'}]:[])];
  return r.fulfill({contentType:'application/json',body:JSON.stringify({status:'published_snapshot',count:items.length,items,snapshot_id:'ci'})});
 });
 await page.goto('/krishigo/sugar/tenders/');
 await expect(page.getByLabel('Observation date')).toHaveValue(day);
 await expect(page.getByText(/Today's report is not yet available/)).toBeVisible();
 await expect(page.getByRole('cell',{name:'₹5,250',exact:false})).toHaveCount(2);
 await page.getByLabel('Mill',{exact:true}).selectOption('CI Mill A');
 await expect(page.getByRole('cell',{name:'₹5,250',exact:false})).toHaveCount(1);
 await page.getByLabel(/Price at or below/).fill('5300');
 await expect(page.getByText(/1 price matches/)).toBeVisible();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export CSV'}).click();expect((await download).suggestedFilename()).toBe('krishigo-sugar-tenders.csv');
 await page.getByLabel('Grade',{exact:true}).selectOption('M-30');
 await page.getByLabel('Include archived reports').check();
 await expect(page.getByRole('img',{name:'Daily minimum quoted sugar price history'})).toBeVisible();
 await page.getByLabel('Observation date').fill(older);
 await expect(page.getByRole('cell',{name:older,exact:false})).toBeVisible();
});

test('Sugar360 executive workspaces work during API downtime and local review survives reload',async({page})=>{
 test.skip(process.env.KG_TEST_CONNECTED_RELEASE!=='1','Connected release only');
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'provider_unavailable'})}));
 await page.goto('/krishigo/sugar/');
 const app=page.getByRole('region',{name:'Sugar360 Executive Intelligence'});
 await expect(app.getByRole('heading',{name:'Executive command centre'})).toBeVisible();
 await app.getByLabel('Executive lens').selectOption('CFO');
 await expect(app.getByRole('heading',{name:'Financial intelligence'})).toBeVisible();
 await app.getByRole('navigation',{name:'Sugar360 executive navigation'}).getByRole('button',{name:'Factory intelligence'}).click();
 await expect(app.getByText('₹130 Cr',{exact:true})).toBeVisible();
 await app.getByLabel('Inventory (MT)',{exact:true}).fill('10000');
 await expect(app.getByText('₹52 Cr',{exact:true})).toBeVisible();
 await app.getByRole('button',{name:'Data sources',exact:true}).click();
 const data={schema:1,records:[{dataset:'spot',market:'Delhi',grade:'M30',unit:'INR/q',price:5200,date:'2025-01-01'},{dataset:'spot',market:'Kanpur',grade:'M30',unit:'INR/q',price:5300,date:'2025-01-01'}]};
 await app.getByLabel('Sugar360 private review JSON').setInputFiles({name:'review.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 await expect(app.getByText('Private browser review',{exact:true})).toBeVisible();
 await app.getByLabel('Market dataset',{exact:true}).selectOption('retail');
 await expect(app.getByText('0 observations in selected dataset',{exact:false})).toBeVisible();
 await page.reload();
 await expect(app.getByText('Private browser review',{exact:true})).toBeVisible();
 await app.getByRole('navigation',{name:'Sugar360 executive navigation'}).getByRole('button',{name:'Market intelligence'}).click();
 await expect(app.getByRole('cell',{name:'Delhi',exact:true})).toBeVisible();
 await app.getByRole('navigation',{name:'Sugar360 executive navigation'}).getByRole('button',{name:'Forecast lab'}).click();
 await expect(app.getByRole('heading',{name:'Forecast corridor — scenario lab'})).toBeVisible();
 await expect(app.getByText(/Insufficient diagnostic coverage/)).toBeVisible();
 await app.getByLabel('Sugar360 language').selectOption('mr');
 await expect(app.getByRole('navigation',{name:'Sugar360 executive navigation'})).toContainText('उद्योग नकाशा');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
});
