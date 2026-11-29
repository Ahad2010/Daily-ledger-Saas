import {test,expect,type Page} from '@playwright/test';
import {demoSnapshot} from '../../packages/shared/src/index';

const shift=(month:string,by:number)=>{const [y,m]=month.split('-').map(Number);const d=new Date(Date.UTC(y,m-1+by,1));return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}`;};
const label=(month:string)=>{const [y,m]=month.split('-').map(Number);return new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(y,m-1,1)));};
const now=new Date(),cur=now.toISOString().slice(0,7),prev1=shift(cur,-1),prev2=shift(cur,-2),todayIso=now.toISOString().slice(0,10);
const tx=(id:string,title:string,date:string)=>({id,kind:'transaction',version:1,data:{title,date,amount:500,currency:'USD',type:'expense',category:'Food',account:'Checking',notes:''}});

async function open(page:Page,path='/finance/transactions',extra:any[]=[],only=false,created=`${prev2}-05T10:00:00Z`){
 const s=demoSnapshot();s.profile={...s.profile,plan:'Pro',timezone:'UTC',email:'months@example.com',createdAt:created,onboardingCompletedAt:'2026-01-01T00:00:00Z'};
 const records=[tx('a','Now coffee',todayIso),tx('b','Last coffee',`${prev1}-15`),tx('c','Older coffee',`${prev2}-10`),...extra];
 await page.route('**/backend/auth/me',r=>r.fulfill({json:{user:{name:s.profile.name,email:s.profile.email,status:'active'},csrf:'fixture'}}));
 await page.route('**/backend/api/referrals',r=>r.fulfill({json:{code:'x',link:'x',total:0,paid:true,rankingActive:true,rank:null,leaders:[]}}));
 await page.route('**/backend/api/snapshot',r=>r.fulfill({json:{...s,records:only?extra:records}}));
 await page.goto(path);await page.waitForTimeout(1500);
}

test('the month list runs from the first month with data to the current month, and cannot go forward',async({page})=>{
 await open(page);
 await page.getByRole('combobox',{name:'Selected month'}).click();
 const names=(await page.getByRole('listbox',{name:'Selected month'}).getByRole('option').allTextContents()).map(t=>t.trim());
 expect(names).toEqual([label(prev2),label(prev1),label(cur)]);
 await page.keyboard.press('Escape');
 await expect(page.getByRole('button',{name:'Month after'}),'there is no month after the current one').toBeDisabled();
 await expect(page.getByRole('button',{name:'Month before'})).toBeEnabled();
});

test('a month that has passed can be viewed but not changed',async({page})=>{
 await open(page);
 await page.getByRole('button',{name:'Month before'}).click();
 await expect(page.locator('main')).toContainText('Last coffee');
 await page.getByRole('button',{name:'Edit Last coffee'}).click();
 await expect(page.getByRole('dialog'),'the edit form does not open').toHaveCount(0);
 await expect(page.getByText(`${label(prev1)} is closed`)).toBeVisible();
 await page.getByRole('button',{name:'Delete Last coffee'}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.getByRole('button',{name:'Quick add',exact:true}).click();await page.getByRole('button',{name:'Expense',exact:true}).click();
 await expect(page.getByRole('dialog',{name:'New expense'}),'nothing can be added to a closed month').toHaveCount(0);
});

test('the current month can be changed, but not by dating an entry into a closed month',async({page})=>{
 await open(page);
 await page.getByRole('button',{name:'Quick add',exact:true}).click();await page.getByRole('button',{name:'Expense',exact:true}).click();
 const dialog=page.getByRole('dialog');await expect(dialog.getByRole('heading',{name:'New expense'})).toBeVisible();
 await dialog.getByLabel('Name',{exact:true}).fill('Back dated');await dialog.getByLabel('Amount',{exact:true}).fill('9');await dialog.getByLabel('Date',{exact:true}).fill(`${prev1}-10`);
 await dialog.getByRole('button',{name:/^Create/}).click();
 await expect(dialog).toContainText(`${label(prev1)} is closed`);
});

test('a bill of a closed month cannot be marked paid',async({page})=>{
 const bill={id:'bill1',kind:'cashPlan',version:1,data:{title:'Rent',amount:100000,currency:'USD',type:'expense',category:'Housing',account:'Checking',day:5,active:true,notes:''}};
 await open(page,'/finance/bills',[bill]);
 await page.getByRole('button',{name:'Month before'}).click();await page.waitForTimeout(800);
 await page.getByRole('button',{name:'Mark paid'}).first().click();
 await expect(page.getByRole('dialog'),'the payment form does not open for a closed month').toHaveCount(0);
 await expect(page.getByText(`${label(prev1)} is closed`)).toBeVisible();
});

test('an account made 14 months ago lists 15 months, and an older month opens in the Monthly Report; Import CSV still works there',async({page})=>{
 const old=shift(cur,-14);
 await open(page,'/reports',[tx('old','Old grocery',`${old}-09`)],false,`${old}-02T10:00:00Z`);
 await page.getByRole('combobox',{name:'Selected month'}).click();
 const names=(await page.getByRole('listbox',{name:'Selected month'}).getByRole('option').allTextContents()).map(t=>t.trim());
 expect(names.length,'every month from the account\'s first month to now').toBe(15);expect(names[0]).toBe(label(old));expect(names.at(-1),'the newest months are never cut off').toBe(label(cur));
 await page.getByRole('option',{name:label(old),exact:true}).click();
 await expect(page.getByRole('heading',{name:label(old)}).first()).toBeVisible();await expect(page.locator('.report-kpi').first()).toBeVisible();
 await page.goto('/finance/transactions');await page.waitForTimeout(1200);
 await page.getByRole('combobox',{name:'Selected month'}).click();await page.getByRole('option',{name:label(old),exact:true}).click();
 await page.getByRole('button',{name:'Import CSV'}).click();await expect(page.getByRole('dialog').getByRole('heading',{name:'Import bank transactions'})).toBeVisible();
});

test('a very long history keeps the newest months in the list',async({page})=>{
 await open(page,'/finance/transactions',[tx('ancient','Ancient',`${shift(cur,-150)}-09`)],false,`${shift(cur,-150)}-02T10:00:00Z`);
 await page.getByRole('combobox',{name:'Selected month'}).click();
 const names=(await page.getByRole('listbox',{name:'Selected month'}).getByRole('option').allTextContents()).map(t=>t.trim());
 expect(names.at(-1)).toBe(label(cur));expect(names.length).toBeLessThanOrEqual(120);
});

test('a new customer with no data sees only the current month, never earlier years',async({page})=>{
 await open(page,'/finance/transactions',[],true,now.toISOString());
 await page.getByRole('combobox',{name:'Selected month'}).click();
 const names=(await page.getByRole('listbox',{name:'Selected month'}).getByRole('option').allTextContents()).map(t=>t.trim());
 expect(names).toEqual([label(cur)]);
 await page.keyboard.press('Escape');
 await expect(page.getByRole('button',{name:'Month before'})).toBeDisabled();await expect(page.getByRole('button',{name:'Month after'})).toBeDisabled();
});

test('records dated before the account existed do not stretch the list back',async({page})=>{
 await open(page,'/finance/transactions',[tx('x','From years ago','2021-03-10')],true,now.toISOString());
 await page.getByRole('combobox',{name:'Selected month'}).click();
 const names=(await page.getByRole('listbox',{name:'Selected month'}).getByRole('option').allTextContents()).map(t=>t.trim());
 expect(names,'the list follows the account, not the records').toEqual([label(cur)]);
});
