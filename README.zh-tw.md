# OrgChart

## 能做什麼

- **用現有資料建立圖表。** 支援巢狀 JSON、帶 `parent_id` 的平面記錄、HTML 清單和家譜分組資料。可使用本機 JSON 或從遠端 URL 載入 JSON，也可由應用程式按需載入更多分支。
- **呈現多條匯報線。** 自 9.0.0 起，支援使用 `{ nodes, edges }` 在由上而下的圖中呈現矩陣匯報與跨層級匯報，每人只顯示一張卡片。
- **配置與瀏覽大型圖表。** 樹狀圖可選擇四種配置方向，並可用垂直、緊湊或混合配置節省空間。支援以滑鼠、觸控或鍵盤展開與收合分支，也可平移和縮放以查看局部。
- **直接編輯樹狀圖。** 可新增或移除節點、更新卡片內容，並透過拖曳更換父節點或調整同層節點的順序。多父節點圖不支援拖曳編輯。
- **自訂卡片並整合到應用程式。** 可用 `nodeTemplate` 或 `createNode` 加入照片、徽章等內容。OrgChart 不依賴 jQuery，套件內含 TypeScript 型別宣告。
- **儲存資料或分享快照。** 可將樹狀圖匯出為階層結構或平面記錄，或用 `getGraph()` 儲存完整的圖資料，包含已收合的匯報關係。使用 `html2canvas` 將目前可見的圖表匯出為 PNG 或 PDF（PDF 另需 `jsPDF`）。

## [Docs](https://dabeng.github.io/OrgChart/docs/zh-tw/)

## [Demos](https://dabeng.github.io/OrgChart/)
