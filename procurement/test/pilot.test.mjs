import test from 'node:test';
import assert from 'node:assert/strict';
import {categories,sourceMappings,brandsAndCollections,brandSubcategories,variants,validateCatalog} from '../src/catalog.mjs';
import {replenishment,allocateBudget,inventorySeverity} from '../src/core.mjs';
import {MockProcurementService} from '../src/service.mjs';

const cup=variants.find(x=>x.sku==='HTC-CUP-12OZ-90');
const row={available:2,min:1,safety:3,target:10,inbound:0};
const session={tenantId:'tenant-a',storeIds:['store-1'],role:'owner'};
const other={tenantId:'tenant-b',storeIds:['store-1'],role:'owner'};
const key='tenant-a:store-1';
const seed=()=>new MockProcurementService({seedStores:{[key]:{[cup.sku]:{...row}}}});

test('taxonomy and original mock SKU definitions remain complete and unambiguous',()=>{
  assert.equal(validateCatalog(),true);
  assert.equal(categories.length,10);assert.equal(sourceMappings.length,59);
  assert.equal(brandsAndCollections.length,22);assert.equal(Object.values(brandSubcategories).flat().length,18);
  assert.equal(new Set(variants.map(x=>x.sku)).size,variants.length);
  assert.equal(cup.compatibility.rimMm,90);
});
test('thresholds, inbound, pack conversion and zero need',()=>{
  assert.equal(inventorySeverity(row),'low');
  assert.equal(replenishment(row,cup).orderQty,8);
  assert.equal(replenishment({...row,inbound:3},cup).orderQty,5);
  assert.equal(replenishment({...row,inbound:8},cup).orderQty,0);
  assert.equal(replenishment({...row,available:null},cup).orderQty,null);
  const box={...cup,packSize:20,moq:1,orderMultiple:1};
  assert.deepEqual([replenishment(row,box).orderQty,replenishment(row,box).added,replenishment(row,box).overage],[1,20,12]);
  assert.equal(replenishment({...row,available:10},box).orderQty,0);
});
test('budget stays within cap and explains exclusions',()=>{
  const otherItem={...cup,sku:'OTHER',mockPriceTwd:400};
  const result=allocateBudget([
    {variant:otherItem,inventory:{available:4,min:1,safety:2,target:6},priceTwd:400},
    {variant:cup,inventory:{...row,available:1},priceTwd:120},
    {variant:{...cup,sku:'UNPRICED'},inventory:row,priceTwd:null},
  ],3000,{feesTwd:100});
  assert.ok(result.totalTwd<=3000);
  assert.equal(result.lines[0].sku,cup.sku);
  assert.equal(result.excluded.find(x=>x.sku==='UNPRICED').reason,'無有效報價');
  assert.equal(result.lines.reduce((sum,x)=>sum+x.costTwd,100),result.totalTwd);
});
test('store scope, versions, idempotency, quote tampering and receipts',()=>{
  const service=seed();
  assert.equal(service.suggestions(session,'store-1')[0].orderQty,8);
  assert.deepEqual(service.inventory(other,'store-1'),[]);
  assert.throws(()=>service.order(other,'store-1','anything'),{status:404});
  const stock=service.inventory(session,'store-1')[0];
  const updated=service.count(session,'store-1',{sku:cup.sku,available:2,expectedVersion:stock.version,requestId:'count-1'});
  assert.equal(updated.version,2);
  assert.equal(service.count(session,'store-1',{sku:cup.sku,available:2,expectedVersion:stock.version,requestId:'count-1'}).version,2);
  assert.throws(()=>service.count(session,'store-1',{sku:cup.sku,available:3,expectedVersion:stock.version,requestId:'count-1'}),{status:409});
  assert.throws(()=>service.count(session,'store-1',{sku:cup.sku,available:2,expectedVersion:stock.version,requestId:'count-2'}),{status:412});
  const quote=service.quote(session,'store-1',{lines:[{sku:cup.sku,orderQty:8}],requestId:'quote-1'});
  assert.throws(()=>service.confirm(session,'store-1',{quote:{...quote,amountTwd:1},requestId:'order-bad'}),{status:409});
  const order=service.confirm(session,'store-1',{quote,requestId:'order-1'});
  assert.equal(order.state,'STORE_CONFIRMED');
  assert.equal(service.confirm(session,'store-1',{quote,requestId:'order-1'}).id,order.id);
  assert.throws(()=>service.confirm(session,'store-1',{quote,requestId:'order-2'}),{status:409});
  assert.equal(service.suggestions(session,'store-1')[0].orderQty,0);
  let current=order;
  for(const [i,state] of ['HTC_ACCEPTED','PREPARING','SHIPPED'].entries())current=service.advance(session,'store-1',{id:order.id,state,expectedVersion:current.version,requestId:'advance-'+i});
  assert.equal(service.inventory(session,'store-1')[0].available,2);
  const part=service.receive(session,'store-1',{id:order.id,lines:[{sku:cup.sku,acceptedQty:3}],expectedVersion:current.version,requestId:'receive-1'});
  assert.equal(part.state,'PARTIALLY_RECEIVED');
  assert.equal(service.inventory(session,'store-1')[0].available,5);
  assert.equal(service.inventory(session,'store-1')[0].inbound,5);
  assert.equal(service.receive(session,'store-1',{id:order.id,lines:[{sku:cup.sku,acceptedQty:3}],expectedVersion:current.version,requestId:'receive-1'}).version,part.version);
  assert.equal(service.inventory(session,'store-1')[0].available,5);
  const done=service.receive(session,'store-1',{id:order.id,lines:[{sku:cup.sku,acceptedQty:5}],expectedVersion:part.version,requestId:'receive-2'});
  assert.equal(done.state,'RECEIVED');
  assert.equal(service.inventory(session,'store-1')[0].available,10);
  assert.equal(service.inventory(session,'store-1')[0].inbound,0);
  assert.deepEqual(service.ordersFor(other,'store-1'),[]);
  assert.throws(()=>service.count({...session,role:'clerk'},'store-1',{sku:cup.sku,available:1,expectedVersion:1,requestId:'clerk'}),{status:403});
});
test('cancellation releases inbound; returns reverse stock once',()=>{
  const service=seed();
  const firstQuote=service.quote(session,'store-1',{lines:[{sku:cup.sku,orderQty:8}],requestId:'cq-1'});
  const first=service.confirm(session,'store-1',{quote:firstQuote,requestId:'co-1'});
  assert.equal(service.inventory(session,'store-1')[0].inbound,8);
  assert.equal(service.cancel(session,'store-1',{id:first.id,expectedVersion:first.version,requestId:'cancel-1'}).state,'CANCELLED');
  assert.equal(service.inventory(session,'store-1')[0].inbound,0);
  const secondQuote=service.quote(session,'store-1',{lines:[{sku:cup.sku,orderQty:8}],requestId:'cq-2'});
  let order=service.confirm(session,'store-1',{quote:secondQuote,requestId:'co-2'});
  for(const [i,state] of ['HTC_ACCEPTED','PREPARING','SHIPPED'].entries())order=service.advance(session,'store-1',{id:order.id,state,expectedVersion:order.version,requestId:'ca-'+i});
  order=service.receive(session,'store-1',{id:order.id,lines:[{sku:cup.sku,acceptedQty:7,rejectedQty:1}],expectedVersion:order.version,requestId:'cr-1'});
  assert.equal(order.state,'EXCEPTION_CLOSED');
  assert.equal(service.inventory(session,'store-1')[0].available,9);
  const returned=service.returnReceived(session,'store-1',{id:order.id,lines:[{sku:cup.sku,quantity:2}],expectedVersion:order.version,requestId:'ret-1'});
  assert.equal(service.inventory(session,'store-1')[0].available,7);
  assert.equal(service.returnReceived(session,'store-1',{id:order.id,lines:[{sku:cup.sku,quantity:2}],expectedVersion:order.version,requestId:'ret-1'}).version,returned.version);
  assert.equal(service.inventory(session,'store-1')[0].available,7);
  assert.throws(()=>service.returnReceived(session,'store-1',{id:order.id,lines:[{sku:cup.sku,quantity:6}],expectedVersion:returned.version,requestId:'ret-2'}),{status:409});
});
test('uncounted inventory is not silently treated as zero',()=>{
 const service=new MockProcurementService({seedStores:{[key]:{[cup.sku]:{available:null,min:0,safety:1,target:5,inbound:0}}}});
 assert.equal(service.suggestions(session,'store-1')[0].need,null);
 const quote=service.quote(session,'store-1',{lines:[{sku:cup.sku,orderQty:1}],requestId:'unknown-q'});
 let order=service.confirm(session,'store-1',{quote,requestId:'unknown-o'});
 for(const [i,state] of ['HTC_ACCEPTED','PREPARING','SHIPPED'].entries())order=service.advance(session,'store-1',{id:order.id,state,expectedVersion:order.version,requestId:'unknown-a'+i});
 assert.throws(()=>service.receive(session,'store-1',{id:order.id,lines:[{sku:cup.sku,acceptedQty:1}],expectedVersion:order.version,requestId:'unknown-r'}),{status:409});
 assert.equal(service.inventory(session,'store-1')[0].available,null);
});
