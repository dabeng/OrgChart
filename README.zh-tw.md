# OrgChart

## [Docs](https://dabeng.github.io/OrgChart/docs/zh-tw/)

## [Demos](https://dabeng.github.io/OrgChart/)

## 能做什麼

OrgChart 是用來建立、瀏覽和維護組織架構、家譜與其他階層關係的瀏覽器元件。它涵蓋從載入記錄、編輯樹狀圖、追蹤關係到分享成果的完整流程。

### 表達結構

- **繪製經典階層樹。** 用[巢狀樹狀資料](https://dabeng.github.io/OrgChart/local-datasource.html)、[帶有上級 ID 的扁平記錄](https://dabeng.github.io/OrgChart/flat-datasource.html)或[既有 HTML 清單](https://dabeng.github.io/OrgChart/ul-datasource.html)，呈現部門、職位與其他父子階層。
- **繪製多代家譜。** [讓配偶並列成組](https://dabeng.github.io/OrgChart/family-tree.html)，把後代分支連接到家庭群組下。範例展示如何[把扁平家族記錄組成家譜](https://dabeng.github.io/OrgChart/family-tree-with-flat-datasource.html)，以及如何[自訂親屬稱謂、收養和前配偶標記](https://dabeng.github.io/OrgChart/familytree-custom-properties.html)。
- **繪製矩陣式回報圖，不必複製人員。** v9.0.0 新增的分層關係圖可呈現[不同層級的多位主管](https://dabeng.github.io/OrgChart/layered-layout.html)以及[區域與職能雙線回報](https://dabeng.github.io/OrgChart/global-reporting.html)。用實線、虛線及圖例區分[服務主責與備援](https://dabeng.github.io/OrgChart/service-coverage.html)等職責。共用部屬只要仍可透過另一條已展開的路徑到達，就會留在圖上。支援多個根節點，不支援循環回報。

### 接上資料與安排版面

- **接上本機或遠端資料。** 用既有記錄建圖，或[從伺服器載入 JSON](https://dabeng.github.io/OrgChart/ajax-datasource.html)。應用程式可[重新載入資料和版面選項](https://dabeng.github.io/OrgChart/reload-data.html)，也可[按需載入並接上分支](https://dabeng.github.io/OrgChart/ondemand-loading-data.html)，不必一次取回整份目錄。
- **控制方向、密度與對齊。** 樹狀圖支援四向配置，可[從指定層級起改用直排](https://dabeng.github.io/OrgChart/vertical-level.html)、[在同一張圖混用橫排與直排分支](https://dabeng.github.io/OrgChart/data-prop-hybrid.html)，也支援[緊湊分組](https://dabeng.github.io/OrgChart/data-prop-compact.html)、[層級偏移](https://dabeng.github.io/OrgChart/level-offset.html)和[寬度不同的卡片](https://dabeng.github.io/OrgChart/nodes-of-different-widths.html)。多主管關係圖採由上而下的配置。
- **配合容器空間與結構規模。** 可在[狹窄容器範例](https://dabeng.github.io/OrgChart/responsive-design.html)預覽嵌入效果；大型階層圖可用緊湊配置、限制初始展開深度或按需載入分支。[一萬節點範例](https://dabeng.github.io/OrgChart/10000-nodes.html)用於實測裝置的初始化時間，不是效能保證。

### 瀏覽與追蹤關係

- **依需要展開分支。** [設定初始展開深度](https://dabeng.github.io/OrgChart/expand-to-given-depth.html)，再用滑鼠、觸控或[鍵盤](https://dabeng.github.io/OrgChart/keyboard-navigation.html)顯示或隱藏上級、下級和同層節點。
- **追蹤匯報關係。** [篩選記錄](https://dabeng.github.io/OrgChart/filter-node.html)、[醒目標示關聯節點](https://dabeng.github.io/OrgChart/get-related-nodes.html)，或[沿匯報路徑追溯至根節點](https://dabeng.github.io/OrgChart/report-path.html)。
- **瀏覽大型圖表。** [平移和縮放](https://dabeng.github.io/OrgChart/pan-zoom.html)、用[縮圖](https://dabeng.github.io/OrgChart/minimap.html)導覽，或[切換 DOM 和 Canvas 繪製模式](https://dabeng.github.io/OrgChart/renderer-switch.html)。試試在[百萬節點 Canvas 範例](https://dabeng.github.io/OrgChart/1000000-nodes-canvas.html)中依 ID 尋找節點。

### 編輯、自訂與整合

- **編輯樹狀結構。** [新增或刪除節點](https://dabeng.github.io/OrgChart/edit-chart.html)、[拖曳分支更換上級](https://dabeng.github.io/OrgChart/drag-drop.html)，或[調整同層節點順序](https://dabeng.github.io/OrgChart/sort-siblings.html)。
- **自訂卡片。** 用[自訂範本](https://dabeng.github.io/OrgChart/custom-template.html)加入相片、徽章和操作按鈕，或用[不同顏色區分部門](https://dabeng.github.io/OrgChart/color-coded.html)。
- **整合至應用程式。** 透過圖表事件更新其他檢視畫面，例如[在地圖上顯示選取的地點](https://dabeng.github.io/OrgChart/integrate-map.html)。
- **建立 SVG 組織圖。** 在空白畫布上[排列卡片並連接上下級](https://dabeng.github.io/OrgChart/build-svg-chart.html)。用實驗性的[關係編輯器](https://dabeng.github.io/OrgChart/review/relationship-editor.html)標註連線、比較版面和復原變更。

### 分析與審查

- **沿路徑回答業務問題。** [物料清單範例](https://dabeng.github.io/OrgChart/bicycle-parts.html)沿組裝階層彙總相同零件的用量；[持股範例](https://dabeng.github.io/OrgChart/joint-ventures.html)沿多條投資路徑計算間接權益。OrgChart 提供關係結構，計算規則由應用程式定義。
- **區分結構調整與職責交接。** v9.0.0 之後尚未發布的[快照比對 API](https://dabeng.github.io/OrgChart/review/compare-api.html)可找出節點新增、移除、更名，關係新增、結束，以及關係保留但職責改變的情況。[本機快照審查範例](https://dabeng.github.io/OrgChart/review/snapshots.html#sample)可比較單一團隊或整個組織的兩個時間點，不上傳輸入檔案。

### 分享、儲存與列印

- **分享目前檢視畫面。** 將組織圖匯出為[包含卡片相片的 PNG](https://dabeng.github.io/OrgChart/export-chart-with-pictures.html) 或 [PDF](https://dabeng.github.io/OrgChart/export-chart-pdf.html)。匯出前，請展開想要顯示的分支。
- **儲存完整結構。** 取得[巢狀階層](https://dabeng.github.io/OrgChart/get-hierarchy.html)、[扁平記錄](https://dabeng.github.io/OrgChart/get-flat-datasource.html)，或透過 `getGraph()` 取得多主管關係圖。資料包含已收合的分支，應用程式可據此儲存並重新載入整個組織結構。
- **列印 A4 審查資料。** 若要查看全貌，可在 [SVG 編輯器](https://dabeng.github.io/OrgChart/review/relationship-editor.html)中預覽單頁 A4 向量圖。若要跨頁核對每條關係，可使用尚未發布的 [A4 關係手冊範例](https://dabeng.github.io/OrgChart/review/relationship-booklet.html)。手冊列印的是附跨頁索引的關係表，不會將組織圖切成多頁。
