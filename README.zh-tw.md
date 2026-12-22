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

- **只展開目前需要的分支。** 支援[預設收合](https://dabeng.github.io/OrgChart/default-collapsed.html)及[展開至指定深度](https://dabeng.github.io/OrgChart/expand-to-given-depth.html)。樹狀圖可帶有轉場效果地展開或收合上級、下級或[單側同層](https://dabeng.github.io/OrgChart/toggle-sibs-resp.html)，支援滑鼠、觸控，也可[用鍵盤操作分支控制項](https://dabeng.github.io/OrgChart/keyboard-navigation.html)。
- **在圖中找到成員，再追蹤相關脈絡。** 用滑鼠或觸控手勢[平移和縮放](https://dabeng.github.io/OrgChart/pan-zoom.html)，或用[縮圖](https://dabeng.github.io/OrgChart/minimap.html)導覽。應用程式可[將選取的卡片置中](https://dabeng.github.io/OrgChart/center-on-selected-node.html)、[篩選記錄](https://dabeng.github.io/OrgChart/filter-node.html)、[醒目標示關聯節點](https://dabeng.github.io/OrgChart/get-related-nodes.html)或[追蹤回報路徑](https://dabeng.github.io/OrgChart/report-path.html)。關係圖也可查詢所有直屬主管，並依類型篩選連線。

### 編輯、自訂與整合

- **直接在樹狀圖上維護結構。** 可[新增上級、後代或同層節點，刪除分支](https://dabeng.github.io/OrgChart/edit-chart.html)，也可[就地更新卡片](https://dabeng.github.io/OrgChart/update-node.html)，不必重新展開已收合的分支。支援[拖曳子樹更換上級](https://dabeng.github.io/OrgChart/drag-drop.html)、[調整同層順序](https://dabeng.github.io/OrgChart/sort-siblings.html)及[在指定卡片前後插入同層節點](https://dabeng.github.io/OrgChart/insert-siblings.html)，也可[限制拖曳目標](https://dabeng.github.io/OrgChart/options-compact-drag.html)。拖曳更換上級與同層排序不適用於多主管關係圖。
- **依業務資料設計卡片。** 可選擇節點識別碼、標題及內容欄位，用[自訂範本](https://dabeng.github.io/OrgChart/custom-template.html)顯示相片、徽章和操作，用[配色區分部門](https://dabeng.github.io/OrgChart/color-coded.html)，並[替換控制項圖示](https://dabeng.github.io/OrgChart/custom-icons.html)。也可透過[卡片建立時的回呼](https://dabeng.github.io/OrgChart/option-createNode.html)加入自己的互動。
- **把圖嵌入自己的應用程式。** 使用瀏覽器原生繪製，不依賴 jQuery；支援 npm 安裝或直接載入獨立建置產物，內含 TypeScript 型別。同一頁可掛載多張圖，按需更新資料和選項、移除實例；透過初始化、展開收合、更新及拖放事件接入流程，例如[選取地點時連動地圖](https://dabeng.github.io/OrgChart/integrate-map.html)。
- **建立與配置 SVG 組織圖。** 在[空白畫布](./demo/build-svg-chart.html)上新增卡片、連接上下級並整理版面。在已選取的節點或文字方塊上按右鍵，可剪下、複製或刪除整組。在未選取的項目上按右鍵會改為只選取該項，按住 Ctrl/⌘ 再按右鍵則加入選取範圍。在空白處按右鍵會清除選取範圍並停用剪下、複製和刪除。只有圖表剪貼簿內容有效時，空白處選單才顯示貼上。整組從按右鍵的位置貼上，超出畫布時只做必要的平移，以整張畫布為界。選單會避開可視區域邊界；捲動、平移、縮放、調整視窗大小或切換圖表時，選單自動關閉，保留按右鍵後的選取範圍。啟用 `graphClipboard: true` 後，按住 Ctrl/⌘ 點選即可同時選取節點與文字方塊。啟用 `graphDraggable: true` 後，拖曳任一已選取的節點或文字方塊即可整組移動，間距保持不變。用 Ctrl/⌘ + C、X、V 複製、剪下和貼上整組，保留相對位置。只有兩端都選取的連線才會隨整組貼上，並保留線型和標註。在連線上按右鍵可選取起點或終點節點，也可刪除連線及其所有標註。在未選取的連線上按右鍵只會選取該線。按住 Ctrl/⌘ 多選連線後，在其中任一條上按右鍵即可批次刪除。連線選單停用剪下和複製，不顯示貼上。框選不包含連線。[即時布線範例](https://dabeng.github.io/OrgChart/live-svg-routing.html)使用尚未發布的 `graphDraggable: true` 選項，拖曳卡片時連線會自動調整，匯報關係保持不變。
- **編輯匯報關係線。** 在實驗性的[關係編輯與布線實驗台](https://dabeng.github.io/OrgChart/review/relationship-editor.html)中，可新增連線註記、批次設定樣式、比較版面和復原變更。應用程式也可[自訂連線選單](https://dabeng.github.io/OrgChart/docs/#custom-line-menu)。

### 分析與審查

- **沿路徑回答業務問題。** [物料清單範例](https://dabeng.github.io/OrgChart/bicycle-parts.html)沿組裝階層彙總相同零件的用量；[持股範例](https://dabeng.github.io/OrgChart/joint-ventures.html)沿多條投資路徑計算間接權益。OrgChart 提供關係結構，計算規則由應用程式定義。
- **區分結構調整與職責交接。** v9.0.0 之後尚未發布的[快照比對 API](https://dabeng.github.io/OrgChart/review/compare-api.html)可找出節點新增、移除、更名，關係新增、結束，以及關係保留但職責改變的情況。[本機快照審查範例](https://dabeng.github.io/OrgChart/review/snapshots.html#sample)可比較單一團隊或整個組織的兩個時間點，不上傳輸入檔案。

### 分享、儲存與列印

- **分享目前檢視畫面。** 將組織圖匯出為[包含卡片相片的 PNG](https://dabeng.github.io/OrgChart/export-chart-with-pictures.html) 或 [PDF](https://dabeng.github.io/OrgChart/export-chart-pdf.html)。匯出前，請展開想要顯示的分支。
- **儲存完整結構。** 取得[巢狀階層](https://dabeng.github.io/OrgChart/get-hierarchy.html)、[扁平記錄](https://dabeng.github.io/OrgChart/get-flat-datasource.html)，或透過 `getGraph()` 取得多主管關係圖。資料包含已收合的分支，應用程式可據此儲存並重新載入整個組織結構。
- **列印 A4 審查資料。** 若要查看全貌，可在 [SVG 編輯器](https://dabeng.github.io/OrgChart/review/relationship-editor.html)中預覽單頁 A4 向量圖。若要跨頁核對每條關係，可使用尚未發布的 [A4 關係手冊範例](https://dabeng.github.io/OrgChart/review/relationship-booklet.html)。手冊列印的是附跨頁索引的關係表，不會將組織圖切成多頁。
