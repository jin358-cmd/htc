# 弘泰智慧集採測試核心（HTC-PROC-20261223-001）

這是獨立的 mock 開發版，供嘉恩咖啡店家端試點。**沒有正式商品供貨、付款、供應商通知或外部 API 服務。** `src/catalog.mjs` 中的原創 SKU 和價格皆為測試資料；`src/source-mappings.json` 的 59 筆開南分類只做來源分類參考，不代表合作或授權。

## 執行

```sh
cd procurement
npm test
node scripts/export-coffee.mjs /workspace/coffee/public/procurement-taxonomy.js
```

匯出的 `procurement-taxonomy.js` 是供嘉恩端離線查閱的分類快照。弘泰 `src/catalog.mjs` 是這份測試資料的來源；未來正式整合應由受控 API 供應，並以核准的 SKU 與 offer 取代 mock fixture。

## 模組

- `src/catalog.mjs`：十個內部分類、59 個來源分類映射、品牌參考、原創示意 SKU。
- `src/core.mjs`：最低／安全／目標庫存判斷、在途扣除、整包與 MOQ 補貨、預算分配。
- `src/service.mjs`：記憶體內的店家範圍、盤點、報價、採購、取消、收貨與退回狀態機，含版本及冪等檢查。
- `src/mock-api.mjs`：`/v1` 版的 in-process 合約 adapter；不是公開 HTTP endpoint。

## 已知邊界

服務重新啟動後會失去 mock 資料。嘉恩端目前採本機 `localStorage` 演練 UI，尚未呼叫弘泰 adapter，不能作跨設備同步或正式採購。真實供應商 offer、核准售價、庫存稽核、稅運費、認證 RBAC、資料庫隔離與實際履約仍需建置與驗收。
