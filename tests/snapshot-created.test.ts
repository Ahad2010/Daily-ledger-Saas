import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startApi} from './support/api';
const skip=!process.env.TEST_DATABASE_URL;

test('the snapshot tells the web app when the account was created, so the month list can start there',{skip,timeout:120000},async()=>{
 const api=await startApi(4130);
 try{
  const user=await api.user();
  const created=(await api.pool.query('SELECT "createdAt" FROM "User" WHERE id=$1',[user.id]) as any).rows[0].createdAt as Date;
  const snapshot=await user.json<any>('/api/snapshot');
  assert.equal(snapshot.profile.createdAt,created.toISOString());
 }finally{await api.stop();}
});
