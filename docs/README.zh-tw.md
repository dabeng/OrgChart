![OrgChart](../cover.png)

# Read this in other languages: [简体中文](https://github.com/dabeng/OrgChart/blob/master/README.zh-cn.md), [English](https://github.com/dabeng/OrgChart/blob/master/README.md)

[線上文件](https://dabeng.github.io/OrgChart/docs/zh-tw/)

# [ES6版](https://github.com/dabeng/orgchartjs)

開啟 `enhancedInteractions: true` 可使用方向鍵、Home/End、拖曳邊緣平移（需 `pan`）和原生 Canvas 標題層級。一般樹及家族樹可用 Ctrl/⌘ 點選、長按 500 毫秒或 Shift 拖曳框選，亦可呼叫 `selectNodes(ids)`、`getSelectedIds()`，監聽 `multiselectionchange.orgchart` 的 `detail.ids`。`searchNodes(query)` 標示命中，`filterNodes(query)` 保留命中與祖先，均接受文字或快照判斷函式並回傳 ID 陣列。編輯後請重新搜尋；`clearFilter()` 清除結果。`centerNode(id, 250)` 和 `ref.center(250)` 可指定動畫毫秒數，預設立即定位。
# [Web Components版](https://github.com/dabeng/webcomponents-orgchart)
# [Vue.js版](https://github.com/dabeng/vue-orgchart)
# [Angular版 -- 最節省空間的解決方案](https://github.com/dabeng/angular-orgchart)
# [React版](https://github.com/dabeng/react-orgchart)

## 版本里程碑

- 自 5.0 版本起，使用者可以建立家譜樹。
- 自 6.0 版本起，OrgChart 元件已回歸原生實作，不再依賴 jQuery。
- 7.0 移除了 `relationship` 欄位。展開與收合按鈕只反映已載入的節點，何時取得更多資料由應用程式決定。
- 8.0 支援以 `parent_id` 關聯的扁平記錄。編輯樹狀圖後，可用 `getFlatDatasource()` 以相同格式匯出。
- 8.1 改用 TypeScript 實作，npm 套件內含型別宣告。
- 8.2 支援以鍵盤展開與收合分支、就地更新節點內容，以及拖曳調整同層級兄弟節點的順序。
- 9.0.0 支援以 `{ nodes, edges }` 建立多父節點圖。即使一名員工向不同層級的多位主管匯報，圖中也只顯示一張員工卡片。

## 圖表如何繪製

`history: true` 預設保留 30 步，亦可指定正整數。使用 `undo()`、`redo()`、`canUndo()`、`canRedo()`、`clearHistory()`。切換引擎保留資料歷史。結構歷史記錄路徑、移除的分支或圖的節點、邊與位置差異，不儲存整圖快照。刪除大分支仍需保留該分支。

DOM 和 Canvas 共用編輯命令。復原和重做結構變更時會保留圖表根元素和渲染器，不重新初始化圖表。版面仍可能重新計算，節點卡片或圖層可能被替換，請使用 ID 或 NodeRef。

監聽容器上的 `changeset.orgchart`，以 `detail.source` 和 `detail.changes` 取得來源與操作。同步批次在最外層結束時將已完成的編輯合併為一步，先交給渲染器，再通知一次監聽器。回呼拋錯時也會處理已完成的編輯。DOM 編輯保持同步。

`workerLayout: true` 適用於固定尺寸 Canvas 初始化、展開摺疊、篩選及樹形結構編輯。Graph 由 Worker 計算已排序層級的橫座標，連線、碰撞判斷和剪貼簿提交仍在主執行緒。首次初始化請等待 `initCompleted`。後續 `layout.orgchart` 事件的 `detail.reason` 為 `visibility`、`filter` 或 `edit`，`detail.worker` 表示是否採用背景結果。新請求取代舊任務；立即定位或匯出時會同步完成待處理的佈局（`detail.synchronous`）。自動測量、分支隔離、視口遷移和 Worker 不可用時使用主執行緒。

`exportSVG(filename?)` 回傳結構向量圖，不複製 HTML 或圖片。`exportTiles({width, height, onTile})` 逐塊交付畫布，`exportPages({width, height, margin, orientation})` 使用 jsPDF 分頁下載，可能切開節點。兩者支援 `signal` 與 `onProgress(done, total)`。`nodeStyle` 可設定框線、圓角、陰影、字型與互動色彩；`connectorStyle` 設定連線，Canvas 一般樹橫排另支援直線與貝茲曲線。

「使用原生 DOM」不等於「只使用 HTML 和 CSS」：行內 SVG 元素也是瀏覽器 DOM 的一部分。引入多父節點後，改變的是**匯報線的畫法**，不是將員工卡片改畫成 SVG。元件依資料來源選擇繪製方式，不需要開啟 SVG 選項。

| 資料來源 | 卡片和連線的畫法 |
| --- | --- |
| 巢狀樹、帶 `parent_id` 的平面記錄、HTML `<ul>`、家譜分組資料 | 繼續使用既有的 HTML 樹狀結構，透過 CSS 框線和虛擬元素繪製分支，不為匯報線建立 SVG 圖層。 |
| 圖物件 `{ nodes, edges }` | 每位員工只有一張 HTML 卡片。卡片後方另有一層行內 `<svg>`，每條匯報關係對應一個 `<path>`；相鄰層級和跨層關係都由這一層繪製。 |

一個 HTML 元素只能有一個 DOM 父元素。若將共用助理放在兩位主管各自的子層，就得複製卡片；只放在其中一位的子層，巢狀結構本身又無法表達另一條關係。因此，多父圖先將同一張卡片排在所有直屬主管下方，再計算水平與垂直線段及轉折點，交由 SVG 繪製。**卡片的位置與連線的轉折由版面配置決定，SVG 只負責畫線。** 可參照[跨層級多主管匯報（資料：節點與匯報關係；連線：SVG）](../demo/multi-parent.html)。

**對既有專案的影響。** 傳統樹狀圖和家譜不需遷移。在圖模式下，`nodeTemplate`、`createNode` 仍可自訂 HTML 卡片，但針對樹狀連線虛擬元素撰寫的 CSS 不會套用到 SVG 路徑。若要統一連線顏色，可在 `.orgchart` 上設定 `--oc-line-color`。平移和縮放會同時作用於卡片和連線。圖模式目前僅支援由上而下的配置，不支援樹狀模式的拖曳更換主管與同層排序。

**繪製與匯出。** 保留 `{ nodes, edges }` 資料，設定 `renderer: 'canvas'` 即可用 Leafer 繪製卡片和連線，取代 DOM 卡片和 SVG 連線。兩種引擎均可用 `edgeTypes` 設定實線、虛線和圖例文字。未設定的關係類型預設使用實線，以 `kind` 為圖例文字。只要還有一條展開的上層路徑，共用子節點就保持可見。PNG/PDF 匯出可見內容，Canvas 直接繪製，DOM 使用 `html2canvas`，PDF 另需 `jsPDF`。使用 SVG 畫線不等於支援匯出 SVG 檔案。使用 `getGraph()` 可匯出完整節點和邊，包含已收合的關係。

**移動卡片。** 兩種引擎均支援 `graphDraggable: true` 自由拖曳，或設定為 `'horizontal'` 限定同層橫向移動。拖曳時重新佈線，不改變匯報關係，最後一個有效位置儲存至 `graphPosition`。

**圖表剪貼簿。** 啟用 `graphClipboard: true`（`graphDraggable: true` 時預設開啟）後，Ctrl/⌘ 點選可混選卡片和文字方塊，整組拖曳保持間距。Ctrl/⌘ + C/X/V 或 `copySelection()`、`cutSelection()`、`pasteSelection()` 只攜帶選取卡片之間的邊。按 Delete 或呼叫 `deleteSelection()` 只刪除選取項目及其關聯邊，保留未選取的下屬，不覆蓋剪貼簿。切換引擎保留卡片多選和複製內容。Canvas 使用目前的選取範圍，不接受直接傳入的 DOM 元素。

**[雙引擎對照範例](../demo/renderer-switch.html)。** Canvas 原生繪製卡片和連線。以滑鼠右鍵點選連線時，選單回呼收到 `ctx.type === 'edge'` 和關係資料副本 `ctx.edge`。文字方塊使用隨圖平移、縮放的可編輯 HTML 覆蓋層。匯出點陣圖時繪製純文字，不重現任意 HTML 或 CSS。

請透過圖表 API 讀取選取狀態，不要查詢 CSS 類別。圖表統一管理選取，切換渲染器時保留選取。為相容舊版 Graph 框選，DOM 適配器增量接收卡片和文字方塊的 `.selected` 變更，同一輪操作中立即讀取也能生效。Canvas 與 SVG 共用文字和裝飾佈局；結構化 SVG 不包含外部圖片和互動式 HTML 控制項。

**切換引擎。** 只改變 `renderer` 時，保留圖的選取節點、收合狀態和縮放比例，不重複觸發 `selectionchange.orgchart`。選取卡片在容器內的位置保持不變；沒有可見的選取節點時，以第一個根節點定位。因收合而隱藏的節點仍保留選取狀態。

## 能做什麼

OrgChart 是用來建立、瀏覽和維護組織架構、家譜與其他階層關係的瀏覽器元件。它涵蓋從載入記錄、編輯樹狀圖、追蹤關係到分享成果的完整流程。

### 表達結構

- **繪製經典階層樹。** 用[巢狀樹狀資料](../demo/local-datasource.html)、[帶有上級 ID 的扁平記錄](../demo/flat-datasource.html)或[既有 HTML 清單](../demo/ul-datasource.html)，呈現部門、職位與其他父子階層。
- **繪製多代家譜。** [讓配偶並列成組](../demo/family-tree.html)，把後代分支連接到家庭群組下。範例展示如何[把扁平家族記錄組成家譜](../demo/family-tree-with-flat-datasource.html)，以及如何[自訂親屬稱謂、收養和前配偶標記](../demo/familytree-custom-properties.html)。
- **繪製矩陣式回報圖，不必複製人員。** v9.0.0 新增的分層關係圖可呈現[不同層級的多位主管](../demo/layered-layout.html)以及[區域與職能雙線回報](../demo/global-reporting.html)。用實線、虛線及圖例區分[服務主責與備援](../demo/service-coverage.html)等職責。共用部屬只要仍可透過另一條已展開的路徑到達，就會留在圖上。支援多個根節點，不支援循環回報。

### 接上資料與安排版面

- **接上本機或遠端資料。** 用既有記錄建圖，或[從伺服器載入 JSON](../demo/ajax-datasource.html)。應用程式可[重新載入資料和版面選項](../demo/reload-data.html)，也可[按需載入並接上分支](../demo/ondemand-loading-data.html)，不必一次取回整份目錄。
- **控制方向、密度與對齊。** 樹狀圖支援四向配置，可[從指定層級起改用直排](../demo/vertical-level.html)、[在同一張圖混用橫排與直排分支](../demo/data-prop-hybrid.html)，也支援[緊湊分組](../demo/data-prop-compact.html)、[層級偏移](../demo/level-offset.html)和[寬度不同的卡片](../demo/nodes-of-different-widths.html)。多主管關係圖採由上而下的配置。
- **配合容器空間與結構規模。** 可在[狹窄容器範例](../demo/responsive-design.html)預覽嵌入效果；大型階層圖可用緊湊配置、限制初始展開深度或按需載入分支。[一萬節點範例](../demo/10000-nodes.html)用於實測裝置的初始化時間，不是效能保證。

### 瀏覽與追蹤關係

- **只展開目前需要的分支。** 支援[預設收合](../demo/default-collapsed.html)及[展開至指定深度](../demo/expand-to-given-depth.html)。樹狀圖可帶有轉場效果地展開或收合上級、下級或[單側同層](../demo/toggle-sibs-resp.html)，支援滑鼠、觸控，也可[用鍵盤操作分支控制項](../demo/keyboard-navigation.html)。
- **在圖中找到成員，再追蹤相關脈絡。** 用滑鼠或觸控手勢[平移和縮放](../demo/pan-zoom.html)，或用[縮圖](../demo/minimap.html)導覽。應用程式可[將選取的卡片置中](../demo/center-on-selected-node.html)、[篩選記錄](../demo/filter-node.html)、[醒目標示關聯節點](../demo/get-related-nodes.html)或[追蹤回報路徑](../demo/report-path.html)。關係圖也可查詢所有直屬主管，並依類型篩選連線。

### 編輯、自訂與整合

- **直接在樹狀圖上維護結構。** 可[新增上級、後代或同層節點，刪除分支](../demo/edit-chart.html)，也可[就地更新卡片](../demo/update-node.html)，不必重新展開已收合的分支。支援[拖曳子樹更換上級](../demo/drag-drop.html)、[調整同層順序](../demo/sort-siblings.html)及[在指定卡片前後插入同層節點](../demo/insert-siblings.html)，也可[限制拖曳目標](../demo/options-compact-drag.html)。拖曳更換上級與同層排序不適用於多主管關係圖。
- **依業務資料設計卡片。** 可選擇節點識別碼、標題及內容欄位，用[自訂範本](../demo/custom-template.html)顯示相片、徽章和操作，用[配色區分部門](../demo/color-coded.html)，並[替換控制項圖示](../demo/custom-icons.html)。也可透過[卡片建立時的回呼](../demo/option-createNode.html)加入自己的互動。
- **把圖嵌入自己的應用程式。** 使用瀏覽器原生繪製，不依賴 jQuery；支援 npm 安裝或直接載入獨立建置產物，內含 TypeScript 型別。同一頁可掛載多張圖，按需更新資料和選項、移除實例；透過初始化、展開收合、更新及拖放事件接入流程，例如[選取地點時連動地圖](../demo/integrate-map.html)。
- **建立與配置 SVG 組織圖。** 在[空白畫布](../demo/build-svg-chart.html)上新增卡片、連接上下級並整理版面。在已選取的節點或文字方塊上按右鍵，可剪下、複製或刪除整組。在未選取的項目上按右鍵會改為只選取該項，按住 Ctrl/⌘ 再按右鍵則加入選取範圍。在空白處按右鍵會清除選取範圍並停用剪下、複製和刪除。只有圖表剪貼簿內容有效時，空白處選單才顯示貼上。整組從按右鍵的位置貼上，超出畫布時只做必要的平移，以整張畫布為界。選單會避開可視區域邊界；捲動、平移、縮放、調整視窗大小或切換圖表時，選單自動關閉，保留按右鍵後的選取範圍。啟用 `graphClipboard: true` 後，按住 Ctrl/⌘ 點選即可同時選取節點與文字方塊。啟用 `graphDraggable: true` 後，拖曳任一已選取的節點或文字方塊即可整組移動，間距保持不變。用 Ctrl/⌘ + C、X、V 複製、剪下和貼上整組，保留相對位置。只有兩端都選取的連線才會隨整組貼上，並保留線型和標註。在連線上按右鍵可選取起點或終點節點，也可刪除連線及其所有標註。在未選取的連線上按右鍵只會選取該線。按住 Ctrl/⌘ 多選連線後，在其中任一條上按右鍵即可批次刪除。連線選單停用剪下和複製，不顯示貼上。框選不包含連線。[即時布線範例](../demo/live-svg-routing.html)使用尚未發布的 `graphDraggable: true` 選項，拖曳卡片時連線會自動調整，匯報關係保持不變。
- **編輯匯報關係線。** 在實驗性的[關係編輯與布線實驗台](../demo/review/relationship-editor.html)中，可新增連線註記、批次設定樣式、比較版面和復原變更。應用程式也可[自訂連線選單](./README.md#custom-line-menu)。

### 分析與審查

- **沿路徑回答業務問題。** [物料清單範例](../demo/bicycle-parts.html)沿組裝階層彙總相同零件的用量；[持股範例](../demo/joint-ventures.html)沿多條投資路徑計算間接權益。OrgChart 提供關係結構，計算規則由應用程式定義。
- **區分結構調整與職責交接。** v9.0.0 之後尚未發布的[快照比對 API](../demo/review/compare-api.html)可找出節點新增、移除、更名，關係新增、結束，以及關係保留但職責改變的情況。[本機快照審查範例](../demo/review/snapshots.html#sample)可比較單一團隊或整個組織的兩個時間點，不上傳輸入檔案。

### 分享、儲存與列印

- **分享目前檢視畫面。** 將組織圖匯出為[包含卡片相片的 PNG](../demo/export-chart-with-pictures.html) 或 [PDF](../demo/export-chart-pdf.html)。匯出前，請展開想要顯示的分支。
- **儲存完整結構。** 取得[巢狀階層](../demo/get-hierarchy.html)、[扁平記錄](../demo/get-flat-datasource.html)，或透過 `getGraph()` 取得多主管關係圖。資料包含已收合的分支，應用程式可據此儲存並重新載入整個組織結構。
- **列印 A4 審查資料。** 若要查看全貌，可在 [SVG 編輯器](../demo/review/relationship-editor.html)中預覽單頁 A4 向量圖。若要跨頁核對每條關係，可使用尚未發布的 [A4 關係手冊範例](../demo/review/relationship-booklet.html)。手冊列印的是附跨頁索引的關係表，不會將組織圖切成多頁。

## SVG 組織圖建立與編輯指南

**從空白畫布建立。** 在 [SVG 建立範例](../demo/build-svg-chart.html)中，把 **Node** 拖到格線上。拖曳節點本體可移動節點，從主管節點底部的圓點拖到下屬節點即可連線。開始拖曳時按住 Shift 可建立矩陣匯報虛線。點選連線只會選取，連按兩下連線可開啟屬性選單。選取節點或連線後按 **Delete** 即可刪除；刪除節點會移除相連的線，但保留下屬節點。**Tidy layout** 將整張圖依層級排列，在格線中水平置中、靠上對齊，不改變匯報關係。[範例指令碼](../demo/build-svg-chart.js)負責工具列，透過 `getGraph()`、`OrgChart.compareGraphs()` 和 `init({ data })` 讀取、驗證並更新圖資料；元件本身不內建工具列。

在同一條線的不同位置連按兩下可新增多則標註。每則標註的小尾巴都指向它在線上的位置。在標註或尾巴所指的位置連按兩下可編輯原文；清空文字只會刪除該則標註。**Save** 一併儲存線型與標註，**Cancel**、Esc 或點選選單外皆會捨棄本次修改。

空間足夠時，同一主管下方的直屬部屬共用一條橫線。點選通往部屬的支線即可選取該關係；共用主幹和橫線不會選取任何連線。多位主管通往同一部屬的線會分別接入。手動擺放會保留節點位置；**Tidy layout** 會讓主管在部屬上方置中，並將共同部屬和其主管排列在一起。

從格線空白處拖曳滑鼠可以框選節點。**Greedy（貪婪，預設）** 會選取與矩形相交的節點；**Non-greedy（非貪婪）** 只選取完整落在框內的節點。選取框使用目前的佈景主題色，不會選取連線。點選空白處可取消選取；按 **Delete** 可刪除選取的節點及其相連的線。

**SVG 實驗流程：** [關係編輯與布線實驗台](../demo/review/relationship-editor.html)用六節點範例圖串接手動連線、單線樣式和註記、批次編輯、布線比較及帶有雙向續接編號的 A4 向量圖。在連線上按右鍵，或選取後開啟 **Line properties**，即可編輯單線外觀，並分別設定起點和終點符號。不改變預設圖表或匯出 API。

在[即時布線範例](../demo/live-svg-routing.html)中，把 **Park** 拖到虛線圓圈上但先別放開：**A → B** 會繞開，**C → D** 不變。節點移動是 SVG 圖模式的選項；互動式連線編輯、註記與自訂選單由實驗台展示。CSS 連線範例維持原有行為。在實驗台，於單條連線的目標位置按右鍵，填寫 **New annotation at …% along the line**，再按 **Save**；換個位置重複即可新增註記。要移動節點，請選擇 **Placement → Drag cards and reroute live** 並關閉 **Connect on chart**。可用 **Load JSON** 重新載入已儲存的配置，或用 **Preview A4 map** 檢視手動配置的單頁 A4 向量圖。

按一下選取一條線，按住 Ctrl 或 ⌘ 點選可複選，所選連線會醒目標示。按 **Delete** 或點選刪除按鈕只刪除選取的線，不刪除節點。在已選取的線上按右鍵可編輯整個選取範圍；在未選取的線上按右鍵則只編輯該線。批次編輯只套用勾選的屬性，保留各線的註記與職責；整批操作可一次復原。

實驗台的 **Layered layout（分層配置）** 保持主管在下屬上方，只允許同層橫向拖曳（`graphDraggable: 'horizontal'`）；**Free layout（自由配置）** 使用 `graphDraggable: true`，不以卡片位置表達層級。兩種檢視和列印圖的箭頭都從主管指向下屬，不受自訂端點符號影響。

要跨層連線，開啟 **Connect on chart**，從 **C** 拖向 **Z**。經過空白時顯示虛直線，停在可用目標上時切換為正交虛線；在目標上放開才建立實線，按 Esc 可取消。不允許重複或形成迴圈，但不限制目標在畫面上的位置。若目前配置無法清楚布線，編輯器會提示先騰出空間。

刪除連線時，其註記也會從目前圖表、JSON 匯出和列印預覽中移除。復原時，連線與註記會一起恢復。

在 SVG 實驗台中，先點選一張卡片，再按住 Ctrl 或 ⌘ 點選其他卡片，最後按 **Delete**。只刪除選取的卡片、它們的入線和出線，以及這些線上的註記；可一次復原。卡片和連線分開選取，圖中至少須保留一張卡片。

實驗台的 `window.relationshipEditor.setLineMenu(render)` 將選單 `div`、連線資訊以及關閉／開啟預設屬性面板的函式交給應用程式。應用程式可以加入任意 DOM 並綁定自己的事件，不受選單項目結構限制。留空不彈出，傳入 `null` 可恢復預設。參見[介面與範例](./README.md#custom-line-menu)。
預設彈出視窗中，只有 **Save** 會提交變更；點選 **Cancel**、按 Esc 或點選視窗外都會放棄變更。

## 安裝
圖表渲染、編輯和節點拖曳均為內建功能，無需額外的樹處理函式庫。只有匯出圖片或 PDF 時才需要載入 `html2canvas`，匯出 PDF 還需載入 `jsPDF`。

### Bower
```
# From version 1.0.2 on, users can install orgchart and add it to bower.json dependencies
$ bower install orgchart
```

### npm
```
# From version 1.0.4 on, users can install orgchart with npm
$ npm install orgchart
```
在 CommonJS 環境中，`require('orgchart')`會直接導出 `OrgChart` 構造函數。

瀏覽器打包專案可使用 `import OrgChart from 'orgchart'` 和 `import 'orgchart/style.css'`。瀏覽器 ESM 入口靜態引入 Leafer 和視口外掛以同步初始化 Canvas。Node ESM 沿用 CommonJS，匯入時不載入瀏覽器引擎。傳統腳本仍使用 `window.OrgChart`。

輕量入口使用 `import OrgChart, { loadCanvas } from 'orgchart/light'`，首次建立或切換到 Canvas 前請 `await loadCanvas()`。兩個瀏覽器 ESM 入口依匯出需求動態載入 html2canvas 和 jsPDF，優先使用既有全域依賴。打包器需啟用程式碼分割才能分包下載。

從 8.1.0 開始，npm 套件內含 TypeScript 型別宣告，不需安裝 `@types`。啟用 ES 模組互通時可使用 `import OrgChart from 'orgchart'`，CommonJS 可使用 `import OrgChart = require('orgchart')`。透過 `new OrgChart<Employee>(...)` 可指定節點的自訂欄位。一般瀏覽器腳本仍使用 `window.OrgChart`。

可參考這個例子, [在React中使用jQuery Orchart](https://stackblitz.com/edit/vitejs-vite-hqv4nbdt)

## [gihtub pages實例集合](https://dabeng.github.io/OrgChart/)

支援切換的範例預設使用 **DOM**。透過 **Theme** 下方的選項按鈕可切換至 **Canvas**，首次切換時才載入相關套件。SVG 和 Canvas 專用範例維持原有引擎。可透過預覽下方的 **Example files** 查看 HTML 和引用的本機原始碼，切換檔案不會重設圖表。元件建置產物、共用佈景主題切換指令碼和 BrowserSync 開發用戶端不會單獨顯示為原始碼分頁。
## [基于嵌套ul的實例集合](https://codepen.io/collection/nWqvzY)
## [基于嵌套table的實例集合](https://codepen.io/collection/AWxGVb/) (過時)

### 天馬行空的需求
- [我想在500毫秒內渲染10,000個節點](https://dabeng.github.io/OrgChart/10000-nodes.html)

- [ul數據源 (巢狀 UL)](https://dabeng.github.io/OrgChart/ul-datasource.html)(感謝 [Tobyee的好點子:blush:](https://github.com/dabeng/OrgChart/issues/1))

- [本地數據源](https://dabeng.github.io/OrgChart/local-datasource.html)
- [用方向鍵在卡片間移動，並用鍵盤展開與收合分支](https://dabeng.github.io/OrgChart/keyboard-navigation.html)

- [帶 parent_id 的平面陣列資料來源 (parent_id 平面記錄)](https://dabeng.github.io/OrgChart/flat-datasource.html)
- [全球組織：區域樹與雙線匯報（資料：平面名冊；雙線檢視連線：SVG）](../demo/global-reporting.html)：從同一份名冊切換檢視，查看上海與柏林研發團隊的區域與職能主管，不需複製團隊。
- [自行車物料樹 (料號與用量樹)](../demo/bicycle-parts.html)：沿組裝層級連乘數量，再依料號合併不同分支的零件，產生領料清單。修改訂單數量不會展開已收合的分支。

- [跨層級多主管匯報（資料：節點與匯報關係；連線：SVG）](../demo/multi-parent.html)
- [矩陣匯報：每位主管負責什麼（資料：職能與專案匯報關係；連線：SVG）](../demo/matrix-reporting.html)
- [全圖分層配置：沿線閱讀、平移與縮放（資料：節點與匯報關係；連線：SVG）](../demo/layered-layout.html)
- [關係編輯與布線實驗台](../demo/review/relationship-editor.html)（尚未發布的範例）：選擇 **Keep sample layout when possible** 後連接 **A → Y**，再與 **Recalculate layout** 比較。可拖曳或依序選取兩張卡片建立連線，再選線編輯；也能預覽批次修改職責、刪除節點的影響，並一次復原整批操作。範例為新線預留等間距通道，無法維持原版面時會明確提示並重新配置。畫面支援直角正交、圓角正交及 Bézier 彎線；A4 向量圖以正交幾何分頁，使用雙向續接編號追蹤跨頁路徑。實驗台僅支援範例節點 ID，不新增核心編輯或列印 API。

**從業務資料到關係圖。** 以下範例各自將原始資料轉為 `{ nodes, edges }`，並非新增三種內建輸入格式。每次繪製的關係圖仍不得有循環。

| 範例 | 可以探索的問題 |
| --- | --- |
| [追蹤直接與間接持股（資料：持股明細表；連線：SVG）](../demo/joint-ventures.html) | 投資方透過幾條路徑持有同一家合資公司？沿每條路徑連乘持股比例，再加總為經濟權益。 |
| [主管交接評審](../demo/reorg-timeline.html) | 選擇兩個日期，在位置不變的圖上查看誰接任直屬主管、誰仍負責專案交付；可將此範例的完整關係清單與圖列印為 A4，不受瀏覽時收合分支的影響。 |
| [使用自己的快照進行本機評審](../demo/review/snapshots.html) | 在瀏覽器開啟兩份去識別化的 `{ nodes, edges }` 檔，不會上傳。選擇 **Entire organization** 列印完整名冊與關係表，或選擇一個團隊，只列印其直屬主管關係圖與兩期職責對照表。以穩定 ID 識別改名，僅出現在一期的團隊也可選取。附範例檔案。 |
| [結構化快照比較 API 演練](../demo/review/compare-api.html) | 編輯兩份 JSON，對照前後組織圖與 API 回傳結果，區分主管更替與同一主管的職責變化。API 本身不依賴圖表渲染。 |
| [可跨頁追溯的 A4 關係手冊](../demo/review/relationship-booklet.html) | 點選組織圖中的服務直達對應頁，沿頁碼與同一 R 編號在兩個端點間往返，確認後再列印關係索引。 |
| [查找服務的主責與備援團隊（資料：服務 × 團隊矩陣；連線：SVG）](../demo/service-coverage.html) | 將非空儲存格轉為主責或備援關係，不必修改原表即可切換「找團隊／找服務」，或隱藏備援關係。 |

- [我想平移/縮放組織結構圖，像在地圖應用上那樣](https://dabeng.github.io/OrgChart/pan-zoom.html)

- 我想以不同的方向布局組織結構圖(感謝 [fvlima 和 badulesia 的好點子 :blush:](https://github.com/dabeng/OrgChart/issues/5))

  從上到下 -- 默認的布局方向

  [從下到上](https://dabeng.github.io/OrgChart/bottom2top.html)

  [從左到右](https://dabeng.github.io/OrgChart/left2right.html)

  [從右到左](https://dabeng.github.io/OrgChart/right2left.html)

- [我想通過點擊左右兩邊的箭頭來展開/折疊當前節點的左右兩邊單側的兄弟節點](https://dabeng.github.io/OrgChart/toggle-sibs-resp.html)

- [我想通過ajax請求獲得遠程數據源，然後構造組織結構圖](https://dabeng.github.io/OrgChart/ajax-datasource.html)

- [我想按需載入數據源，進而渲染不同的組織結構圖](https://dabeng.github.io/OrgChart/ondemand-loading-data.html)

- [我想定制組織結構圖中節點內的結構](https://dabeng.github.io/OrgChart/option-createNode.html)

- [我想把組織結構圖導出成一個圖片](https://dabeng.github.io/OrgChart/export-chart.html)

這裏使用了第三方的工具[html2canvas](https://github.com/niklasvh/html2canvas).

**注意:**

(1) 如果你想在IE或Edge導出，請先引入[es6-promise.auto.js](https://github.com/stefanpenner/es6-promise)到項目中.

(2) 如果你的操作系統是Windows，請先檢查“縮放設置”，需調整"Change the size of text, apps, and other items" to 100%.(感謝[sayamkrai](https://github.com/sayamkrai)的[研究](https://github.com/dabeng/OrgChart/issues/152))

(3) 此外，如果你想導出成pdf文件, 請先引入[jspdf](https://github.com/MrRio/jsPDF)到項目中，然後設置"exportFileextension"選項爲"pdf"。

- [我想把地理信息集成到組織結構圖裏](https://dabeng.github.io/OrgChart/integrate-map.html)

[地圖範例](../demo/integrate-map.html)使用 OpenLayers 繪製隨範例提供的美國州界資料（來自 [us-atlas](https://github.com/topojson/us-atlas)）。點選節點即可定位到對應的辦公城市，不需要線上圖磚服務或地圖 API 金鑰。

- [我想編輯組織結構圖的節點或者某個分支](https://dabeng.github.io/OrgChart/edit-chart.html)

本插件中暴露來若幹方法--addParent(), addSiblings(), addChildren(), removeNodes()，可以幫助開發者很方便的實現上述需求。

- [就地修改姓名和職稱，下載更新後的 JSON](https://dabeng.github.io/OrgChart/update-node.html)

- [我想通過拖放的方式來改變組織結構圖的結構](https://dabeng.github.io/OrgChart/drag-drop.html)

一旦啓用了"draggable"選項，我們就可以通過拖放來改變組織結構圖的層次結構了。但是注意，這個特性在IE浏覽器上不工作。後續地，我們還可以利用dropCriteria選項，來定制更細致的拖放限制准則。默認情況下，插件只提供了一條限制准則--不能直接把父節點放到它的子節點裏。

- [我希望這個插件能提供給一個方法，調用它返回給我一個結果，該結果能描述出當前組織結構圖的層次結構 (巢狀 UL)](https://dabeng.github.io/OrgChart/get-hierarchy.html)

我們有個getHierarchy()方法，專門幹這事。

- [我想渲染一個顔色編碼的組織結構圖](https://dabeng.github.io/OrgChart/color-coded.html)

我們只需要把css的樣式與數據源中的id字段或css類字段關聯起來就好。

- [我想構造一個混合布局的（水平方向 + 垂直方向）組織結構圖](https://dabeng.github.io/OrgChart/vertical-level.html)

這個特性的靈感來源于這兩個話題的討論--[Aligning Children Vertical](https://github.com/dabeng/OrgChart/issues/46), [Hybrid(horizontal + vertical) OrgChart](https://github.com/dabeng/OrgChart/issues/61)。感謝[mfahadi](https://github.com/mfahadi)和[Destructrix](https://github.com/Destructrix)建設性的討論:blush:尤其感謝[tedliang](https://github.com/tedliang)提供了非常棒的混合布局的解決方案。

與 `compact` 同時設定時，`verticalLevel` 從指定層級開始決定版面配置。方向、層級限制和拖放仍按照實際的父子關係處理。

- [我想在組織結構圖初始化時，就默認折疊掉若幹節點（不限時這些節點的子節點）](https://dabeng.github.io/OrgChart/default-collapsed.html)

這個好辦。在數據源中，給父節點追加`'collapsed': true`，給子節點追加`'className': 'slide-up'`。

- [基于初始的數據源和options實例化組織結構圖之後，如果我還想變更某些option或者改動原始的數據源，然後讓組織結構圖基于這些變更刷新](https://dabeng.github.io/OrgChart/reload-data.html)

我們暴露了init()方法幫你完成上述任務，把新的option傳到init()方法裏就好了。

- [我想自己定制節點的內部結構，而非只是”名字和職位“的簡單構成](https://dabeng.github.io/OrgChart/custom-template.html)

沒問題，我們推薦使用ES6的模版字符串。

- [我想將節點安置在特定的層級。 咋做 ?](https://dabeng.github.io/OrgChart/level-offset.html)

你需要的是一個復合的解決方案： **levelOffset data prop** + callback createNode() + CSS custom properties(variables)

- [我想構造一個組織結構圖，每個節點寬度都可以不同的](https://dabeng.github.io/OrgChart/nodes-of-different-widths.html)

- [我想在混合布局中實現拖/放功能](https://dabeng.github.io/OrgChart/drag-drop-hybrid-chart.html)

- [我想指定從某一分支開始，其下所有子節點都以垂直樣式顯示](https://dabeng.github.io/OrgChart/data-prop-hybrid.html)

**hybrid data property** 就派上用場了。 在數據源的某個節點中提供"hybrid"屬性，那麽它的所有後代節點都會垂直布局。

- [我想用Font Awesome圖標代替內置的圖標](https://dabeng.github.io/OrgChart/custom-icons.html)

- [子節點眾多的時候，我想以一種壓縮起來的展示方式盡可能節省空間](https://dabeng.github.io/OrgChart/data-prop-compact.html)

**compact data property** 就派上用場了。在數據源的某個節點裏提供了"compact"屬性，並賦為真值，那麽它和它的子節點就會展示為壓縮模式。

緊湊版面配置可以與 `draggable`、`visibleLevel`、方向、平移、縮放和小地圖同時使用。`compact: true` 會將所有分支設為緊湊版面配置，也可以透過回呼選擇子節點較多的分支。`drag` 是 `draggable` 的別名，同時提供兩者時以 `draggable` 為準。緊湊版面配置中的拖放和節點編輯可能重建圖表，操作後應重新取得已渲染的節點元素。

家譜分組資料中的每個成員都使用設定的 `nodeId`，層級與 JSON、UL 資料一樣從第 1 層起算。緊湊家譜的子節點按家庭分組排列成網格。兩種渲染器都以家庭為單位整組拖放，保留各成員的後代，組內每位成員都必須通過設定的拖放權限檢查。編輯或刪除單一成員不會刪除配偶。家譜修改可能重建節點元素。`getHierarchy()` 會保留家譜分組陣列，關聯節點查詢包含同一圖表父級下的全部成員。

- [我想構造族譜，家譜，宗譜的關系圖 (家譜分組陣列)](https://dabeng.github.io/OrgChart/family-tree.html)

我們使用如下的二維數組數據源來構建家譜。“outsider”代表外姓人。

```
var datascource = [
  [
    { 'id': '8', 'name': 'Lao Ye', 'title': 'Grandfather' },
    { 
      'id': '1', 'name': 'Lao Lao', 'title': 'Grandmother', 'outsider': true,
      'children': [
        [
          { 'id': '2', 'name': 'Bo miao', 'title': 'Aunt' }
        ],
        [
          { 'id': '3', 'name': 'Su Miao', 'title': 'Mother',
            'children': [
              [
              
                { 'id': '12', 'name': 'Pang Pang', 'title': 'Wife', 'outsider': true,
                  'children': [
                    [{ 'id': '7', 'name': 'Dan Dan', 'title': 'Daughter' }],
                    [{ 'id': '6', 'name': 'Er Dan', 'title': 'Daughter' }],
                  ]
                },
                { 'id': '5', 'name': 'Hei Hei', 'title': 'Me' },
              ]
            ]
          },
          { 'id': '9', 'name': 'Tie Hua', 'title': 'Father', 'outsider': true }
        ],
        [
          { 'id': '10', 'name': 'Hong miao', 'title': 'Aunt' }
        ]
      ]
    }
  ]
];
```

- [使用平面記錄建立相同的家譜 (parent_id + family_id)](https://dabeng.github.io/OrgChart/family-tree-with-flat-datasource.html)

此範例在每筆平面記錄中增加 `family_id` 來識別配偶組，`parent_id` 指向承接該組的父輩成員記錄。同組成員使用相同的 `parent_id`，根組設為 `null`。頁面在建立 OrgChart 前，將這些記錄轉換為既有的家譜分組資料來源。轉換僅在 demo 中實作：`family_id` 不是元件的內建資料屬性或選項，僅靠 `parent_id` 無法表達配偶關係。

- [我想往族譜裏追加一些自定義的標識 (家譜分組陣列)](https://dabeng.github.io/OrgChart/familytree-custom-properties.html)

![familytree-custom-properties](http://dabeng.github.io/OrgChart/img/familytree-custom-properties.png)

- [我想通過小地圖導航組織結構圖](https://dabeng.github.io/OrgChart/minimap.html)

啓用 `minimap` 選項即可顯示概覽導航器。拖動其中的視口可以移動組織結構圖，在小地圖上滾動鼠標滾輪可以縮放。

### 本地運行orgchart

- 必須安裝node.js v6+，因爲我們的單元測試是基于jsdom v11。
- 必須安裝現代浏覽器（忽略IE浏覽器）。因爲orgchart插件幾乎所有的行爲和特性都是基于HTML5和CSS3環境下開發與測試的。
- 運行命令 `npm install`來安裝必要的依賴。
- 圖表樣式在 `src/scss/orgchart.scss`，示範頁樣式在 `src/scss/style.scss`。執行 `npm run build:css` 即可編譯、檢查並壓縮樣式。使用者仍可直接載入 `dist/css/orgchart.min.css`，無需安裝 Sass。
- 更新[線上示範](https://dabeng.github.io/OrgChart/)時，在開發分支執行 `npm run deploy:demo`。指令會先執行單元與整合測試、建置示範資源，再將 `demo/` 的內容發佈到 `origin/gh-pages` 的根目錄，僅在線上存在的舊頁面會保留。需要對 `origin` 有推送權限，並在 GitHub Pages 中選擇 `gh-pages` 分支的 `/ (root)`。此指令不會發佈 npm 版本。
- 執行 `npm start` 啟動開發預覽，開啟 BrowserSync 顯示的網址（通常為 http://localhost:3000）。修改 TypeScript 或 Sass 只重新編譯對應的示範資源，修改範例則直接重新整理瀏覽器。可透過原始碼對應在 `src/orgchart.ts` 設定中斷點。文件缺少或過期時才重新產生。
- 開發預覽略過型別檢查、測試、程式碼檢查和壓縮。執行 `npm run test:types` 檢查型別，`npm test` 執行測試，`npm run build` 執行包含測試的完整正式版建置。

### 展開摺疊回歸測試

執行 `npm run e2e-tests:collapse`，依序執行單元與整合測試、同步範例資源，再驗證所有組織圖範例在 1200px 和 390px 下的行為。需要安裝 Chrome；可透過 `CYPRESS_BROWSER` 選擇其他已安裝且受 Cypress 支援的瀏覽器。不需要另外啟動伺服器。這些測試也包含在 `npm test` 和 `npm run e2e-tests` 中。瀏覽器啟動失敗或斷言失敗都會使命令失敗。

矩陣從範例目錄自動探索 HTML 頁面，並與首頁連結核對，避免新增範例遺漏測試。按每種版面配置與初始展開狀態選擇實際存在的父、子、左右兄弟、垂直及緊湊版面控制項。兩輪切換涵蓋滑鼠、Enter 與空白鍵操作、快速重複點擊、動畫中移出再移入、最終可見性、後代隱藏、箭頭類別與控制項顯隱。真實 CSS 動畫在 25% 和 75% 處取樣，檢查中間透明度、位移和方向，再完成動畫並檢查清理。既有家譜與深度限制專項測試另行檢查連接線幾何關係與巢狀分支恢復。

外部頭像使用儲存庫圖片，現代測試瀏覽器不載入過時的 Promise 補丁，地圖提供方 API 使用測試替身。OrgChart 繪製與互動邏輯不設替身；這些檢查不驗證第三方地圖圖磚或地圖動畫。失敗截圖儲存在 `test/cypress/screenshots/demo-collapse.cy.js`。

### 家譜回歸測試

執行 `npm run e2e-tests:family-tree`，依序執行單元測試與整合測試、同步範例資源，再執行針對 `demo/family-tree.html` 的獨立 Cypress 測試套件。不需要另外啟動開發伺服器。任何家譜測試失敗時，此命令都會以失敗狀態結束。這套測試也包含在既有的 `npm test` 和 `npm run e2e-tests` 命令中。

70 項端對端測試涵蓋桌面（1200px）與窄螢幕（390px）檢視區：初始成員、頭像與父節點圖示；夫妻任一方的共用子樹控制；左右箭頭；祖先鏈；單配偶狀態下的子節點連線；隱藏兄弟家庭後完整恢復夫妻雙方；巢狀分支恢復；鍵盤與焦點行為；快速點擊與重複操作；以及動畫中間影格的配偶連線透明度與位移同步。頭像請求使用儲存庫中的本機圖片，測試等待實際狀態變化，而不使用固定延遲。螢幕截圖儲存在 `test/cypress/screenshots/family-tree.cy.js` 目錄。

## 使用

### 實例化組織結構圖
```js
var oc = new OrgChart({
  chartContainer: '#chartContainerId',
  data: datasource
});
```

### 數據源示例
```js
{
  'id': 'rootNode', // 可選屬性。將來插件會基于它，創建節點的id，data-parent（當前節點的父節點的id屬性）等特性
  'collapsed': true, // 默認初始化時，當前節點處于折疊狀態，其子節點不顯示
  'className': 'top-level', // 可選屬性。將來組件會把它的值追加到節點的CSS 類中
  'nodeTitle': 'name', // 可選屬性。插件會以該屬性的值爲屬性，
  // 來檢索數據源，然後渲染默認結構樣式的節點的上半部分
  'nodeContent': 'title', // 可選屬性。插件會以該屬性的值爲屬性，
  // 來檢索數據源，然後渲染默認結構樣式的節點的下半部分
  'children': [ // The property stands for nested nodes.
    { 'name': 'Bo Miao', 'title': 'department manager' },
    { 'name': 'Su Miao', 'title': 'department manager',
      'children': [
        { 'name': 'Tie Hua', 'title': 'senior engineer' },
        { 'name': 'Hei Hei', 'title': 'senior engineer' }
      ]
    },
    { 'name': 'Yu Jie', 'title': 'department manager' }
  ],
  'otherPro': anyValue // 數據源中可以追加任意其他字段，只要你覺得
  // 在之後的渲染和操作組織結構圖時派得上用場
};
```

#### 跨層級多主管匯報

員工可以向多位主管匯報時，傳入 `{ nodes, edges }`。每人只列一筆節點記錄，每條 `{ from, to }` 表示**從主管到直屬部屬**的一條匯報線，不分主次。匯報線只用水平和垂直線段，跨層連線也是如此。

```js
const oc = new OrgChart('#chart-container', { data: {
  nodes: [{ id: 'vp', name: '副總' }, { id: 'lead', name: '組長' }, { id: 'analyst', name: '分析師' }],
  edges: [{ from: 'vp', to: 'lead' }, { from: 'vp', to: 'analyst' }, { from: 'lead', to: 'analyst' }]
} });
```

分析師只顯示一次，位於組長下方，同時有一條來自副總的跨層連線。收合組長時，分析師仍透過副總可見。只有從所有根節點出發的展開路徑都收合，該員工才會隱藏。允許多個根節點和沒有匯報關係的員工；拒絕重複 ID、重複連線、找不到端點的連線和循環匯報。ID 欄位由 `nodeId` 指定（預設 `id`）；圖節點不混用 `children` 或 `parent_id`。

多父圖採用由上而下的配置，不支援樹狀模式的緊湊／垂直配置、拖曳更換主管或同層排序。要修改關係，編輯 `oc.getGraph()` 的回傳值，再呼叫 `oc.init({ data: graph })`。PNG/PDF 匯出目前可見的圖，JSON 保留所有節點和關係。[範例：一名助理向三位不同層級的主管匯報，助理的部屬也有兩位主管（資料：節點與匯報關係；連線：SVG）](../demo/multi-parent.html)。

**手動移動節點（`graphDraggable`，預設 `false`）。** 圖模式開啟後可拖曳單張卡片，不會更換主管；`pan: true` 仍單獨控制拖曳空白處平移整張圖。與卡片相連的線，以及被卡片擋住的無關連線，都會在拖曳時重新正交布線。節點會停在最後一個不重疊且可布線的位置。完成拖曳後，節點的 `graphPosition` 儲存圖內像素座標 `{ x, y }`，可透過 `getGraph()` 儲存和重新載入。若配置變更導致已儲存的位置無法套用，則顯示自動配置。可在[分層布線範例](../demo/layered-layout.html)體驗，也可在[關係編輯與布線實驗台](../demo/review/relationship-editor.html)選擇 **Drag cards and reroute live**，使用復原、重做和單頁 A4 向量預覽。

跨層連線從卡片之間預留的空隙穿過；交叉處的斷口表示兩條線不相連。點選卡片或用 Tab 聚焦，可突顯其直屬主管和部屬；按 Esc 恢復全圖。收合分支不會移動其他卡片。

#### 矩陣匯報：為關係標示職責

多父節點是**資料模型**，全圖分層是**配置方式**，矩陣匯報是一種**業務情境**。例如，林工程師的專業發展由工程經理負責，專案交付由專案經理負責。職責屬於兩人之間的關係，而不是員工卡片本身的屬性：

```js
const oc = new OrgChart('#chart', {
  data: { nodes: [{ id: 'eng', name: '工程經理' }, { id: 'pm', name: '專案經理' }, { id: 'lin', name: '林工程師' }],
    edges: [{ from: 'eng', to: 'lin', kind: 'functional' }, { from: 'pm', to: 'lin', kind: 'project' }] },
  edgeTypes: { functional: { label: '專業發展', lineStyle: 'solid' },
    project: { label: '專案交付', lineStyle: 'dashed' } }
});
oc.getEdges({ to: 'lin' }); // 回傳兩位主管的匯報關係及其職責類型，包含已收合的關係。
```

`kind` 可省略，由應用程式自行命名。未設定的類型使用原名與實線；不含 `kind` 的圖維持原貌，不顯示圖例。PNG/PDF 包含圖例與線型，`getGraph()` 保留 `kind`。虛線不代表次要主管，不改變分層或收合。即使職責類型不同，也不能重複傳入同一對 `from`、`to`。

#### 快照評審

`OrgChart.compareGraphs(before, after, { nodeId: 'id', nodeTitle: 'name' })` 是靜態方法，不需要建立元件或使用瀏覽器 DOM。分別驗證兩份 `{ nodes, edges }` 的 ID、端點、重複關係與循環。兩期之間允許關係反向。數字 ID 與相應字串視為同一節點；缺少名稱時使用 ID。其他欄位、順序與畫面座標不參與比較。

`nodes` 回傳 `{ id, before?, after?, status }`，狀態為 `added / removed / renamed / unchanged`。`edges.started / ended / continuing` 是關係記錄；端點相同但 `kind` 改變時，由 `edges.changed` 回傳 `{ before, after }`。

[直接體驗 Studio 團隊評審](../demo/review/snapshots.html#sample)，不需準備檔案；也可在[本機評審頁](../demo/review/snapshots.html)載入自己的快照。可列印單一團隊或完整清單，或選擇 **Preview A4 booklet for all nodes** 產生全節點手冊，長表自動續頁。每條關係兩端標示相同 R 編號與對端所在頁。請以 A4 直向、100% 列印。這是關係索引，而非切割畫布截圖。[服務交接範例](../demo/service-coverage.html)可將選定的主責與備援互換方案直接開啟為手冊；若瀏覽器封鎖新分頁，仍可下載兩份快照。

#### 帶 parent_id 的平面陣列

可以直接傳入資料庫查詢得到的一維記錄陣列，無需額外轉換工具：

```js
const oc = new OrgChart({
  chartContainer: '#chart-container',
  data: [
    { id: 1, name: 'ELECTRONICS', parent_id: null },
    { id: 2, name: 'TELEVISIONS', parent_id: 1 },
    { id: 3, name: 'LCD', parent_id: 2 }
  ]
});
```

非空陣列必須恰好有一個根節點，其 `parent_id` 為 `null` 或省略。ID 欄位由 `nodeId` 選項指定，預設為 `id`；同一 ID 的數字和字串形式可以匹配，數值 `0` 也是有效 ID。父記錄不必排在子記錄前面，同層節點保留輸入順序。重複 ID、缺失父節點、缺失或無效 ID、循環關係會擲出錯誤；空陣列不渲染節點。

元件會複製每筆記錄，根據 `parent_id` 產生 `children`，其他欄位仍可用於 `nodeTitle`、`nodeContent` 和 `createNode`，不會修改原始記錄。內部資料來源會正規化為巢狀樹；節點編輯、選項更新和 `getHierarchy()` 都使用這棵樹，不會同步回寫為平面表格。原有二維家譜陣列保持相容。參見[完整範例 (parent_id 平面記錄)](../demo/flat-datasource.html)。

**預設鍵盤操作：** 按 **Tab** 聚焦節點即可顯示可用的控制項，再按 **Tab** 移到控制項，用 **Enter** 或**空白鍵**展開、收合對應分支。**Shift+Tab** 可反向移動。焦點外框標示目前位置，移開滑鼠不會移除正以鍵盤操作的控制項。原有的滑鼠懸停與觸控選取仍可使用。[鍵盤導覽範例](https://dabeng.github.io/OrgChart/keyboard-navigation.html)額外支援用方向鍵在卡片間移動，在卡片上直接按 **Enter** 或**空白鍵**展開或收合下屬，並讓整張圖只占一個 Tab 停駐點。

`createNode` 回呼執行時沒有預先建立的互動按鈕，請透過 `icons` 自訂圖示，不要查詢初始化時的箭頭元素。按需載入由 demo 或業務層透過 `createNode` 建立獨立請求按鈕，並使用事件委派處理請求；請求按鈕應使用與內建控制項不同的行為選擇器。載入後呼叫 `addAncestors()`、`addChildren()` 或 `addDescendants()` 加入實際節點，不需要關係中繼資料或新的載入回呼選項。`getNodeState()` 只描述已載入的關係，不推斷伺服器尚未載入的資料。舊的關係屬性和關係預處理方法不再支援。

### 資料屬性
<table>
  <thead>
    <tr>
      <th>名稱</th>
      <th>類型</th>
      <th>說明</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>parent_id</td>
      <td>string / number / null</td>
      <td>僅用於平面陣列資料來源，指向父記錄的 ID，ID 欄位由 nodeId 指定，預設為 id。根節點設為 null 或省略此欄位。參見<a href="#帶-parent_id-的平面陣列">帶 parent_id 的平面陣列</a>。</td>
    </tr>
  </tbody>
</table>

### Canvas 相容範圍

**尺寸與生命週期**：在[對照範例](../demo/renderer-switch.html)勾選 **HTML cards**。`canvasAutoSize: true` 透過 `ResizeObserver` 測量已掛載的 HTML 卡片，按已測最大寬高統一預留空間。預設關閉。尺寸只增不減，重建渲染器後重新測量；不會預先測量未進入視窗的範本。依賴 CSS 的簡單範本可設 `canvasTemplateMode: 'html'`。

在容器監聽 `cardmount.orgchart` 與 `cardunmount.orgchart`，分別在插入後及移除前執行。`detail.node` 為實際元素，`detail.data` 為淺層快照。拖放及匯出的暫時卡片不觸發這些事件。固定尺寸和自動測量模式都會將有焦點的編輯器保留到失焦；失焦、更新或切換引擎前仍應儲存草稿。

節點顯隱、Graph 拖動與快顯選單事件也提供 `event.ref`（非節點目標為 `null`）。`nodedrop.orgchart` 的 `ref`、`parentRef`、`targetRef` 分別指向拖動節點、原父節點與放置目標；缺少的參照為 `null`。原有事件詳情與取消規則不變。

兩種引擎都可透過 `nodeStyle(data)` 回傳 `{ backgroundColor, color, contentColor }`，分別設定卡片背景、標題與內文顏色。使用 `#123456` 等顏色值，省略欄位或回傳 `undefined` 恢復主題。懸停與選取背景優先。

標題中的 `img.avatar` 可設定 `avatarSize`（正數，最大為行高）和 `avatarRadius`（非負數，`0` 表示方形），單位均為像素。`textAlign` 設定標題與內文對齊方式（`left`、`center`、`right`）。`statusColor` 加入狀態點；`badge` 以短文字徽章取代 `span.office`，`badgeColor` 和 `badgeTextColor` 分別設定徽章背景與文字顏色。可在[雙引擎範例](../demo/renderer-switch.html)中勾選 **Avatars** 查看。

啟用拖曳或同層排序後，`canDrop({ draggedData, parentData, targetData })` 回傳布林值決定是否允許放下。兩個回呼都接收淺層快照，不依賴元素，可能多次執行。原父節點 `parentData` 可能為 `null`。若另有設定 `dropCriteria`，兩者都必須允許。

`centerNode(id)` 將可見卡片移到視窗中央，不改變縮放或選取狀態。成功回傳 `true`，目標隱藏時回傳 `false`，不會自動展開；找不到 ID 時拋出 `RangeError`。[跳轉到第 100 萬個節點](../demo/1000000-nodes-canvas.html)。

`chart.batch(() => { ... })` 合併同步編輯的 Canvas 佈局及 DOM 圖形更新，支援巢狀呼叫；DOM 修改與事件仍同步，例外不會復原已完成的操作。`await chart.loadChildren(id, (parent, signal) => fetch(url, { signal }).then(r => r.json()))` 追加一般樹或家族樹子節點。載入函式收到節點參照與取消訊號，同 ID 的並行呼叫共用 Promise。`chart.cancelLoad(id)` 回傳是否取消了待處理請求。移除父節點、重建或銷毀圖表也會以 `AbortError` 取消請求。失敗後可重新呼叫。

`const ref = chart.getNodeRef(id)` 依圖表和 ID 即時查找。`ref.data` 回傳新的淺層快照，`ref.element` 回傳目前掛載的卡片或 `null`。支援 `state(relation?)`、`select()`、`center()`、`update(patch)`、`parents()`、`children()`、`siblings()`，關係查詢回傳快照陣列。切換引擎後可沿用參照；找不到 ID 時拋出 `RangeError`，重新插入同 ID 後恢復可用。`selectionchange.orgchart`、`update.orgchart`、`cardmount.orgchart` 和 `cardunmount.orgchart` 提供 `event.ref`，不改變 `event.detail`；取消選取或無有效 ID 時為 `null`。

一般單根樹可用 `selectNode(id)` 依 `nodeId` 選取節點。找不到 ID 時拋出 `RangeError`，原選取不變。`getSelectedNode()` 回傳不含 `children`、`level`、`parentId` 的淺層快照，未選取時回傳 `null`。`clearSelection()` 取消選取。點擊或呼叫這些方法改變選取時，觸發冒泡的 `selectionchange.orgchart`。在容器上監聽即可透過 `event.detail.previous` 和 `event.detail.data` 讀取前後快照或 `null`。切換引擎保留選取，不重複觸發事件。

一般樹的兩種引擎共用編輯模型。`updateNode(id, patch)` 成功套用非空更新時會觸發一次冒泡的 `update.orgchart` 事件。兩種引擎都可透過 `event.detail.data` 讀取更新後的紀錄。`event.detail.node` 在 DOM 模式下是原節點元素，在 Canvas 模式下為 `null`。空更新不觸發事件。

單根樹可透過 ID 共用程式碼。`getParent`、`getParents`、`getChildren`、`getSiblings` 和 `getRelatedNodes` 傳入 ID 時回傳淺複製的節點快照，不含 `children`、`level`、`parentId`。DOM 模式傳元素仍回傳元素。`getNodeState(id, relation)` 判斷邏輯可見性，不要求在視窗內。

`addParent`、`addChildren`、`addSiblings`、`hideParent` / `showParent`、`hideSiblings` / `showSiblings` 也支援 ID，同層顯隱可指定 `'left'` 或 `'right'`。Canvas 會快取最近查詢過的路徑，首次查找可能遍歷整棵樹。

`renderer: 'canvas'` 不會自動切回 DOM。使用 `orgchart.css` 和有明確高度的容器。

- 支援 `t2b` 單根巢狀樹、`parent_id` 扁平樹和 HTML 清單，支援 `nodeId`、`nodeTitle`、`nodeContent`、`visibleLevel`、`verticalLevel`、`collapsed` 和 `hybrid`。`chartClass` 套用於容器，`icons` 用於懸停控制項。
- `getHierarchy()`、`getHierarchy(true)` 和 `getFlatDatasource()` 需要有效 ID，會為所有節點分配記憶體，包含摺疊及畫面外的節點。修改資料後呼叫 `init({ data })`。
- 兩種引擎都支援 `setChartScale()`、`resetView()`（恢復 100%）和 `resetView(true)`（讓目前可見的樹符合容器大小），均受縮放上下限約束。Canvas 保留 `resetCanvasView()`。支援 `initCompleted` 和 `destroy()`。用 `setOptions()` 調整 `pan`、`zoom`、`zoominLimit`、`zoomoutLimit` 不會重建樹；更換資料或配置會重新初始化。
- 單根樹呼叫 `chart.setOptions('renderer', 'canvas')` 或 `chart.setOptions('renderer', 'dom')` 時，會保留編輯結果、子層展開摺疊、隱藏的祖先與兄弟、選取狀態和縮放比例（受新上下限約束）。切換時以可見的選取節點或目前可見的根節點定位。替換資料樹、改變 `nodeId` 或 `visibleLevel` 時會依新設定初始化。
- `showParent(id)` 每次顯示一層父層。`showSiblings(id, 'left')` 或 `showSiblings(id, 'right')` 恢復單側兄弟節點。兩種引擎的箭頭事件（如 `hide-children.orgchart`）都可透過 `event.detail.data` 讀取節點淺層快照。
- `export()` 和匯出按鈕、名稱、檔名、格式及比例選項可匯出目前展開的整棵樹，不含格線和懸停控制項。大圖會限制解析度並簡化細節，PDF 仍需 jsPDF。
- 兩種引擎都支援 `hideChildren(id)`、`showChildren(id)`、`updateNode(id, patch)` 和 `removeNodes(id)`，傳入 `nodeId` 指定的字串或數字。Canvas 在整棵樹中查找，包含隱藏節點，找不到時拋出 `RangeError`。刪除根節點會銷毀圖表。
- `toggleSiblingsResp` 分別控制左右兄弟。`draggable` 允許更換父節點，`sortableSiblings` 允許同層排序。兩者同時啟用時，拖到卡片中間一半區域更換父節點，拖到邊緣排序。Canvas 支援指標拖到卡片上，不支援間隙落點或外部 DOM 拖入。
- 兩種引擎都支援 `direction` 的四個值：`t2b`、`b2t`、`l2r`、`r2l`。Canvas 在畫面和匯出圖片中均保持文字正向。
- **小地圖與快顯選單**：`minimap: true` 支援拖曳視窗框和滾輪縮放，`setOptions('minimap', true)` 不重建樹。`contextMenu` 的節點操作可使用 `ctx.data` 和設定的節點 ID。`ctx.node` 在 DOM 下為 `HTMLElement`，在 Canvas 下為 `null`。
- 可設定 `compact: true`、提供 `compact(data)` 判斷函式，或在分支資料中標記 `compact: true`。緊湊群組預設收合，`showChildren(id)` 展開網格，`hideChildren(id)` 收合並重設巢狀群組。直排配置優先。
- **僅使用可信的 HTML**，插入外部欄位前請跳脫。預設 `canvasTemplateMode: 'auto'` 原生繪製簡單的 `nodeTemplate`：一個 `div.title`、選用的 `div.content` 和 `span.office`，內容為純文字、HTML 實體或下述頭像。其他結構使用真實 HTML。依賴自訂 CSS 時可設為 `'html'` 強制使用 HTML 範本；`'native'` 會拒絕不支援的結構及 `createNode`。範本結果會快取，請使用純函式。
- **頭像**：可在 `div.title` 內放一個 `<img class="avatar" src="photo.jpg" alt="">`。Canvas 按需載入、依網址快取，在標題左側置中裁剪成圓形。跨來源圖片須允許匿名 CORS。匯出比例 ≥ 0.5 時會等待頭像載入；載入失敗或超過 10 秒會觸發 `avatarerror.orgchart`（`event.detail.src` 為圖片網址），使用預設頭像繼續匯出。在[雙引擎範例](../demo/renderer-switch.html)中勾選 **Avatars** 體驗。
- **家族樹**：每代使用二維分組，例如 `[[{id: 'a'}, {id: 'b', children: [[{id: 'c'}]]}]]`。夫妻只有一份子代清單時從中間連線，查詢和匯出仍以持有清單的成員為準。多配偶的子代分別連線。可依 ID 編輯欄位、展開或收合子代。
- **家族樹編輯**：`addChildren(id, rows)` 向指定成員追加子代分組。`addSiblings(id, rows, 'before' | 'after')` 在成員所在整組之前或之後插入，省略位置則追加到同層末尾。一維陣列中每位成員單獨成組。`removeNodes(id)` 刪除成員及其名下的子代，保留配偶。更換父母或重組配偶請用 `init({ data })`。
- **家族樹顯示切換**：依 ID 呼叫 `hideSiblings` / `showSiblings` 只影響其他分組，保留同組配偶。`hideParent` 只保留目前群組及其子代，`showParent` 每次恢復一代。Canvas 箭頭遵循此規則；舊版 DOM 元素的同層箭頭仍可單獨切換配偶。
- **家族樹拖曳**：拖曳任一成員都會移動整組，各自的子代歸屬不變。啟用 `draggable` 後，拖到目標卡片中央可將整組追加到該成員名下；啟用 `sortableSiblings` 後，拖到同層卡片邊緣可調整分組順序。同組成員必須全部通過 `canDrop` 檢查。每次放置只觸發一次 `nodedrop.orgchart`，事件標示實際拖曳的成員，呼叫 `preventDefault()` 可取消整組移動。
- **家族樹左右獨立顯示切換**：設定 `toggleSiblingsResp: true` 後，任一配偶的左右箭頭都以目前家庭為單位，獨立控制兩側的其他家庭。根層分組也支援 `hideSiblings(id, 'left')` 和 `showSiblings(id, 'right')`。
- **家族樹配置**：同組配偶保持並排。`compact: true` 將子代家庭排成網格，預設收合，可對持有子代清單的成員呼叫 `showChildren(id)` 展開。`verticalLevel: 3` 從第三代開始將家庭上下排列，優先於緊湊配置。在[雙引擎範例](../demo/renderer-switch.html)中選擇 **Family → Family layout** 體驗。
- **家族樹切換引擎**：保留兩側顯示狀態、選取成員、縮放比例和子代展開收合狀態。以可見的選取成員定位，否則以目前頂層的可見成員定位。替換資料、改變 `nodeId` 或 `visibleLevel` 會重設狀態。
- 在[對照範例](../demo/renderer-switch.html)勾選 **HTML cards**。`createNode` 使用真實卡片。縮放比例 ≥ 0.5 時，HTML 卡片依視窗範圍掛載到固定尺寸的節點位置，離開視窗即回收。回呼可能再次執行，請將編輯狀態儲存到資料中。樹的 `dropCriteria` 接收真實卡片（必要時暫時建立），但沒有完整 DOM 樹層級。匯出 HTML 卡片須載入 html2canvas，CSS 支援以該程式庫為準。

### 選項
<table>
  <thead>
    <tr>
      <th>名稱</th>
      <th>類型</th>
      <th>必填</th>
      <th>默認值</th>
      <th>描述</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>data</td>
      <td>object / array / HTMLUListElement</td>
      <td>是</td>
      <td></td>
      <td>資料來源可以是 JSON 樹狀物件、帶 parent_id 的平面記錄陣列、家譜分組陣列、多父圖 <code>{ nodes, edges }</code> 或 HTML ul 元素。平面陣列和 UL 資料會在內部正規化，後續修改選項時仍會保留編輯結果。</td>
    </tr>
    <tr>
      <td>dataFormat</td><td>'auto' / 'tree' / 'graph'</td><td>否</td><td>'auto'</td>
      <td>預設依資料結構辨識。舊員工記錄恰好有 nodes 和 edges 自訂欄位時，可指定 'tree'；指定 'graph' 則要求圖資料。此設定在 init 後保留，傳入 'auto' 可恢復自動辨識。</td>
    </tr>
    <tr>
      <td>edgeTypes</td><td>物件</td><td>否</td><td></td>
      <td>僅用於圖資料。以 kind 為鍵設定可選的圖例文字 label 與線型 lineStyle（'solid' 或 'dashed'）；圖例只列出資料中出現的類型。</td>
    </tr>
    <tr>
      <td>renderer</td><td>string</td><td>否</td><td>dom</td>
      <td>設為 <code>canvas</code> 時，在有明確高度的容器中繪製圖表。保留 orgchart.css，在 OrgChart 前依序載入 leafer-ui/dist/web.min.js 和 @leafer-in/viewport/dist/viewport.min.js。點擊節點以選取，使用懸停箭頭展開或摺疊父層、同層及子層。支援 compact、direction、verticalLevel、visibleLevel、collapsed、pan 和 zoom。呼叫 <code>resetView(true)</code> 查看目前整棵樹，呼叫 <code>resetView()</code> 重設視圖。複雜範本使用 HTML 覆蓋層。<a href="../demo/1000000-nodes-canvas.html">百萬節點範例</a></td>
    </tr>
    <tr>
      <td>pan</td>
      <td>boolean</td>
      <td>否</td>
      <td>false</td>
      <td>啓用本選項，用戶可以通過鼠標拖拽組織結構圖。</td>
    </tr>
    <tr>
      <td>zoom</td>
      <td>boolean</td>
      <td>否</td>
      <td>false</td>
      <td>啓動本選項，用戶可以通過鼠標滾輪或觸摸板對組織結構圖進行縮放。</td>
    </tr>
    <tr>
      <td>minimap</td>
      <td>boolean</td>
      <td>否</td>
      <td>false</td>
      <td>顯示小地圖導覽。拖動視口框可移動圖表，在小地圖上使用滾輪可縮放；即使 zoom 為 false，小地圖自身的滾輪縮放仍然可用。</td>
    </tr>
    <tr>
      <td>zoominLimit</td>
      <td>number</td>
      <td>否</td>
      <td>7</td>
      <td>包含邊界的最大縮放比例。縮放步長會限制到此邊界。上下限必須為有限正數，且下限不能大於上限。</td>
    </tr>
    <tr>
      <td>zoomoutLimit</td>
      <td>number</td>
      <td>否</td>
      <td>0.5</td>
      <td>包含邊界的最小縮放比例，不能大於 zoominLimit。無效的上下限會在替換圖表前拋出 RangeError。</td>
    </tr>
    <tr>
      <td>direction</td>
      <td>string</td>
      <td>否</td>
      <td>"t2b"</td>
      <td>該選項用來設置布局方向。"t2b"代表從上到下，是默認值。"b2t"代表從下到上。"l2r"代表從左到右。"r2l"代表從右到左。</td>
    </tr>
    <tr>
      <td>verticalLevel</td>
      <td>integer(>=2)</td>
      <td>否</td>
      <td></td>
      <td>表示組織結構圖從哪一層開始，從水平布局節點轉變爲垂直布局節點。</td>
    </tr>
    <tr>
      <td>toggleSiblingsResp</td>
      <td>boolean</td>
      <td>否</td>
      <td>false</td>
      <td>啓動該選項，用戶點擊了節點的兩側箭頭按鈕時，會展開/折疊一側的兄弟節點；默認的行爲是用戶點擊了節點任何一側的箭頭按鈕，都會折疊起所有的兄弟節點，不區分左右。</td>
    </tr>
    <tr>
      <td>visibleLevel</td>
      <td>非負整數或布林值</td>
      <td>否</td>
      <td>999</td>
      <td>指定初始展開深度。true 使用預設深度（999）；false 只顯示第一層；0 隱藏所有初始節點。更深的分支可以隨後展開。</td>
    </tr>
    <tr>
      <td>nodeTitle</td>
      <td>string</td>
      <td>否</td>
      <td>"name"</td>
      <td>將默認節點結構中的標題部分關聯到數據源中的一個屬性</td>
    </tr>
    <tr>
      <td>nodeContent</td>
      <td>string</td>
      <td>否</td>
      <td></td>
      <td>將默認節點結構中的內容部分關聯到數據源中的一個屬性</td>
    </tr>
    <tr>
      <td>nodeId</td>
      <td>string</td>
      <td>no</td>
      <td>"id"</td>
      <td>選取一個數據源中的字段作爲組織結構圖中的每個節點的唯一標識</td>
    </tr>
    <tr>
      <td>nodeTemplate</td>
      <td>function</td>
      <td>否</td>
      <td></td>
      <td>應該爲該選項提供一個節點結構模版生成函數，該函數只接收一個參數，就是涵蓋子樹渲染的數據源片段。</td>
    </tr>
    <tr>
      <td>contextMenu</td>
      <td>function / false</td>
      <td>否</td>
      <td>關閉</td>
      <td>為畫布、節點或圖模式連線回傳選單項目或現有彈出視窗，詳見下方「右鍵選單」。</td>
    </tr>
    <tr>
      <td>createNode</td>
      <td>function</td>
      <td>否</td>
      <td></td>
      <td>爲該選項提供的函數，會在默認節點結構創建完畢後調用。利用傳入的兩個參數--"node"和"data"，可以幫助開發者定制或改動現有的節點結構。</td>
    </tr>
    <tr>
      <td>exportButton</td>
      <td>boolean</td>
      <td>否</td>
      <td>false</td>
      <td>啓用該選項，插件會追加“導出”按鈕到組織結構圖的容器DIV裏。</td>
    </tr>
    <tr>
      <td>exportButtonName</td>
      <td>string</td>
      <td>否</td>
      <td>"Export"</td>
      <td>導出按鈕的名字。</td>
    </tr>
    <tr>
      <td>exportFilename</td>
      <td>string</td>
      <td>否</td>
      <td>"OrgChart"</td>
      <td>導出文件的文件名。</td>
    </tr>
    <tr>
      <td>exportFileextension</td>
      <td>string</td>
      <td>否</td>
      <td>"png"</td>
      <td>導出文件的擴展名。</td>
    </tr>
    <tr>
      <td>exportScale</td>
      <td>number</td>
      <td>否</td>
      <td>2</td>
      <td>PNG 和 PDF 的目標解析度倍數。非正數或非有限值視為 1；超大圖表可能使用較低倍率。</td>
    </tr>
    <tr>
      <td>chartClass</td>
      <td>string</td>
      <td>否</td>
      <td>""</td>
      <td>通過指定該選項，來給組織結構圖追加自定義的CSSl類名，尤其是在你的組織結構圖容器中要承載奪冠chart的時候，這個選項就顯得很重要了。</td>
    </tr>
    <tr>
      <td>sortableSiblings</td><td>boolean</td><td>否</td><td>false</td>
      <td>拖曳調整同一父節點下的順序，不變更上級，也不拆散配偶。<code>dropCriteria</code> 仍然有效，樹狀和平面匯出都會採用新順序。請見<a href="../demo/sort-siblings.html">同層排序範例</a>。</td>
    </tr>
    <tr>
      <td>draggable</td>
      <td>boolean</td>
      <td>否</td>
      <td>false</td>
      <td>啓用該選項，用戶就可以拖放節點的方式改變組織結構圖的結構了。**注意：**將當前的某個父節點拖放到其下面的某個子節點裏，這樣的操作是不允許的。因爲如果插件順從了這樣的操作，會産生孤立的子樹；本選項在IE浏覽器上不可用。</td>
    </tr>
    <tr>
      <td>dropCriteria</td>
      <td>function</td>
      <td>否</td>
      <td></td>
      <td>用戶可以通過該選項定制更細致的拖放節點的限制准則。你需要爲該選項提供一個返回boolean值的函數，該函數用來判斷當拖放操作結束時，是否允許將當前拖拽的節點從拖動區域摘出來插入到松放區域裏。該函數接受3個參數--draggedNode, dragZone, dropZone。</td>
    </tr>
    <tr>
      <td>initCompleted</td>
      <td>function</td>
      <td>否</td>
      <td></td>
      <td>組織結構圖初始化完成後，該選項指定的回調函數被觸發。該函數接受一個參數--"chart", 即初始化後的組織結構圖元素。</td>
    </tr>
    <tr>
      <td>icons</td>
      <td>json</td>
      <td>否</td>
      <td></td>
      <td>自訂圖示的 CSS 類別名稱。部分圖示物件會逐欄位與預設值合併，父節點圖示使用 icons.parentNode 設定。
        <pre>
          <code>
'icons': {
  'theme': 'fa-solid fa-sm',
  'parentNode': 'fa-user-tie',
  'expandToUp': 'fa-angles-up',
  'collapseToDown': 'fa-angles-down',
  'collapseToLeft': 'fa-angles-left',
  'expandToRight': 'fa-angles-right',
  'collapsed': 'fa-circle-plus',
  'expanded': 'fa-circle-minus'
}
          </code>
        </pre>
      </td>
    </tr>
    <tr>
      <td>compact</td>
      <td>布林值或函式</td>
      <td>否</td>
      <td></td>
      <td>true 會將所有分支設為緊湊版面配置；接收節點資料的回呼可選擇額外的緊湊分支。節點資料中明確設定的 compact 屬性會保留。在適用的節點上，垂直或混合版面配置優先。</td>
    </tr>
  </tbody>
</table>

### 方法
使用 `new OrgChart(options)` 建立實例。`chartContainer` 和 `chart` 屬性分別提供原生容器元素與已渲染的組織結構圖元素。

```js
const oc = new OrgChart({ chartContainer: '#chartContainerId', data: datasource });
```

公開方法見 [API 參考](#api-參考)。節點和圖表參數使用原生 `HTMLElement`；`updateNode` 依 ID 查找節點，`getEdges` 依端點 ID 或關係類型篩選匯報線。

#### 資料與生命週期契約
初始化和編輯先複製節點記錄及子節點陣列，再加入內部版面資訊，不修改原始資料。`createNode` 接收實例擁有的資料記錄。請透過 `getHierarchy(true)` 或 `getFlatDatasource()` 取得目前編輯結果，不要依賴原始輸入物件變化。預設標題和內容按文字渲染；HTML 應放在明確可信或經過淨化的 `nodeTemplate` 中。

從 v8 開始，標題欄位中的 `<a>` 字串會原樣顯示。若要保留預設節點版面和控制項，請將標題文字存為純文字，再用 `createNode` 建立連結：

```js
new OrgChart({
  chartContainer: '#chart-container',
  data: { id: 'root', name: 'some text' },
  createNode: function (node, data) {
    if (data.id !== 'root') return;
    const title = node.querySelector(':scope > .title');
    const link = node.ownerDocument.createElement('a');
    link.href = 'something.html';
    link.textContent = data.name;
    title.replaceChild(link, title.lastChild);
  }
});
```

連結可正常跳轉，無需自訂點擊處理函式。如果 URL 來自不受信任的資料，請先驗證再指派給 `href`。

緊湊和家譜編輯盡可能只更新受影響分支，並保留選取、鍵盤焦點、展開和視口位置。重建分支中的節點可能被替換，應重新取得這些元素；子樹更新不會替換無關分支。替換根資料或修改配置仍會重建圖表。移除圖表容器前呼叫 `destroy()`，釋放全域監聽器、Observer、待完成動畫、拖曳預覽和產生的控制項。刪除樹根節點使用相同清理流程。

預設情況下，根節點、其他父節點和葉節點都是白底。可在 `.orgchart` 上設定 `--oc-node-background` 統一調整底色，也可以用 `--oc-root-background` 和 `--oc-branch-background` 單獨指定根節點和分支的底色。`--oc-line-color` 同時控制樹狀圖與關係圖的連線，`--oc-node-shadow` 和 `--oc-node-active-shadow` 控制一般與反白狀態的陰影，`--oc-control-color` 和 `--oc-control-hover-color` 控制按鈕配色。

所有範例預設使用 **green**。在範例標題列右上角的 **Theme** 選單可切換至 **red** 或 **blue**，不必重新載入圖表。四個方向的箭頭和展開／摺疊按鈕預設使用淺主題色，只有游標停留的按鈕會變深。主題只改變配色，不改變版面，也不會覆寫範例明確指定的部門顏色或自訂模板。

滑鼠停留或鍵盤聚焦時，卡片使用淺主題色（`--oc-hover-color`）。按下和選取使用稍濃的主題色（`--oc-selected-color`），選取後移開滑鼠仍會保留。文字維持深色，不加邊框；鍵盤焦點保留獨立輪廓。

OrgChart 預設在**四周各預留三格（60 CSS 像素）**，從卡片量到網格紙邊緣，不含容器外的白邊。四個方向的樹和關係圖均使用此規則。支援 `calc-size()` 和 `round()` 的瀏覽器還會將畫布向上取整為完整方格。[本機資料範例](../demo/local-datasource.html)另外固定了完全展開時的畫布尺寸，摺疊節點或縮小視窗不會讓畫布縮小。

節點卡片預設使用直角，標題與內文各為 130 × 20 CSS 像素。陰影貼著可見卡片，不包含外側為箭頭和連線預留的透明空間。可用 `--oc-node-divider-color` 調整兩列之間的細線；設為 `transparent` 即可隱藏。

`--oc-node-width` 和 `--oc-row-height` 控制卡片尺寸。`--oc-duration` 控制分支過渡；減少動態效果偏好會關閉過渡，且不會阻塞狀態清理。導覽和 Observer 引起的小地圖刷新按影格合併；公開 `updateMinimap()` 仍同步執行。

獨立腳本內部按生命週期、小地圖、視口、資料查詢、可見性、拖曳、渲染編輯和匯出劃分職責模組。這些內部模組不是新增公開 API；載入和發佈仍使用一個腳本和一個樣式表。

#### API 參考
| 呼叫 | 參數 | 回傳值與呼叫行為 |
| --- | --- | --- |
| `oc.init(options)` | 部分選項物件；傳入 `data` 可替換資料來源。 | 重新建立圖表並回傳 `oc`。 |
| `oc.destroy()` | 無。 | 釋放圖表資源和產生的控制項，恢復接管的容器樣式，將 `chart` 設為 `null`，回傳 `oc`；可重複呼叫。 |
| `oc.setOptions(options)`<br>`oc.setOptions(name, value)` | 部分選項物件，或選項名稱及對應值。 | 原地更新導覽與匯出設定；資料、版面配置或節點渲染設定會重建圖表；回傳 `oc`。 |
| `oc.attachMinimap()`<br>`oc.detachMinimap()`<br>`oc.updateMinimap(forceRefresh)` | `forceRefresh` 可選；傳入 `true` 會重繪節點預覽。 | 建立、移除或刷新小地圖。一般啟用應使用 `setOptions('minimap', value)`。 |
| `oc.addAncestors(data, parentId)` | 祖先資料，以及接收原根節點的祖先節點 id。 | 插入祖先層級；無回傳值。 |
| `oc.addDescendants(data, parent)` | 後代資料陣列和父節點 ID，DOM 也可傳父 `.node`。 | 附加後代層級；無回傳值。 |
| `oc.addParent(target, data)` | 節點 ID 或 DOM 節點元素，以及新父節點資料。 | 在原位置用新父節點包裹目標節點，不移動其兄弟或配偶；無回傳值。 |
| `oc.setOptions('sortableSiblings', enabled)` | 布林值，預設為 `false`，獨立於 `draggable`。 | 拖到插入線即可調整同一上級下的順序，子樹隨節點移動。若同時開啟 `draggable`，拖到反白的節點中央則會變更上級。[同層拖曳排序範例](https://dabeng.github.io/OrgChart/sort-siblings.html) |
| `oc.addSiblings(node, data, position?)` | 已渲染的參照節點、同層節點資料，以及可省略的 `'before'` 或 `'after'`。 | 依傳入順序整批插入，不需啟用拖曳。省略 `position` 即維持原有行為，無回傳值。[指定位置插入範例](https://dabeng.github.io/OrgChart/insert-siblings.html) |
| `oc.addChildren(node, data)` | 已渲染的父節點及子節點資料陣列。 | 新增子節點，無回傳值。 |
| `oc.removeNodes(node)` | 節點 ID 或 DOM 元素。 | 刪除該節點及其後代；無回傳值。 |
| `oc.updateNode(id, patch)` | 節點 ID（字串或數字）及要修改的欄位。 | DOM 回傳原元素，找不到時回傳 `null`；Canvas 成功回傳 `null`，找不到時拋出 `RangeError`。 |
| `oc.getHierarchy(includeNodeData)` | 可選布林值，預設 `false`。 | 樹狀資料回傳層級物件，家譜資料回傳分組陣列；圖表或必要節點 id 不可用時回傳錯誤字串。 |
| `oc.getFlatDatasource()` | 無。 | 回傳包含節點資料和目前 parent_id 的平面記錄陣列，根節點為 null；家譜分組額外產生 family_id。錯誤回傳與 getHierarchy() 一致。 |
| `oc.getGraph()` | 僅限圖資料來源。 | 依輸入順序回傳 `{ nodes, edges }`，包括隱藏的員工和匯報線。圖模式下 `getHierarchy()` 和 `getFlatDatasource()` 會回傳錯誤字串，不會捨棄匯報關係。 |
| `oc.getEdges(filter?)` | 僅限圖資料來源。可傳入 `{ from?, to?, kind? }`；ID 依圖端點規則比對。 | 依輸入順序回傳同時符合所有條件的關係記錄副本，包含隱藏的關係。省略篩選即回傳全部；對樹狀資料呼叫會拋出錯誤。 |
| `oc.getParents(node)` | 已繪製的節點。 | 回傳所有直屬主管的節點元素，包括目前隱藏的主管。沒有主管或有多位主管時，`getParent(node)` 回傳 `null`。 |
| `oc.getNodeState(node, relation)` | 已渲染 `.node`；`relation` 為 `parent`、`children` 或 `siblings`。 | 回傳 `{ exist, visible }`。 |
| `oc.getParent(node)` | 已渲染 `.node`。 | 回傳父 `.node`，不存在時回傳 `null`。 |
| `oc.getChildren(node)`<br>`oc.getSiblings(node)` | 已渲染 `.node`。 | 回傳直接子節點或兄弟節點 `.node` 元素陣列。 |
| `oc.getRelatedNodes(node, relation)` | 已渲染 `.node`；`relation` 為 `parent`、`children` 或 `siblings`。 | 通用關聯查詢；parent 回傳節點或 `null`，其他關係回傳陣列。 |
| `oc.hideParent(node)` / `oc.showParent(node)`<br>`oc.hideChildren(node)` / `oc.showChildren(node)` | 已渲染 `.node`；子層方法在兩種引擎中也接受 ID。 | 隱藏或顯示關聯分支；無回傳值。 |
| `oc.hideSiblings(node, direction)`<br>`oc.showSiblings(node, direction)` | 已渲染 `.node`；可選 `direction` 為 `left` 或 `right`。 | 隱藏或顯示指定一側的兄弟節點；省略方向時處理全部兄弟節點；無回傳值。 |
| `oc.setChartScale(chart, multiplier, zoomAnchor)` | 通常傳入 `oc.chart`；正數的相對縮放倍數；選用瀏覽器視窗座標 `{ x: event.clientX, y: event.clientY }`，單位為 CSS 像素。 | 兩種引擎都在縮放範圍內固定錨點。不必減去容器偏移或依配置方向旋轉座標。 |
| `oc.export(filename, extension)` | 可選檔案名稱和 `png` 或 `pdf` 副檔名。 | 回傳 Promise，下載後完成並提供渲染 canvas；不可用或忙碌時回傳 `false`。錯誤使 Promise 拒絕，並觸發帶 `detail.error` 的 `export-error.orgchart`；成功和失敗都會清理遮罩。需要 html2canvas；PDF 還需要 jsPDF。 |
| `oc.exportPNG(canvas, filename)`<br>`oc.exportPDF(canvas, filename, exportScale)` | 已準備的 canvas、檔案名稱；PDF 縮放預設 `1`。 | 將傳入 canvas 直接下載為 PNG 或 PDF；通常應呼叫 `export()`。 |

#### init(newOptions)
當你想基于新的options或數據源刷新組織結構圖時，這個方法就派上用場了。

#### setOptions(options) / setOptions(name, value)
無需重新建立圖表即可更新 `pan`、`zoom`、`minimap`、縮放上下限，以及匯出的解析度倍數、檔案名稱和副檔名。其他選項會重建圖表。可傳入部分選項物件，或選項名稱及對應值。後續 `init()` 呼叫會保留這些變更，圖示預設值逐欄位合併。重建後應重新取得節點元素。

#### attachMinimap() / detachMinimap()
建立或移除目前圖表的小地圖覆蓋層。通常應使用 `setOptions('minimap', true|false)`，以確保選項狀態和覆蓋層保持同步。

#### updateMinimap(forceRefresh)
在修改圖表變換或版面配置後重新計算小地圖視口。傳入 `true` 會重繪小地圖中的節點預覽。

#### addAncestors(data, parentId)
爲當前的組織結構圖增加祖先節點，可以不止壹個層級。
<table>
  <thead>
    <tr>
      <th>名稱</th>
      <th>類型</th>
      <th>必填</th>
      <th>默認值</th>
      <th>描述</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>data</td>
      <td>json</td>
      <td>是</td>
      <td></td>
      <td>用于構造祖先節點的數據源</td>
    </tr>
    <tr>
      <td>parentId</td>
      <td>string</td>
      <td>yes</td>
      <td></td>
      <td>將當前的組織結構圖追加到某壹個祖先節點裏，該節點的id</td>
    </tr>
  </tbody>
</table>

#### addDescendants(data, parent)
爲指定的父節點增加後代節點。
<table>
  <thead>
    <tr>
      <th>名稱</th>
      <th>類型</th>
      <th>必填</th>
      <th>默認值</th>
      <th>描述</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>data</td>
      <td>array</td>
      <td>yes</td>
      <td></td>
      <td>用于構造後代節點的數據源</td>
    </tr>
    <tr>
      <td>parent</td>
      <td>HTMLElement</td>
      <td>yes</td>
      <td></td>
      <td>後代節點要追加到的父節點對象</td>
    </tr>
  </tbody>
</table>

#### addParent(currentRoot, data)
爲當前的組織結構圖增加父節點。
<table>
  <thead>
    <tr>
      <th>名稱</th>
      <th>類型</th>
      <th>必填</th>
      <th>默認值</th>
      <th>描述</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>currentRoot</td>
      <td>HTMLElement</td>
      <td>是</td>
      <td></td>
      <td>當前組織結構圖的根節點，新父節點會包裹這個根節點</td>
    </tr>
    <tr>
      <td>data</td>
      <td>json object</td>
      <td>是</td>
      <td></td>
      <td>構造根節點的數據源</td>
    </tr>
  </tbody>
</table>

#### addSiblings(node, data, position?)

`oc.addSiblings(anchor, [x, y], 'after')` 的結果是 `anchor, x, y`；傳入 `'before'` 則是 `x, y, anchor`。前後是指資料順序，不是畫面上的左右。不傳第三個參數即維持原有行為。指定位置時，參照節點須屬於同層節點清單，不得為單根樹的根節點；家譜則插在整個家庭群組之前或之後。

`getHierarchy(true)` 與 `getFlatDatasource()` 都會反映插入後的順序。[試試在同一個節點前後整批插入](../demo/insert-siblings.html)。
<table>
  <thead>
    <tr>
    <th>名稱</th>
    <th>類型</th>
    <th>必填</th>
    <th>默認值</th>
    <th>描述</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>node</td>
      <td>HTMLElement</td>
      <td>是</td>
      <td></td>
      <td>基于該節點增加其兄弟節點</td>
    </tr>
    <tr>
      <td>data</td>
      <td>array</td>
      <td>是</td>
      <td></td>
      <td>用于構造兄弟節點的數據源</td>
    </tr>
    <tr>
      <td>position</td><td><code>'before'</code> 或 <code>'after'</code></td><td>否</td><td>省略</td>
      <td>緊鄰參照節點之前或之後插入，依資料順序判斷，不受圖表方向影響。</td>
    </tr>
  </tbody>
</table>

#### addChildren(node, data)
爲指定的節點增加孩子節點。
<table>
  <thead>
    <tr>
      <th>名稱</th>
      <th>類型</th>
      <th>必填</th>
      <th>默認值</th>
      <th>描述</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>node</td>
      <td>HTMLElement</td>
      <td>是</td>
      <td></td>
      <td>基于該節點增加其孩子節點</td>
    </tr>
    <tr>
      <td>data</td>
      <td>array</td>
      <td>是</td>
      <td></td>
      <td>構造孩子節點的數據源</td>
    </tr>
  </tbody>
</table>

#### removeNodes(node)
刪除指定的節點及其後代節點。
<table>
  <thead>
    <tr>
      <th>名稱</th>
      <th>類型</th>
      <th>必填</th>
      <th>默認值</th>
      <th>描述</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>node</td>
      <td>HTMLElement</td>
      <td>是</td>
      <td></td>
      <td>待刪除的節點。</td>
    </tr>
  </tbody>
</table>

#### updateNode(id, patch)

只傳入要變更的欄位。更新以欄位為單位淺層合併，未傳入的欄位維持不變。修改後仍是同一個節點，其他分支不會重建，已展開或收合的分支也保持原狀。

```js
// 設定 nodeContent: 'title' 後，圖中會顯示姓名和職稱，備註只儲存在資料中。
oc.updateNode('lead', { name: '小林', title: '資深工程師', note: '團隊導師' });
const json = JSON.stringify(oc.getHierarchy(true)); // 儲存更新後的樹
const rows = oc.getFlatDatasource();                // 或儲存平面資料
```

ID 是 `nodeId` 設定指定的欄位值。DOM 成功時回傳原節點元素，找不到時回傳 `null`；Canvas 成功時回傳 `null`，找不到時拋出 `RangeError`。ID 或更新物件無效，或嘗試修改識別、結構或版面欄位（如 `children`、`parent_id`、`collapsed`）時，會拋出 `TypeError`，不會套用其他欄位。

預設標題和內容以純文字顯示。使用 `nodeTemplate` 時，只會重新渲染該節點的範本。`createNode` 不會再次執行；若要同步自訂控制項，可監聽向上傳遞的 `update.orgchart` 事件，從 `event.detail.node` 和 `event.detail.data` 取得節點及新資料。使用 `contenteditable` 時，請在儲存時明確呼叫 `updateNode`，圖表不會從自訂 HTML 推測要寫回的欄位。[查看範例](../demo/update-node.html)。

#### getHierarchy()
這個方法被設計用來提供組織結構圖的層次結構關系。舉個例子，當你采取某種手段對當前的組織結構圖的結構進行了改動後，可以調用本方法獲得最新的結構，並將其保存到後台。

<table>
  <tr>
    <th>名稱</th>
    <th>類型</th>
    <th>必填</th>
    <th>默認值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>includeNodeData</td>
    <td>Boolean</td>
    <td>否</td>
    <td>false</td>
    <td>如果傳入的該參數爲true，那麽導出的層次結構對象中就加入nodeData數據。</td>
  </tr>
</table>

#### getFlatDatasource()
按深度優先順序回傳全部已載入節點的平面陣列快照，包括已摺疊或隱藏的後代。節點欄位與 `getHierarchy(true)` 相同，根據設定的 `nodeId` 重新計算 `parent_id`，並移除 `children`、`level` 和內部欄位 `parentId`。根記錄的 `parent_id` 為 `null`，匯出不會修改圖表資料。圖表、節點或必要 ID 缺失時，回傳與 `getHierarchy()` 相同的錯誤字串。

```js
const records = oc.getFlatDatasource();
```

普通樹的回傳陣列可以直接作為 `data` 重新渲染。家譜資料會額外產生同組共用的 `family_id`，例如 `family-1`；它們描述本次匯出的分組，會取代原有 `family_id`，不是持久化的家庭識別碼。重建家譜時應使用[平面家譜範例 (parent_id + family_id)](../demo/family-tree-with-flat-datasource.html)中的轉換程式碼，而不是把記錄直接作為單根平面資料來源傳入。參見 [getFlatDatasource 範例 (巢狀 UL)](../demo/get-flat-datasource.html)，查看節點移動後的重複匯出。

#### hideParent(node)
隱藏指定節點的父節點。當然其兄弟節點及祖先節點也一並隱藏了。
<table>
  <tr>
    <th>名稱</th>
    <th>類型</th>
    <th>必填</th>
    <th>默認值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>Yes</td>
    <td>None</td>
    <td>指定節點元素。</td>
  </tr>
</table>

#### showParent(node)
顯示指定節點的父節點。但不包括更上一層的祖先節點。

<table>
  <tr>
    <th>名稱</th>
    <th>類型</th>
    <th>必填</th>
    <th>默認值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>是</td>
    <td></td>
    <td>指定節點元素。</td>
  </tr>
</table>

#### hideChildren(node)
隱藏指定節點的孩子節點。當然這其中包含了所有的後代節點。

<table>
  <tr>
    <th>名稱</th>
    <th>類型</th>
    <th>必填</th>
    <th>默認值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>是</td>
    <td></td>
    <td>指定節點元素。</td>
  </tr>
</table>

#### showChildren(node)
顯示指定節點的孩子節點。默認只顯示緊鄰的下一個層級，並不包括所有的後代節點。

<table>
  <tr>
    <th>名稱</th>
    <th>類型</th>
    <th>必填</th>
    <th>默認值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>是</td>
    <td></td>
    <td>指定節點元素。</td>
  </tr>
</table>

#### hideSiblings(node, direction)
隱藏指定節點的兄弟節點。

<table>
  <tr>
    <th>名稱</th>
    <th>類型</th>
    <th>必填</th>
    <th>默認值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>是</td>
    <td></td>
    <td>指定節點元素。</td>
  </tr>
  <tr>
    <td>direction</td>
    <td>string</td>
    <td>否</td>
    <td></td>
    <td>可供選擇的值有"left"和"rigth". 如果指定某一側，就只隱藏某一側的兄弟節點。如果不提供該參數，就隱藏所有的兄弟節點</td>
  </tr>
</table>

#### showSiblings(node, direction)
顯示指定節點的兄弟節點。

<table>
  <tr>
    <th>名稱</th>
    <th>類型</th>
    <th>必填</th>
    <th>默認值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>是</td>
    <td></td>
    <td>指定節點元素。</td>
  </tr>
  <tr>
    <td>direction</td>
    <td>string</td>
    <td>否</td>
    <td></td>
    <td>可供選擇的值有"left"和"rigth". 如果指定某一側，就只顯示某一側的兄弟節點。如果不提供該參數，就顯示所有的兄弟節點</td>
  </tr>
</table>

#### getNodeState(node, relation)
該方法幫你了解指定節點的相關節點的顯示狀況。

<table>
  <tr>
    <th>名稱</th>
    <th>類型</th>
    <th>必填</th>
    <th>默認值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>是</td>
    <td></td>
    <td>指定節點元素。</td>
  </tr>
  <tr>
    <td>relation</td>
    <td>String</td>
    <td>是</td>
    <td></td>
    <td>可選的值有--"parent", "children" 和 "siblings"。 指定明確的關系，然後本方法返回給你相關節點的顯示狀態。</td>
  </tr>
</table>

本方法的返回對象的結構如下:
```js
{
  "exist": true|false, // 標識你想了解的父節點，孩子節點，兄弟節點是否存在
  "visible":true|false, // 標識相關節點當前是否可見
}
```
#### getRelatedNodes(node, relation)
獲得指定節點的關聯節點。

<table>
  <tr>
    <th>名稱</th>
    <th>類型</th>
    <th>必填</th>
    <th>默認值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>是</td>
    <td></td>
    <td>指定節點元素。</td>
  </tr>
  <tr>
    <td>relation</td>
    <td>String</td>
    <td>是</td>
    <td></td>
    <td>可選的值有--"parent", "children" 和 "siblings"。用來指定具體的關系。</td>
  </tr>
</table>

#### getParent(node)
回傳指定節點的父節點；如果不存在父節點，則回傳 `null`。

#### getChildren(node)
回傳指定節點的直接子節點陣列。回傳值中的每一項都是原生 `HTMLElement`。

#### getSiblings(node)
回傳指定節點的兄弟節點陣列。回傳值中的每一項都是原生 `HTMLElement`。

#### setChartScale(chart, newScale, zoomAnchor)
用這個方法可以幫你爲指定的組織結構圖設置新的scale系數。

`zoomAnchor` 為可選參數，格式為視口座標 `{ x, y }`。提供該參數後，縮放時會固定該座標點。

<table>
  <tr>
    <th>名稱</th>
    <th>類型</th>
    <th>必填</th>
    <th>默認值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>chart</td>
    <td>HTMLElement</td>
    <td>是</td>
    <td>None</td>
    <td>組織結構圖容器中的某一個圖。</td>
  </tr>
  <tr>
    <td>newScale</td>
    <td>Float</td>
    <td>是</td>
    <td>None</td>
    <td>用于縮放組織結構圖的縮放系數。</td>
  </tr>
</table>

#### export(exportFilename, exportFileextension)
將當前的組織結構圖導出爲png圖片或pdf文檔。

<table>
  <tr>
    <th>名稱</th>
    <th>類型</th>
    <th>必填</th>
    <th>默認值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>exportFilename</td>
    <td>String</td>
    <td>否</td>
    <td>'OrgChart'</td>
    <td>導出文件的文件名。</td>
  </tr>
  <tr>
    <td>exportFileextension</td>
    <td>String</td>
    <td>否</td>
    <td>'png'</td>
    <td>導出文件的擴展名</td>
  </tr>
</table>

匯出的結果仍是一張 PNG 或單頁 PDF。若依目標倍率渲染後任一邊超過 16,384 像素，或總面積超過 16,777,216 像素，圖表會在建立畫布前等比例縮小。這能保留完整配置，但超大圖中的小字清晰度會降低。是否縮小取決於尺寸，而非節點數。PDF 通常保留圖表的邏輯尺寸；超過 jsPDF 的頁面上限時，頁面與圖片會一起等比例縮小，避免裁掉末端節點。

如果瀏覽器無法編碼畫布，不會啟動下載；匯出 Promise 會被拒絕，圖表會觸發 `export-error.orgchart`，可從 `event.detail.error` 取得原因。[匯出範例](../demo/export-chart.html)可切換超寬圖與含 721 個節點的窄圖。

#### exportPNG(canvas, exportFilename)
將準備好的 canvas 匯出為 PNG 下載。當應用程式自行提供 canvas 時可直接呼叫；大多數情境應使用 `export()`。

#### exportPDF(canvas, exportFilename, exportScale)
將準備好的 canvas 匯出為 PDF 下載。`exportScale` 是 canvas 的渲染縮放比例，用於保持 PDF 的邏輯尺寸；大多數情境應使用 `export()`。

### 文字方塊

樹狀圖和關係圖都內建純文字備註，不需要載入 SVG 建立範例。座標相對於圖表左上角，位置和尺寸以 CSS 像素為單位。預設尺寸為 192 × 64，省略 `text` 可直接輸入。

```js
const box = chart.addTextBox({ x: 12, y: 8, width: 160, height: 48, text: '草稿' });
const notes = chart.getTextBoxes();
chart.removeTextBox(box);
```

`init()` 保留文字方塊，`destroy()` 清除文字方塊。請將 `getTextBoxes()` 的結果與組織資料分開儲存，還原時逐筆呼叫 `addTextBox()`。空白文字方塊失焦後移除。

### SVG 剪貼簿

在圖模式下設定 `graphClipboard: true`，不必載入建立範例即可使用內建多選和剪貼簿。`graphDraggable: true` 時預設啟用，可用 `graphClipboard: false` 關閉。按住 Ctrl 或 ⌘ 點選節點與文字方塊可加入或移出選取範圍。Ctrl/⌘ + C、X、V 分別在目前圖表內複製、剪下、貼上。編輯文字時保留系統快速鍵。

`copySelection()` 和 `cutSelection()` 預設操作目前選取的項目，也可傳入元素陣列。用 `canPaste()` 檢查後呼叫 `pasteSelection()`，或用 `pasteSelection({ x, y })` 指定整組的左上角位置。複製可重複貼上，每次產生新節點 ID。剪下會立即移除相連的線及標註，只能貼上一次。可監聽 `orgchart:clipboard`（`detail.action`、`detail.count`）及放置失敗時的 `orgchart:clipboardblocked`。貼上失敗會保留剪貼簿內容。

### 右鍵選單

在 SVG 建立範例中，以滑鼠右鍵點選畫布空白處，選擇 **Add text box** 新增文字節點。可點選或框選，拖曳框體移動，拖曳右下角調整大小。按兩下或按 Enter 編輯，按 Esc 結束編輯，選取後按 Delete 刪除。文字節點始終位於一般節點和連線下方，不能連線。

[SVG 建立範例](../demo/build-svg-chart.html) 使用 `contextMenu` 在畫布右鍵位置新增節點或整理版面，在節點上剪下、複製或刪除，在空白處貼上節點，在連線或標註上選取起點或終點節點，或刪除連線及其所有標註。元件負責定位、按 Esc 或點選外部關閉，並在 `init()` 或 `destroy()` 時清理選單。

```js
chart.setOptions({
  contextMenu(ctx) {
    if (ctx.type === 'node') return [
      { label: '聚焦節點', disabled: !ctx.node, action: () => ctx.node?.focus() }
    ];
    if (ctx.type === 'edge') return document.getElementById('line-actions');
    return null; // 空白處保留瀏覽器選單
  }
});
```

`ctx.target` 是命中元素，`ctx.originalEvent` 提供視窗座標。`canvas` 表示空白；`node` 提供節點元素 `node` 和不含子節點的淺層複本 `data`；`edge` 提供連線淺層複本 `edge`（僅圖模式）；`textBox` 提供 `textBox` 和 `editor`；`control` 表示其他互動控制項或圖例。請明確判斷 `ctx.type`，不處理的目標回傳 `null`。圖內自訂熱區或標註可用 `data-oc-from` 和 `data-oc-to` 關聯既有連線。

- 回傳 `{ label, action(ctx, click), disabled?, keepOpen? }` 陣列、新建的 HTML 元素（關閉時自動移除），或已掛載且帶有 `popover="auto"` 的元素。
- 回傳 `false` 可禁止元件選單和原生選單，適合直接開啟自己的對話方塊。回傳 `null` 或 `[]` 保留原生選單。設定 `contextMenu: false` 則停用功能。瀏覽器不支援 Popover API 時仍可執行回呼，但無法顯示內建選單。
- 只替換某一類右鍵行為時，在事件監聽器內同步呼叫 `detail.respondWith(result)`，即可略過原回呼，不影響其他目標。例如在 SVG 建立範例中：

```js
document.querySelector('#workspace').addEventListener('orgchart:contextmenu', ({ detail }) => {
  if (detail.type !== 'edge') return;
  detail.respondWith([{ label: '查看連線', action: () => console.log(detail.edge) }]);
});
```

### 事件

OrgChart 會派發可冒泡的原生 `CustomEvent`。請使用 `addEventListener` 訂閱，事件參數位於 `event.detail`。

啟用 `contextMenu` 後，圖表在回呼前派發 `orgchart:contextmenu`。在該自訂事件上呼叫 `preventDefault()` 可取消元件選單。`orgchart:contextmenuopen` 和 `orgchart:contextmenuclose` 提供 `detail.menu`。點選內建選單項目會派發 `orgchart:contextmenuaction`，提供 `menu`、`item` 和點選事件 `event`。取消該事件可阻止操作並保持選單開啟；否則預設先關閉再執行操作，設定 `keepOpen: true` 可保持開啟。

```js
oc.chart.addEventListener('nodedrop.orgchart', function (event) {
  const { draggedNode, dragZone, dropZone } = event.detail;
});
```

<table>
  <thead>
    <tr>
    <th>類型</th>
    <th>附帶參數</th>
    <th>描述</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>nodedrop.orgchart</td>
      <td>一般樹的 <code>event.detail</code> 包含拖曳節點、原父節點與目標節點的淺層快照 <code>draggedData</code>、<code>parentData</code>（可能為空）、<code>targetData</code>。只有 DOM 提供 draggedNode、dragZone、dropZone 元素。僅同層排序時含有 <code>position</code>，值為 <code>'before'</code> 或 <code>'after'</code>。兩種引擎皆可呼叫 <code>event.preventDefault()</code> 取消拖放。</td>
      <td>在節點移動前於圖表元素上觸發。呼叫 <code>event.preventDefault()</code> 可取消本次拖放。</td>
    </tr>
    <tr>
      <td>otherdropped.orgchart</td>
      <td><code>event.detail</code>: draggedItem, dropZone</td>
      <td>非 OrgChart 的可拖放項目被放到節點上時，於圖表元素上觸發。</td>
    </tr>
    <tr>
      <td>init.orgchart</td>
      <td>無；<code>event.target</code> 為圖表元素</td>
      <td>圖表渲染完成後觸發。</td>
    </tr>
    <tr>
      <td>show-[relation].orgchart</td>
      <td></td>
      <td>關聯節點顯示時在該節點上觸發；<code>relation</code> 為 parent、children 或 siblings。</td>
    </tr>
    <tr>
      <td>hide-[relation].orgchart</td>
      <td></td>
      <td>關聯節點隱藏時在該節點上觸發；<code>relation</code> 為 parent、children 或 siblings。</td>
    </tr>
  </tbody>
</table>

### Tips
#### 默認的展開/折疊節點功能雖然很好，但是我想禁掉它，咋辦？
關于這個需求的展開討論可以看這個[問題](https://github.com/dabeng/OrgChart/issues/25)。感謝[der-robert](https://github.com/der-robert)和[ActiveScottShaw](https://github.com/ActiveScottShaw)的非常有建設性的討論:blush:

我們提供了一個CSS類"noncollapsable"，可以方便地完成這件事。
```js
oc.chart.classList.add('noncollapsable'); // 禁掉展開/折疊

oc.chart.classList.remove('noncollapsable'); // 開啓展開/折疊
```

#### 爲啥根節點消失了，看不到了？
比如說我渲染了一個非常龐大的組織結構圖，同時我啓用了“平移”特性，這時如果我隱藏掉某個節點的大量的後代節點，可能會導致上層的一些節點在當前可視區域內消失。
跟多的細節，可以參考這個[問題](https://github.com/dabeng/OrgChart/issues/85)的討論。感謝[manuel-84](https://github.com/manuel-84) 的問題抛出 :blush:

## 浏覽器兼容性檢查
- Chrome 19+
- Firefox 4+
- Safari 6+
- Opera 15+
- IE 10+
