import {test,expect} from '@playwright/test';
test('independent Sugar260 Next.js preview loads local reviewed data with no API requests',async({page})=>{
 const calls:string[]=[];
 await page.route('**/api/v1/**',r=>{calls.push(r.request().url());return r.abort();});
 await page.goto('/krishigo/sugar260/');
 await expect(page.getByRole('heading',{name:'Sugar260 Market Intelligence'})).toBeVisible();
 await expect(page.getByRole('status')).toContainText('No dataset loaded');
 const base={dataset:'spot',market:'CI market',grade:'M-30',unit:'INR/q (assumed)',tax:'Unknown'};
 const data={schema:1,records:[{...base,date:'2025-01-01',price:5000},{...base,date:'2025-01-02',price:5100}],notes:['Synthetic CI only']};
 await page.getByLabel('Load private review JSON').setInputFiles({name:'private.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 await expect(page.getByRole('status')).toContainText('2 locally loaded observations');
 await page.getByRole('button',{name:'Spot',exact:true}).click();
 await expect(page.locator('tbody')).toContainText('5,100');
 await page.getByLabel('Market / mill / contract').selectOption('CI market');
 await expect(page.getByRole('img',{name:'Historical minimum quoted price'})).toBeVisible();
 await page.getByRole('button',{name:'Clear loaded data'}).click();
 await expect(page.getByRole('status')).toContainText('No dataset loaded');
 expect(calls).toEqual([]);
});