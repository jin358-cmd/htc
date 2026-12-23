import {categories} from './catalog.mjs';
import {MockProcurementService} from './service.mjs';

const result=(status,body)=>({status,body,headers:{'content-type':'application/json','x-procurement-mode':'mock-v1'}});
const error=(status,message)=>result(status,{error:message,mock:true});

// Versioned, in-process contract adapter. No externally reachable HTTP listener is provided.
export function createMockApi(service=new MockProcurementService()){
  return async function request({method='GET',path='/',session=null,headers={},body={}}={}){
    try{
      const url=new URL(path,'https://mock.invalid');
      const pathname=url.pathname;
      if(method==='GET'&&pathname==='/v1/catalog/categories')return result(200,{items:categories,mock:true});
      if(method==='GET'&&pathname==='/v1/catalog/items'){
        const categoryId=url.searchParams.get('category'),query=url.searchParams.get('query')||'',cursor=Number(url.searchParams.get('cursor')||0);
        if(!Number.isSafeInteger(cursor)||cursor<0)return error(400,'invalid cursor');
        const all=service.catalog({categoryId,query});
        return result(200,{items:all.slice(cursor,cursor+20),nextCursor:cursor+20<all.length?String(cursor+20):null,mock:true});
      }
      const offer=pathname.match(/^\/v1\/catalog\/variants\/([^/]+)\/offers$/);
      if(method==='GET'&&offer){
        const item=service.catalog().find(entry=>entry.sku===decodeURIComponent(offer[1]));
        return item?result(200,{sku:item.sku,approvedOffers:[],mockPriceTwd:item.mockPriceTwd,mock:true}):error(404,'SKU missing');
      }
      if(!session)return error(401,'authentication required');
      const stock=pathname.match(/^\/v1\/stores\/([^/]+)\/inventory(?:\/(count|thresholds))?$/);
      if(stock){
        const storeId=decodeURIComponent(stock[1]);
        if(method==='GET'&&!stock[2])return result(200,{items:service.inventory(session,storeId),mock:true});
        if(method==='POST'&&stock[2]){
          const params={...body,requestId:headers['Idempotency-Key']};
          return result(200,stock[2]==='count'?service.count(session,storeId,params):service.setThresholds(session,storeId,params));
        }
      }
      if(method==='POST'&&pathname==='/v1/procurement/suggestions')return result(200,{items:service.suggestions(session,body.storeId),mock:true});
      if(method==='POST'&&pathname==='/v1/procurement/budget')return result(200,{...service.budget(session,body.storeId,body.budgetTwd),mock:true});
      if(method==='POST'&&pathname==='/v1/procurement/quotes')return result(200,service.quote(session,body.storeId,{lines:body.lines,requestId:headers['Idempotency-Key']}));
      if(method==='POST'&&pathname==='/v1/procurement/orders'){
        const quote=service.quotes.get(body.quoteId);
        if(!quote)return error(404,'quote missing');
        return result(200,service.confirm(session,body.storeId,{quote,requestId:headers['Idempotency-Key']}));
      }
      if(method==='GET'&&pathname==='/v1/procurement/orders')return result(200,{items:service.ordersFor(session,url.searchParams.get('storeId')),mock:true});
      const order=pathname.match(/^\/v1\/procurement\/orders\/([^/]+)(?:\/(advance|receipts|cancel|returns))?$/);
      if(order){
        const id=decodeURIComponent(order[1]);
        if(method==='GET'&&!order[2])return result(200,service.order(session,url.searchParams.get('storeId'),id));
        if(method==='POST'&&order[2]==='advance')return result(200,service.advance(session,body.storeId,{id,state:body.state,expectedVersion:body.expectedVersion,requestId:headers['Idempotency-Key']}));
        if(method==='POST'&&order[2]==='receipts')return result(200,service.receive(session,body.storeId,{id,lines:body.lines,expectedVersion:body.expectedVersion,requestId:headers['Idempotency-Key']}));
        if(method==='POST'&&order[2]==='cancel')return result(200,service.cancel(session,body.storeId,{id,expectedVersion:body.expectedVersion,requestId:headers['Idempotency-Key']}));
        if(method==='POST'&&order[2]==='returns')return result(200,service.returnReceived(session,body.storeId,{id,lines:body.lines,expectedVersion:body.expectedVersion,requestId:headers['Idempotency-Key']}));
      }
      return error(404,'route missing');
    }catch(cause){return error(Number.isInteger(cause.status)?cause.status:400,cause.message||'invalid request');}
  };
}
