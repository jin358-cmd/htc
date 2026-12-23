import {variants} from './catalog.mjs';
import {integer,replenishment,allocateBudget} from './core.mjs';

const writeRoles=new Set(['owner','manager']);
const clone=value=>structuredClone(value);
const fail=(status,message)=>Object.assign(new Error(message),{status});

// Deliberately in-memory. This adapter never sends a purchase order or payment.
export class MockProcurementService{
  constructor({seedStores={}}={}){
    this.items=new Map(variants.map(v=>[v.sku,v]));
    this.stores=new Map(Object.entries(seedStores).map(([id,rows])=>[id,new Map(Object.entries(rows).map(([sku,row])=>[sku,{...row,version:1}]))]));
    this.orders=new Map();this.quotes=new Map();this.usedQuotes=new Set();this.idempotency=new Map();this.audit=[];this.sequence=0;
  }
  #scope(session,storeId,write=false){
    if(!session?.tenantId||!session.storeIds?.includes(storeId))throw fail(403,'store forbidden');
    if(write&&!writeRoles.has(session.role))throw fail(403,'write forbidden');
    const key=session.tenantId+':'+storeId;
    if(!this.stores.has(key))this.stores.set(key,new Map());
    return {key,rows:this.stores.get(key)};
  }
  #once(scope,action,key,payload,operation){
    if(!key||typeof key!=='string')throw fail(400,'Idempotency-Key required');
    const id=scope+':'+action+':'+key,hash=JSON.stringify(payload);
    const existing=this.idempotency.get(id);
    if(existing){if(existing.hash!==hash)throw fail(409,'idempotency payload differs');return clone(existing.result);}
    const result=operation();this.idempotency.set(id,{hash,result:clone(result)});return clone(result);
  }
  catalog({categoryId,query=''}={}){
    return variants.filter(v=>(!categoryId||v.categoryId===categoryId)&&v.name.includes(query)).map(v=>clone({...v,publicationState:'mock_fixture',approvedOffer:null}));
  }
  inventory(session,storeId){
    const {rows}=this.#scope(session,storeId);
    return [...rows].map(([sku,row])=>({sku,...clone(row)}));
  }
  count(session,storeId,{sku,available,expectedVersion,requestId}){
    const {key,rows}=this.#scope(session,storeId,true);
    return this.#once(key,'count',requestId,{sku,available,expectedVersion},()=>{
      if(!this.items.has(sku))throw fail(404,'SKU missing');integer(available,'available');
      let row=rows.get(sku);
      if(!row){
        if(expectedVersion!==0)throw fail(412,'inventory version changed');
        row={available:null,min:0,safety:0,target:0,inbound:0,version:0};rows.set(sku,row);
      }
      if(row.version!==expectedVersion)throw fail(412,'inventory version changed');
      row.available=available;row.version++;row.lastCountAt=new Date().toISOString();
      this.audit.push({scope:key,action:'count',sku,requestId,at:row.lastCountAt});
      return {sku,...row};
    });
  }
  setThresholds(session,storeId,{sku,min,safety,target,expectedVersion,requestId}){
    const {key,rows}=this.#scope(session,storeId,true);
    return this.#once(key,'threshold',requestId,{sku,min,safety,target,expectedVersion},()=>{
      integer(min,'min');integer(safety,'safety');integer(target,'target');
      if(min>safety||safety>target)throw fail(400,'threshold order must be min <= safety <= target');
      const row=rows.get(sku);if(!row)throw fail(404,'inventory missing');
      if(row.version!==expectedVersion)throw fail(412,'inventory version changed');
      Object.assign(row,{min,safety,target,version:row.version+1});
      this.audit.push({scope:key,action:'threshold',sku,requestId,at:new Date().toISOString()});
      return {sku,...row};
    });
  }
  suggestions(session,storeId){
    const {rows}=this.#scope(session,storeId);
    return [...rows].map(([sku,row])=>({sku,...replenishment(row,this.items.get(sku))}));
  }
  budget(session,storeId,budgetTwd){
    const {rows}=this.#scope(session,storeId);
    return allocateBudget([...rows].map(([sku,inventory])=>({variant:this.items.get(sku),inventory,priceTwd:this.items.get(sku).mockPriceTwd,quoteValid:true})),budgetTwd);
  }
  quote(session,storeId,{lines,requestId}){
    const {key}=this.#scope(session,storeId,true);
    return this.#once(key,'quote',requestId,{lines},()=>{
      if(!Array.isArray(lines)||!lines.length)throw fail(400,'empty cart');
      const seen=new Set();let amountTwd=0;
      const quoted=lines.map(({sku,orderQty})=>{
        const item=this.items.get(sku);
        if(!item||seen.has(sku))throw fail(400,'invalid or duplicate SKU');seen.add(sku);
        integer(orderQty,'orderQty');
        if(!orderQty||orderQty<item.moq||orderQty%item.orderMultiple)throw fail(400,'invalid pack/MOQ');
        if(!Number.isSafeInteger(item.mockPriceTwd)||item.mockPriceTwd<=0)throw fail(409,'mock price unavailable');
        const line={sku,orderQty,unit:item.purchaseUnit,unitPriceTwd:item.mockPriceTwd,amountTwd:orderQty*item.mockPriceTwd};
        amountTwd+=line.amountTwd;return line;
      });
      const result={quoteId:'MOCK-Q-'+(++this.sequence),scope:key,lines:quoted,amountTwd,currency:'TWD',state:'QUOTED',mock:true,expiresAt:new Date(Date.now()+15*60_000).toISOString()};
      this.quotes.set(result.quoteId,clone(result));
      return result;
    });
  }
  confirm(session,storeId,{quote,requestId}){
    const {key,rows}=this.#scope(session,storeId,true);
    return this.#once(key,'confirm',requestId,{quote},()=>{
      const issued=this.quotes.get(quote.quoteId);
      if(!issued||this.usedQuotes.has(quote.quoteId)||issued.scope!==key||issued.state!=='QUOTED'||Date.parse(issued.expiresAt)<Date.now()||JSON.stringify(issued)!==JSON.stringify(quote))throw fail(409,'invalid, modified or expired quote');
      let amountTwd=0;
      const lines=quote.lines.map(line=>{
        const item=this.items.get(line.sku);
        if(!item||item.mockPriceTwd!==line.unitPriceTwd||line.amountTwd!==line.orderQty*item.mockPriceTwd||line.orderQty<item.moq||line.orderQty%item.orderMultiple)throw fail(409,'quote changed');
        amountTwd+=line.amountTwd;return {...line,acceptedQty:0,rejectedQty:0,returnedQty:0};
      });
      if(amountTwd!==quote.amountTwd)throw fail(409,'total changed');
      const id='MOCK-PO-'+(++this.sequence),order={id,scope:key,storeId,state:'STORE_CONFIRMED',lines,amountTwd,version:1,mock:true,events:[]};
      this.orders.set(id,order);
      this.usedQuotes.add(quote.quoteId);
      for(const line of lines){const row=rows.get(line.sku);if(row){row.inbound=(row.inbound||0)+line.orderQty*this.items.get(line.sku).packSize;row.version++;}}
      this.audit.push({scope:key,action:'confirm',id,requestId,at:new Date().toISOString()});
      return order;
    });
  }
  ordersFor(session,storeId){const {key}=this.#scope(session,storeId);return [...this.orders.values()].filter(o=>o.scope===key).map(clone);}
  order(session,storeId,id){const {key}=this.#scope(session,storeId);const order=this.orders.get(id);if(!order||order.scope!==key)throw fail(404,'order missing');return clone(order);}
  advance(session,storeId,{id,state,expectedVersion,requestId}){
    const {key}=this.#scope(session,storeId,true);
    return this.#once(key,'advance',requestId,{id,state,expectedVersion},()=>{
      const order=this.orders.get(id);if(!order||order.scope!==key)throw fail(404,'order missing');
      if(order.version!==expectedVersion)throw fail(412,'order version changed');
      const next={STORE_CONFIRMED:'HTC_ACCEPTED',HTC_ACCEPTED:'PREPARING',PREPARING:'SHIPPED'};
      if(next[order.state]!==state)throw fail(409,'invalid state transition');
      order.state=state;order.version++;return order;
    });
  }
  receive(session,storeId,{id,lines,expectedVersion,requestId}){
    const {key,rows}=this.#scope(session,storeId,true);
    return this.#once(key,'receive',requestId,{id,lines,expectedVersion},()=>{
      const order=this.orders.get(id);if(!order||order.scope!==key)throw fail(404,'order missing');
      if(order.version!==expectedVersion)throw fail(412,'order version changed');
      if(!['SHIPPED','PARTIALLY_RECEIVED'].includes(order.state))throw fail(409,'not shippable');
      if(!Array.isArray(lines)||!lines.length)throw fail(400,'empty receipt');
      const seen=new Set(),updates=[];
      for(const line of lines){
        const source=order.lines.find(item=>item.sku===line.sku);
        if(!source||seen.has(line.sku))throw fail(400,'invalid receipt SKU');seen.add(line.sku);
        const accepted=integer(line.acceptedQty,'accepted'),rejected=integer(line.rejectedQty??0,'rejected');
        if(!accepted&&!rejected||source.acceptedQty+source.rejectedQty+accepted+rejected>source.orderQty)throw fail(409,'receipt exceeds order');
        const row=rows.get(line.sku);
        if(!row||row.available===null)throw fail(409,'inventory count required before receipt');
        updates.push({source,accepted,rejected});
      }
      for(const {source,accepted,rejected} of updates){
        const row=rows.get(source.sku),pack=this.items.get(source.sku).packSize;
        source.acceptedQty+=accepted;source.rejectedQty+=rejected;
        if(row){row.available=(row.available??0)+accepted*pack;row.inbound-= (accepted+rejected)*pack;row.version++;}
      }
      order.version++;order.events.push({requestId,lines:clone(lines),at:new Date().toISOString()});
      order.state=order.lines.every(line=>line.acceptedQty+line.rejectedQty===line.orderQty)?
        (order.lines.some(line=>line.rejectedQty>0)?'EXCEPTION_CLOSED':'RECEIVED'):'PARTIALLY_RECEIVED';
      this.audit.push({scope:key,action:'receive',id,requestId,at:new Date().toISOString()});
      return order;
    });
  }
  cancel(session,storeId,{id,expectedVersion,requestId}){
    const {key,rows}=this.#scope(session,storeId,true);
    return this.#once(key,'cancel',requestId,{id,expectedVersion},()=>{
      const order=this.orders.get(id);if(!order||order.scope!==key)throw fail(404,'order missing');
      if(order.version!==expectedVersion)throw fail(412,'order version changed');
      if(!['STORE_CONFIRMED','HTC_ACCEPTED','PREPARING'].includes(order.state))throw fail(409,'cannot cancel after shipping');
      for(const line of order.lines){const row=rows.get(line.sku);if(row){row.inbound-=line.orderQty*this.items.get(line.sku).packSize;row.version++;}}
      order.state='CANCELLED';order.version++;
      this.audit.push({scope:key,action:'cancel',id,requestId,at:new Date().toISOString()});
      return order;
    });
  }
  returnReceived(session,storeId,{id,lines,expectedVersion,requestId}){
    const {key,rows}=this.#scope(session,storeId,true);
    return this.#once(key,'return',requestId,{id,lines,expectedVersion},()=>{
      const order=this.orders.get(id);if(!order||order.scope!==key)throw fail(404,'order missing');
      if(order.version!==expectedVersion)throw fail(412,'order version changed');
      if(!['RECEIVED','PARTIALLY_RECEIVED','EXCEPTION_CLOSED'].includes(order.state))throw fail(409,'not received');
      if(!Array.isArray(lines)||!lines.length)throw fail(400,'empty return');
      const seen=new Set(),updates=[];
      for(const {sku,quantity} of lines){
        const line=order.lines.find(entry=>entry.sku===sku);if(!line||seen.has(sku))throw fail(400,'invalid return SKU');seen.add(sku);
        integer(quantity,'quantity');
        const row=rows.get(sku),stockUnits=quantity*this.items.get(sku).packSize;
        if(!quantity||quantity>line.acceptedQty-line.returnedQty||row&&row.available<stockUnits)throw fail(409,'return exceeds received or available');
        updates.push({line,row,quantity,stockUnits});
      }
      for(const {line,row,quantity,stockUnits} of updates){line.returnedQty+=quantity;if(row){row.available-=stockUnits;row.version++;}}
      order.version++;order.events.push({requestId,type:'RETURN',lines:clone(lines),at:new Date().toISOString()});
      this.audit.push({scope:key,action:'return',id,requestId,at:new Date().toISOString()});
      return order;
    });
  }
}
