export const integer=(value,label)=>{
  if(!Number.isSafeInteger(value)||value<0)throw new RangeError(label+' must be a nonnegative integer');
  return value;
};

export function inventorySeverity(row){
  if(row.available===null||row.available===undefined)return 'unknown';
  const available=integer(row.available,'available');
  const min=integer(row.min,'min'), safety=integer(row.safety,'safety');
  if(min>safety)throw new RangeError('min exceeds safety');
  return available<=min?'critical':available<=safety?'low':'normal';
}

export function replenishment(row,variant){
  const severity=inventorySeverity(row);
  if(severity==='unknown')return {severity,need:null,orderQty:null,added:null,overage:null,reason:'尚未盤點'};
  const target=integer(row.target,'target'), safety=integer(row.safety,'safety');
  if(safety>target)throw new RangeError('safety exceeds target');
  const inbound=integer(row.inbound??0,'inbound');
  const pack=integer(variant.packSize,'packSize');
  const multiple=integer(variant.orderMultiple,'orderMultiple');
  const moq=integer(variant.moq,'moq');
  if(!pack||!multiple||!moq)throw new RangeError('pack, multiple and MOQ must be positive');
  const need=Math.max(0,target-row.available-inbound);
  if(!need)return {severity,need:0,orderQty:0,added:0,overage:0,reason:'已達目標庫存'};
  const orderQty=Math.ceil(Math.max(moq,Math.ceil(need/pack))/multiple)*multiple;
  const added=orderQty*pack;
  return {severity,need,orderQty,added,overage:added-need,reason:added>need?'依採購包裝、MOQ／倍數補足':'補至目標庫存'};
}

const severityRank={critical:0,low:1,normal:2,unknown:3};
export function allocateBudget(rows,budgetTwd,{feesTwd=0}={}){
  integer(budgetTwd,'budget');integer(feesTwd,'fees');
  const remainingStart=budgetTwd-feesTwd;
  if(remainingStart<0)return {lines:[],excluded:rows.map(row=>({sku:row.variant.sku,reason:'必要費用超過預算'})),feesTwd,totalTwd:0,remainingTwd:budgetTwd};
  const sorted=[...rows].sort((a,b)=>severityRank[inventorySeverity(a.inventory)]-severityRank[inventorySeverity(b.inventory)]||
   (b.consumption30d||0)-(a.consumption30d||0)||a.variant.sku.localeCompare(b.variant.sku));
  let available=remainingStart;
  const lines=[],excluded=[];
  for(const row of sorted){
    const {variant,inventory,priceTwd}=row;
    const suggestion=replenishment(inventory,variant);
    if(!suggestion.orderQty){excluded.push({sku:variant.sku,reason:suggestion.need===null?'庫存未知':'無補貨需求'});continue;}
    if(!Number.isSafeInteger(priceTwd)||priceTwd<=0||row.quoteValid===false){excluded.push({sku:variant.sku,reason:'無有效報價'});continue;}
    const multiple=variant.orderMultiple,first=Math.ceil(variant.moq/multiple)*multiple;
    const affordable=Math.floor(available/(priceTwd*multiple))*multiple;
    const qty=Math.min(suggestion.orderQty,affordable);
    if(qty<first){excluded.push({sku:variant.sku,reason:'MOQ 或必要費用超過剩餘預算'});continue;}
    const cost=qty*priceTwd;
    lines.push({sku:variant.sku,orderQty:qty,costTwd:cost,severity:suggestion.severity,reason:qty<suggestion.orderQty?'預算僅能補足部分需求':suggestion.reason});
    available-=cost;
  }
  return {lines,excluded,feesTwd,totalTwd:budgetTwd-available,remainingTwd:available};
}
