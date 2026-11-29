import {test} from 'node:test';
import assert from 'node:assert/strict';
import {plans} from '../packages/shared/src/index';

test('Pro costs 9.99 a month; Lifetime and Free are unchanged',()=>{
 assert.equal(plans.Pro.price,9.99);
 assert.equal(plans.Lifetime.price,99.99);
 assert.equal(plans.Free.price,0);
});
