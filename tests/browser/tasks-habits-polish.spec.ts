import {test,expect,type Page} from '@playwright/test';
import {demoSnapshot} from '../../packages/shared/src/index';

// Same idea as today-bugs.spec.ts: a stateful stand-in for the API that enforces the real version check.
async function fakeApi(page:Page,records:any[]){
 const s=demoSnapshot();s.profile={...s.profile,plan:'Pro',timezone:'UTC',email:'tasks@example.com',onboardingCompletedAt:'2026-10-01T00:00:00Z'};
 const state={records};
 await page.route('**/backend/auth/me',r=>r.fulfill({json:{user:{name:s.profile.name,email:s.profile.email,status:'active'},csrf:'fixture'}}));
 await page.route('**/backend/api/referrals',r=>r.fulfill({json:{code:'x',link:'x',total:0,paid:true,rankingActive:true,rank:null,leaders:[]}}));
 await page.route('**/backend/api/snapshot',r=>r.fulfill({json:{...s,records:state.records}}));
 await page.route('**/backend/api/records/*',async r=>{
  const body=r.request().postDataJSON(),i=state.records.findIndex(x=>x.id===body.id);
  if(i<0||state.records[i].version!==body.version)return r.fulfill({status:409,json:{error:'This record changed.'}});
  // The real server stamps completedAt when a task becomes done (apps/api/src/service.ts:59).
  const was=state.records[i].data,data=body.kind==='task'?{...body.data,completedAt:body.data.done?(was.done?was.completedAt:new Date().toISOString()):null}:body.data;
  const saved={...state.records[i],data,version:state.records[i].version+1};state.records[i]=saved;return r.fulfill({json:saved});
 });
 return state;
}
const iso=(offsetDays:number,hour=14)=>{const d=new Date();d.setUTCDate(d.getUTCDate()+offsetDays);d.setUTCHours(hour,0,0,0);return d.toISOString();};
const task=(id:string,title:string,extra:Record<string,unknown>={})=>({id,kind:'task',version:1,data:{title,due:iso(0),priority:'medium',done:false,...extra}});

test('a ticked task stays on the Focus list for the day with an Undo, and Undo brings it back',async({page})=>{
 const state=await fakeApi(page,[task('t1','Write report'),task('t2','Old win',{done:true,completedAt:iso(-1,9),due:iso(-1)})]);
 await page.goto('/tasks');await page.getByRole('checkbox',{name:'Complete Write report'}).click();
 const list=page.locator('.tf-list').first();
 await expect(list).toContainText('Write report');await expect(page.getByRole('button',{name:'Undo Write report'})).toBeVisible();
 await expect.poll(()=>state.records[0].data.done).toBe(true);await page.waitForTimeout(1500);
 await expect(list).toContainText('Write report');
 await expect(list,'a task finished yesterday is gone today').not.toContainText('Old win');
 await page.getByRole('button',{name:'Undo Write report'}).click();
 await expect.poll(()=>state.records[0].data.done).toBe(false);await expect(page.getByRole('checkbox',{name:'Complete Write report'})).toHaveAttribute('aria-checked','false');
});

test('a habit that rests today still shows in the daily checklist as a quiet row',async({page})=>{
 const other=(new Date().getUTCDay()+3)%7;
 await fakeApi(page,[{id:'h1',kind:'habit',version:1,data:{title:'Reading',days:[other],active:true,startDate:'2026-01-01'}}]);
 await page.goto('/tasks');await page.getByRole('tab',{name:'Habits'}).or(page.getByRole('button',{name:'Habits',exact:true})).first().click();
 const row=page.locator('.dh-row.rest');await expect(row).toContainText('Reading');await expect(row).toContainText('Rest today');
});

test('on the Tasks tab a ticked task stays in Today for the day with an Undo, and a task finished yesterday is not there',async({page})=>{
 const state=await fakeApi(page,[task('t1','Write report'),task('t2','Old win',{done:true,completedAt:iso(-1,9),due:iso(-1)})]);
 await page.goto('/tasks');await page.getByRole('tab',{name:'Tasks'}).or(page.getByRole('button',{name:'Tasks',exact:true})).first().click();
 const rows=page.locator('.task-row');await expect(rows).toHaveCount(1);
 await page.getByRole('checkbox',{name:'Complete Write report'}).click();
 await expect.poll(()=>state.records[0].data.done).toBe(true);await page.waitForTimeout(2000);
 await expect(rows).toHaveCount(1);await expect(rows.first()).toContainText('Write report');await expect(page.getByRole('button',{name:'Undo Write report'})).toBeVisible();
 await expect(page.getByRole('checkbox',{name:'Complete Write report'})).toHaveAttribute('aria-checked','true');
 await page.getByRole('button',{name:'Undo Write report'}).click();
 await expect.poll(()=>state.records[0].data.done).toBe(false);await expect(page.getByRole('checkbox',{name:'Complete Write report'})).toHaveAttribute('aria-checked','false');
});
