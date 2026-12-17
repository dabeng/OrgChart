# OrgChart

## 能做什麼

OrgChart 是用來建立、瀏覽和維護組織架構、家譜與其他階層關係的瀏覽器元件。它涵蓋從載入記錄、編輯樹狀圖、追蹤關係到分享成果的完整流程。

### 表達結構

- **繪製經典階層樹。** 用[巢狀樹狀資料](./demo/local-datasource.html)、[帶有上級 ID 的扁平記錄](./demo/flat-datasource.html)或[既有 HTML 清單](./demo/ul-datasource.html)，呈現部門、職位與其他父子階層。
- **繪製多代家譜。** [讓配偶並列成組](./demo/family-tree.html)，把後代分支連接到家庭群組下。範例展示如何[把扁平家族記錄組成家譜](./demo/family-tree-with-flat-datasource.html)，以及如何[自訂親屬稱謂、收養和前配偶標記](./demo/familytree-custom-properties.html)。
- **繪製矩陣式回報圖，不必複製人員。** v9.0.0 新增的分層關係圖可呈現[不同層級的多位主管](./demo/layered-layout.html)以及[區域與職能雙線回報](./demo/global-reporting.html)。用實線、虛線及圖例區分[服務主責與備援](./demo/service-coverage.html)等職責。共用部屬只要仍可透過另一條已展開的路徑到達，就會留在圖上。支援多個根節點，不支援循環回報。

### 接上資料與安排版面

- **接上本機或遠端資料。** 用既有記錄建圖，或[從伺服器載入 JSON](./demo/ajax-datasource.html)。應用程式可[重新載入資料和版面選項](./demo/reload-data.html)，也可[按需載入並接上分支](./demo/ondemand-loading-data.html)，不必一次取回整份目錄。
- **控制方向、密度與對齊。** 樹狀圖支援四向配置，可[從指定層級起改用直排](./demo/vertical-level.html)、[在同一張圖混用橫排與直排分支](./demo/data-prop-hybrid.html)，也支援[緊湊分組](./demo/data-prop-compact.html)、[層級偏移](./demo/level-offset.html)和[寬度不同的卡片](./demo/nodes-of-different-widths.html)。多主管關係圖採由上而下的配置。
- **配合容器空間與結構規模。** 可在[狹窄容器範例](./demo/responsive-design.html)預覽嵌入效果；大型階層圖可用緊湊配置、限制初始展開深度或按需載入分支。[一萬節點範例](./demo/10000-nodes.html)用於實測裝置的初始化時間，不是效能保證。

### 瀏覽與追蹤關係

- **只展開目前需要的分支。** 支援[預設收合](./demo/default-collapsed.html)及[展開至指定深度](./demo/expand-to-given-depth.html)。樹狀圖可帶有轉場效果地展開或收合上級、下級或[單側同層](./demo/toggle-sibs-resp.html)，支援滑鼠、觸控，也可[用鍵盤操作分支控制項](./demo/keyboard-navigation.html)。
- **在圖中找到成員，再追蹤相關脈絡。** 用滑鼠或觸控手勢[平移和縮放](./demo/pan-zoom.html)，或用[縮圖](./demo/minimap.html)導覽。應用程式可[將選取的卡片置中](./demo/center-on-selected-node.html)、[篩選記錄](./demo/filter-node.html)、[醒目標示關聯節點](./demo/get-related-nodes.html)或[追蹤回報路徑](./demo/report-path.html)。關係圖也可查詢所有直屬主管，並依類型篩選連線。

### 編輯、自訂與整合

- **直接在樹狀圖上維護結構。** 可[新增上級、後代或同層節點，刪除分支](./demo/edit-chart.html)，也可[就地更新卡片](./demo/update-node.html)，不必重新展開已收合的分支。支援[拖曳子樹更換上級](./demo/drag-drop.html)、[調整同層順序](./demo/sort-siblings.html)及[在指定卡片前後插入同層節點](./demo/insert-siblings.html)，也可[限制拖曳目標](./demo/options-compact-drag.html)。拖曳更換上級與同層排序不適用於多主管關係圖。
- **依業務資料設計卡片。** 可選擇節點識別碼、標題及內容欄位，用[自訂範本](./demo/custom-template.html)顯示相片、徽章和操作，用[配色區分部門](./demo/color-coded.html)，並[替換控制項圖示](./demo/custom-icons.html)。也可透過[卡片建立時的回呼](./demo/option-createNode.html)加入自己的互動。
- **把圖嵌入自己的應用程式。** 使用瀏覽器原生繪製，不依賴 jQuery；支援 npm 安裝或直接載入獨立建置產物，內含 TypeScript 型別。同一頁可掛載多張圖，按需更新資料和選項、移除實例；透過初始化、展開收合、更新及拖放事件接入流程，例如[選取地點時連動地圖](./demo/integrate-map.html)。

### 分析與審查

- **沿路徑回答業務問題。** [物料清單範例](./demo/bicycle-parts.html)沿組裝階層彙總相同零件的用量；[持股範例](./demo/joint-ventures.html)沿多條投資路徑計算間接權益。OrgChart 提供關係結構，計算規則由應用程式定義。
- **區分結構調整與職責交接。** v9.0.0 之後尚未發布的[快照比對 API](./demo/review/compare-api.html)可找出節點新增、移除、更名，關係新增、結束，以及關係保留但職責改變的情況。[本機快照審查範例](./demo/review/snapshots.html#sample)可比較單一團隊或整個組織的兩個時間點，不上傳輸入檔案。

### 分享、儲存與列印

- **匯出目前顯示的圖面。** 可透過匯出按鈕或應用程式操作下載[包含卡片相片的 PNG](./demo/export-chart-with-pictures.html)或 [PDF](./demo/export-chart-pdf.html)。圖面匯出不會繪出已收合的分支。
- **儲存完整結構，不只儲存圖片。** 可取回[巢狀階層](./demo/get-hierarchy.html)（包括分組家譜）、[扁平記錄](./demo/get-flat-datasource.html)或含關係類型的完整多主管圖資料，供應用程式儲存、重新載入或後續處理。收合不會遺失這些資料。
- **準備紙本關係審查資料。** 尚未發布的 [A4 關係手冊範例](./demo/review/relationship-booklet.html)將關係表分頁，以雙向跨頁索引協助讀者在紙上核對。這是獨立的審查流程，不是任意圖面的自動分頁匯出。

**移動卡片不改變匯報關係（尚未發布）。** SVG 圖模式開啟 `graphDraggable: true` 後，連線在拖曳過程中依正交規則避讓；`pan: true` 單獨控制拖曳空白處平移整張圖。在[即時布線範例](./demo/live-svg-routing.html)中，把 **Park** 拖到虛線圓圈上，先別放開：**A → B** 會繞過卡片，**C → D** 保持原樣。傳統 CSS 連線範例維持原有行為。

**從空白畫布建立 SVG 組織圖。** [建立範例](./demo/build-svg-chart.html)從容器頂部水平置中的 800 × 800 空白格線開始。可以從容器內的浮動工具列拖入部門、團隊和職位卡片，用實線或虛線建立匯報關係，再用 **Tidy layout** 緊湊分層並重新布線，不改變匯報關係。

**SVG 實驗流程：** [關係編輯與布線實驗台](./demo/review/relationship-editor.html)用六節點範例圖串接手動連線、單線樣式和註記、批次編輯、布線比較及 A4 向量圖。在 **Placement** 中選擇 **Drag cards and reroute live**，可拖曳卡片並復原或重做。在連線上按右鍵，或選取後開啟 **Line properties**，即可編輯單線外觀，並分別設定起點和終點符號。

在 **Layered layout（分層配置）** 中，卡片只能在同層橫向移動；在 **Free layout（自由配置）** 中，可以自由擺放卡片而不改變匯報關係。箭頭始終從主管指向下屬，獨立於自訂端點符號，列印圖也遵循同一規則。

開啟 **Connect on chart**，在 **C** 上按住滑鼠左鍵拖向 **Z**，即可跨層連線。經過空白時是虛直線；停在可用目標上時切換為正交虛線。能否連線由匯報關係決定，不取決於目標在畫面上的位置。在目標上放開才建立實線；按 Esc 或在其他位置放開可取消。

要新增註記，在單條線的目標位置按右鍵，填寫 **New annotation at …% along the line**，再按 **Save**；換個位置重複即可新增第二條。儲存 JSON 後可用 **Load JSON** 重新載入；手動配置下用 **Preview A4 map** 檢視單頁 A4 向量圖。互動式連線編輯、註記和自訂選單是實驗台功能，不是每個 SVG 範例的預設互動。

按一下選取一條線，按住 Ctrl 或 ⌘ 點選可複選，所選連線會醒目標示。按 **Delete** 或點選刪除按鈕只刪除選取的線，不刪除節點。在已選取的線上按右鍵可編輯整個選取範圍；在未選取的線上按右鍵則只編輯該線。批次編輯只套用勾選的屬性，保留各線的註記與職責；整批操作可一次復原。

刪除連線時，其註記也會從目前圖表、JSON 匯出和列印預覽中移除。復原時，連線與註記會一起恢復。

在 SVG 實驗台中，先點選一張卡片，再按住 Ctrl 或 ⌘ 點選其他卡片，最後按 **Delete**。只刪除選取的卡片、它們的入線和出線，以及這些線上的註記；可一次復原。卡片和連線分開選取，圖中至少須保留一張卡片。

實驗台提供[右鍵選單容器介面](./docs/README.md#custom-line-menu)，應用程式可以自行呈現內容並綁定互動。
預設彈出視窗中，只有 **Save** 會提交變更；點選 **Cancel**、按 Esc 或點選視窗外都會放棄變更。

## [Docs](https://dabeng.github.io/OrgChart/docs/zh-tw/)

## [Demos](https://dabeng.github.io/OrgChart/)
