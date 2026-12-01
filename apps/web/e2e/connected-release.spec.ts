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
