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
 await page.getByRole('button',{name:'Manage fields'}).click();
 await expect(page).toHaveURL(/#farm$/);
 await expect(page.getByRole('heading',{name:'My farm fields'})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('heading',{name:'My farm fields'})).toBeVisible();
});
