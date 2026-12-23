import mappings from './source-mappings.json' with { type: 'json' };

export const categories = Object.freeze([
  { id:'CAT-001', name:'咖啡與茶葉', priority:'P0' },
  { id:'CAT-002', name:'飲品與冰品原料', priority:'P0' },
  { id:'CAT-003', name:'中西餐飲食材', priority:'P1' },
  { id:'CAT-004', name:'烘焙原物料', priority:'P1' },
  { id:'CAT-005', name:'冷藏冷凍食品', priority:'P1' },
  { id:'CAT-006', name:'素食及蔬食', priority:'P2' },
  { id:'CAT-007', name:'包裝材料與外帶耗材', priority:'P0' },
  { id:'CAT-008', name:'餐具及廚房器具', priority:'P1' },
  { id:'CAT-009', name:'清潔及衛生耗材', priority:'P0' },
  { id:'CAT-010', name:'商用機械與設備', priority:'P2' },
]);

export const sourceMappings = Object.freeze(mappings);
export const brandsAndCollections = Object.freeze([
  '精選萬事達','小廚師','食在多','木豆子咖啡','好韻茶','杜拜巧克力Q餅','小磨坊','東成','憶霖','牛頭牌','新光牌','飛馬','寶馬牌','馬玉山','柏泰','惠昇','安佳','OREO','三能','仙知味','S&B','小美冰淇淋'
]);
export const brandSubcategories = Object.freeze({
  精選萬事達:['商用茶葉','風味飲品','飲品加料','果汁糖漿','咖啡調飲','調飲粉'],
  小廚師:['烘焙粉','餡料','用糖','添加粉','堅果果乾','立烤麵糰／餅乾／塔皮','棉花糖／巧克力／裝飾'],
  食在多:['調理粉／椒鹽','麵食','冷凍火鍋料','雜貨／甜筒','冷凍餅皮'],
});

// Original mock SKUs. Images and prices in the shop fixture are illustrative, not supplier offers.
export const variants = Object.freeze([
  {sku:'HTC-CUP-12OZ-90',categoryId:'CAT-007',name:'12oz 外帶熱飲紙杯',spec:'90mm 口徑・雙層・50 個／條',stockUnit:'條',purchaseUnit:'條',packSize:1,piecesPerUnit:50,moq:1,orderMultiple:1,compatibility:{rimMm:90},stockType:'consumable',storageType:'ambient',mockPriceTwd:120},
  {sku:'HTC-LID-90-FLAT',categoryId:'CAT-007',name:'90mm 平口杯蓋',spec:'100 個／袋',stockUnit:'袋',purchaseUnit:'袋',packSize:1,piecesPerUnit:100,moq:1,orderMultiple:1,compatibility:{rimMm:90},stockType:'consumable',storageType:'ambient',mockPriceTwd:140},
  {sku:'HTC-BEAN-ESP-500',categoryId:'CAT-001',name:'義式配方咖啡豆',spec:'500 g／包',stockUnit:'包',purchaseUnit:'包',packSize:1,moq:1,orderMultiple:1,stockType:'consumable',storageType:'ambient',mockPriceTwd:450},
  {sku:'HTC-TEA-BAG-100',categoryId:'CAT-001',name:'原味紅茶茶包',spec:'100 入／盒',stockUnit:'盒',purchaseUnit:'盒',packSize:1,moq:1,orderMultiple:1,stockType:'consumable',storageType:'ambient',mockPriceTwd:280},
  {sku:'HTC-SYRUP-VAN-700',categoryId:'CAT-002',name:'香草風味糖漿',spec:'700 ml／瓶',stockUnit:'瓶',purchaseUnit:'瓶',packSize:1,moq:1,orderMultiple:1,stockType:'consumable',storageType:'ambient',mockPriceTwd:405},
  {sku:'HTC-CREAMER-50',categoryId:'CAT-002',name:'奶精球',spec:'50 入／盒',stockUnit:'盒',purchaseUnit:'盒',packSize:1,moq:1,orderMultiple:1,stockType:'consumable',storageType:'ambient',mockPriceTwd:110},
  {sku:'HTC-OIL-1L',categoryId:'CAT-003',name:'料理用植物油',spec:'1 L／瓶',stockUnit:'瓶',purchaseUnit:'瓶',packSize:1,moq:1,orderMultiple:1,stockType:'consumable',storageType:'ambient',mockPriceTwd:190},
  {sku:'HTC-FLOUR-1KG',categoryId:'CAT-004',name:'中筋麵粉',spec:'1 kg／包',stockUnit:'包',purchaseUnit:'包',packSize:1,moq:1,orderMultiple:1,stockType:'consumable',storageType:'ambient',mockPriceTwd:65},
  {sku:'HTC-CHEESE-1KG',categoryId:'CAT-005',name:'奶油乳酪',spec:'1 kg／包',stockUnit:'包',purchaseUnit:'包',packSize:1,moq:1,orderMultiple:1,stockType:'consumable',storageType:'chilled',mockPriceTwd:520},
  {sku:'HTC-VEGAN-1KG',categoryId:'CAT-006',name:'植物性蛋白原料',spec:'1 kg／包',stockUnit:'包',purchaseUnit:'包',packSize:1,moq:1,orderMultiple:1,stockType:'consumable',storageType:'ambient',mockPriceTwd:300},
  {sku:'HTC-MUG-300',categoryId:'CAT-008',name:'內用陶瓷馬克杯',spec:'300 ml／個',stockUnit:'個',purchaseUnit:'個',packSize:1,moq:1,orderMultiple:1,stockType:'durable',storageType:'ambient',mockPriceTwd:390},
  {sku:'HTC-CLEANER-1L',categoryId:'CAT-009',name:'廚房清潔劑',spec:'1 L／瓶',stockUnit:'瓶',purchaseUnit:'瓶',packSize:1,moq:1,orderMultiple:1,stockType:'consumable',storageType:'ambient',mockPriceTwd:400},
  {sku:'HTC-GLOVE-M-100',categoryId:'CAT-009',name:'丁腈手套',spec:'M 號・100 入／盒',stockUnit:'盒',purchaseUnit:'盒',packSize:1,moq:1,orderMultiple:1,stockType:'consumable',storageType:'ambient',mockPriceTwd:240},
  {sku:'HTC-GRINDER-E1',categoryId:'CAT-010',name:'電動磨豆機',spec:'測試型號 E1／台',stockUnit:'台',purchaseUnit:'台',packSize:1,moq:1,orderMultiple:1,stockType:'durable',storageType:'ambient',mockPriceTwd:null},
]);

export function validateCatalog(){
  const ids=new Set(categories.map(x=>x.id)), skus=new Set();
  if(ids.size!==10||sourceMappings.length!==59||brandsAndCollections.length!==22||Object.values(brandSubcategories).flat().length!==18)throw new Error('taxonomy fixture incomplete');
  for(const row of sourceMappings)if(!row.internalCategoryIds.length||row.internalCategoryIds.some(id=>!ids.has(id)))throw new Error('orphan source mapping');
  for(const v of variants){
    if(skus.has(v.sku)||!ids.has(v.categoryId)||!Number.isInteger(v.packSize)||v.packSize<=0)throw new Error('invalid SKU '+v.sku);
    skus.add(v.sku);
  }
  return true;
}
