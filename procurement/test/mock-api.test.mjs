import test from 'node:test';
import assert from 'node:assert/strict';
import {createMockApi} from '../src/mock-api.mjs';
import {MockProcurementService} from '../src/service.mjs';

test('API contract uses session scope, idempotency and server quote',async()=>{
 const sku='HTC-CUP-12OZ-90',session={tenantId:'A',storeIds:['S'],role:'owner'};
 const service=new MockProcurementService({seedStores:{'A:S':{[sku]:{available:2,min:1,safety:3,target:10,inbound:0}}}});
 const request=createMockApi(service);
 const get=(path,auth=session)=>request({method:'GET',path,session:auth});
 const post=(path,body,key='key')=>request({method:'POST',path,body,session,headers:{'Idempotency-Key':key}});
 assert.equal((await get('/v1/catalog/categories',null)).body.items.length,10);
 assert.equal((await get('/v1/stores/S/inventory',null)).status,401);
 assert.equal((await get('/v1/stores/OTHER/inventory')).status,403);
 assert.equal((await get('/v1/catalog/items')).body.items.some(item=>item.sku===sku),true);
 const quote=await post('/v1/procurement/quotes',{storeId:'S',lines:[{sku,orderQty:8}]},'q-1');
 assert.equal(quote.status,200);
 const confirmed=await post('/v1/procurement/orders',{storeId:'S',quoteId:quote.body.quoteId},'o-1');
 assert.equal(confirmed.status,200);
 assert.equal((await post('/v1/procurement/orders',{storeId:'S',quoteId:quote.body.quoteId},'o-1')).body.id,confirmed.body.id);
 assert.equal((await post('/v1/procurement/orders',{storeId:'S',quoteId:quote.body.quoteId},'o-2')).status,409);
 assert.equal((await get('/v1/procurement/orders?storeId=S')).body.items.length,1);
 assert.equal((await get('/v1/procurement/orders?storeId=S',{tenantId:'B',storeIds:['S'],role:'owner'})).body.items.length,0);
});
