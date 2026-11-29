import {test,expect,type Page} from '@playwright/test';
import {demoSnapshot} from '../../packages/shared/src/index';

// A small stateful stand-in for the API: it enforces the same version check as the real one (409 when the version is stale) and answers slowly,
// so two quick taps on the same box overlap the way they do on a real connection.
async function fakeApi(page:Page,records:any[],delay=500){
 const s=demoSnapshot();s.profile={...s.profile,plan:'Pro',timezone:'UTC',email:'today@example.com',onboardingCompletedAt:'2026-10-01T00:00:00Z'};
 const state={records,conflicts:0,patches:[] as any[]};
 await page.route('**/backend/auth/me',r=>r.fulfill({json:{user:{name:s.profile.name,email:s.profile.email,status:'active'},csrf:'fixture'}}));
 await page.route('**/backend/api/referrals',r=>r.fulfill({json:{code:'x',link:'x',total:0,paid:true,rankingActive:true,rank:null,leaders:[]}}));
 await page.route('**/backend/api/snapshot',r=>r.fulfill({json:{...s,records:state.records}}));
 await page.route('**/backend/api/records/*',async r=>{
  const body=r.request().postDataJSON(),index=state.records.findIndex(x=>x.id===body.id);state.patches.push(body);
  await new Promise(done=>setTimeout(done,delay));
  if(index<0||state.records[index].version!==body.version){state.conflicts++;return r.fulfill({status:409,json:{error:'This record changed. Reload the workspace before saving.'}});}
  const saved={...state.records[index],data:body.data,version:state.records[index].version+1};state.records[index]=saved;return r.fulfill({json:saved});
 });
 return state;
}
const today=()=>new Date().toISOString().slice(0,10);

test('a finished workout can be unticked again',async({page})=>{
 const state=await fakeApi(page,[{id:'w1',kind:'workout',version:1,data:{title:'Strength',date:today(),type:'Strength',duration:30,intensity:'Moderate',done:true}}],50);
 await page.goto('/today');const tick=page.getByRole('checkbox',{name:'Complete workout Strength'});
 await expect(tick).toHaveAttribute('aria-checked','true');await tick.click();
 await expect(tick).toHaveAttribute('aria-checked','false');await expect.poll(()=>state.records[0].data.done).toBe(false);
});

test('a second tap while the first is still being saved never clashes with the server or flips the box by itself',async({page})=>{
 const state=await fakeApi(page,[{id:'m1',kind:'meal',version:1,data:{title:'Burger',date:today(),slot:'Dinner',notes:'',eaten:false}}],700);
 await page.goto('/today');const tick=page.getByRole('checkbox',{name:'Eaten Burger'});
 await tick.click();await page.waitForTimeout(500);await tick.click();
 await expect.poll(()=>state.patches.length,{timeout:15000}).toBe(2);await page.waitForTimeout(6000);
 expect(state.conflicts,'no save was rejected for a stale version').toBe(0);
 expect(state.records[0].data.eaten,'the server ends where the last tap left it').toBe(false);
 await expect(tick).toHaveAttribute('aria-checked','false');
});

test('one tap on a meal stays ticked after the page refreshes its data',async({page})=>{
 const state=await fakeApi(page,[{id:'m1',kind:'meal',version:1,data:{title:'Burger',date:today(),slot:'Dinner',notes:'',eaten:false}}],1500);
 await page.goto('/today');const tick=page.getByRole('checkbox',{name:'Eaten Burger'});
 await tick.click();await page.waitForTimeout(9000);
 await expect(tick).toHaveAttribute('aria-checked','true');expect(state.records[0].data.eaten).toBe(true);
});

test('a new habit is scheduled every day unless the person picks days',async({page})=>{
 await fakeApi(page,[],50);await page.goto('/today');
 await page.getByRole('button',{name:/add habit/i}).first().click();const dialog=page.getByRole('dialog');await dialog.getByLabel('Habit name').fill('Reading');await dialog.getByRole('button',{name:/^(Next|Continue)/}).click();
 const days=page.locator('.weekday-picker button');await expect(days).toHaveCount(7);for(let i=0;i<7;i++)await expect(days.nth(i)).toHaveAttribute('aria-pressed','true');
});

test('when habits exist but none is for today, Today says so instead of looking empty',async({page})=>{
 const otherDay=(new Date().getUTCDay()+3)%7;
 await fakeApi(page,[{id:'h1',kind:'habit',version:1,data:{title:'Reading',days:[otherDay],active:true,startDate:'2026-01-01'}}],50);await page.goto('/today');
 await expect(page.locator('.today-card').filter({hasText:'Habits'})).toContainText('1 habit is scheduled on other days');
});

test('rapid clicking a meal box settles on the last tap and does not keep flipping after the mouse stops',async({page})=>{
 const state=await fakeApi(page,[{id:'m1',kind:'meal',version:1,data:{title:'Samosa',date:today(),slot:'Dinner',notes:'',eaten:false}}],300);
 await page.goto('/today');const tick=page.getByRole('checkbox',{name:'Eaten Samosa'});
 for(let i=0;i<9;i++)await tick.click({delay:0});
 // nine taps from an unticked box end ticked. After the last tap the box must not change on its own.
 const seen=new Set<string>();const end=Date.now()+6000;
 while(Date.now()<end){seen.add(String(await tick.getAttribute('aria-checked')));await page.waitForTimeout(100);}
 expect([...seen],'the box shows one state the whole time after the last tap').toEqual(['true']);
 expect(state.conflicts).toBe(0);expect(state.patches.length,'saves are one at a time, never more than one per tap').toBeLessThanOrEqual(9);
 expect(state.records[0].data.eaten).toBe(true);
});
