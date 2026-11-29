import {test,expect,type Page} from '@playwright/test';

const open=async(page:Page,card:'Income'|'Expense')=>{await page.goto('/');await page.getByRole('button',{name:'Quick add',exact:true}).click();await page.getByRole('button',{name:card,exact:true}).click();return page.getByRole('dialog');};
const choices=async(page:Page,dialog:ReturnType<Page['getByRole']>)=>{await dialog.getByRole('combobox',{name:'Category'}).click();return page.getByRole('listbox',{name:'Category'}).getByRole('option').allTextContents();};

test('Quick add has separate Income and Expense entries and no mixed Transaction entry',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Quick add',exact:true}).click();
 await expect(page.getByRole('button',{name:'Income',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Expense',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Transaction',exact:true})).toHaveCount(0);
});

test('an income form shows only income categories and no Type switch',async({page})=>{
 const dialog=await open(page,'Income');await expect(dialog.getByRole('heading',{name:'New income'})).toBeVisible();
 await expect(dialog.getByRole('radiogroup',{name:'Type'})).toHaveCount(0);
 const list=await choices(page,dialog);
 for(const name of ['Salary','Business','Other'])expect(list).toContain(name);
 for(const name of ['Food','Housing','Utilities','Essentials'])expect(list,`${name} is spending, not income`).not.toContain(name);
});

test('an expense form shows only spending categories and no Type switch',async({page})=>{
 const dialog=await open(page,'Expense');await expect(dialog.getByRole('heading',{name:'New expense'})).toBeVisible();
 await expect(dialog.getByRole('radiogroup',{name:'Type'})).toHaveCount(0);
 const list=await choices(page,dialog);
 for(const name of ['Food','Housing','Utilities','Other'])expect(list).toContain(name);
 for(const name of ['Salary','Business'])expect(list,`${name} is income, not spending`).not.toContain(name);
});

test('choosing Other opens an optional box and the typed name becomes the category',async({page})=>{
 const dialog=await open(page,'Expense');await dialog.getByLabel('Name',{exact:true}).fill('Cat food');await dialog.getByLabel('Amount',{exact:true}).fill('15');
 await expect(dialog.getByLabel('Your own category (optional)')).toHaveCount(0);
 await dialog.getByRole('combobox',{name:'Category'}).click();await page.getByRole('option',{name:'Other',exact:true}).click();
 const own=dialog.getByLabel('Your own category (optional)');await expect(own).toBeVisible();await own.fill('Pets');
 await dialog.getByRole('button',{name:/^Create/}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.goto('/finance/transactions');await page.getByLabel('Search transactions').fill('Cat food');await expect(page.locator('main')).toContainText('Pets');
 const again=await open(page,'Expense');expect(await choices(page,again),'the new category is offered next time, for expenses only').toContain('Pets');
 const income=await open(page,'Income');expect(await choices(page,income)).not.toContain('Pets');
});

test('leaving the Other box empty keeps the category as Other',async({page})=>{
 const dialog=await open(page,'Income');await dialog.getByLabel('Name',{exact:true}).fill('Odd payment');await dialog.getByLabel('Amount',{exact:true}).fill('20');
 await dialog.getByRole('combobox',{name:'Category'}).click();await page.getByRole('option',{name:'Other',exact:true}).click();
 await dialog.getByRole('button',{name:/^Create/}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.goto('/finance/transactions');await page.getByLabel('Search transactions').fill('Odd payment');await expect(page.locator('main')).toContainText('Other');
});
