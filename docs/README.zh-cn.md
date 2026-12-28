![OrgChart](../cover.png)

# Read this in other languages: [繁體中文](https://github.com/dabeng/OrgChart/blob/master/README.zh-tw.md), [English](https://github.com/dabeng/OrgChart/blob/master/README.md)

[在线文档](https://dabeng.github.io/OrgChart/docs/zh-cn/)

# [ES6版](https://github.com/dabeng/orgchartjs)
# [Web Components版](https://github.com/dabeng/webcomponents-orgchart)
# [Vue.js版](https://github.com/dabeng/vue-orgchart)
# [Angular版 -- 最节省空间的解决方案](https://github.com/dabeng/angular-orgchart)
# [React版](https://github.com/dabeng/react-orgchart)

## 版本里程碑

- 自 5.0 版本起，用户可以构建家谱树。
- 自 6.0 版本起，OrgChart 组件已回归原生实现，不再依赖 jQuery。
- 7.0 移除了 `relationship` 字段。展开和折叠按钮只反映已加载的节点，何时请求更多数据由应用决定。
- 8.0 支持用 `parent_id` 关联的平面记录。编辑树图后，可用 `getFlatDatasource()` 按相同格式导出。
- 8.1 改用 TypeScript 实现，npm 包自带类型声明。
- 8.2 支持用键盘展开和折叠分支、就地更新节点内容，以及通过拖拽调整同级节点的顺序。
- 9.0.0 支持用 `{ nodes, edges }` 构建多父节点图。即使一名员工向不同层级的多位主管汇报，图中也只显示一张员工卡片。

## 图表如何渲染

### 后台布局、历史和导出

`workerLayout: true` 用于固定尺寸 Canvas 初始化、展开折叠、过滤及树形结构编辑。普通树连续叶子只传数量，家庭树只传分组和成员布局属性。Graph 将已排序的层级交给 Worker 计算横坐标，连线路由、碰撞判断和剪贴板提交仍在主线程。首次初始化请等待 `initCompleted`。后续 `layout.orgchart` 事件的 `detail.reason` 为 `visibility`、`filter` 或 `edit`，`detail.worker` 表示是否采用后台结果。新请求取代旧任务；立即定位或导出时会同步完成待处理的布局（`detail.synchronous`）。自动测量、分支隔离、视口迁移及 Worker 不可用时使用主线程。

`history: true` 默认保留 30 步，`history: 10` 可限制为十步。结构历史只记录路径、移除的分支或图的节点、边及位置差异，不保存整图快照。删除大分支仍需保留该分支。切换引擎保留历史；直接替换数据、销毁图表（含移除整棵树）会清空记录。

DOM 和 Canvas 共用编辑命令。撤销和重做结构变更时保留图表根元素和渲染器，不重新初始化图表。布局仍可能重新计算，节点卡片或图层可能被替换，请使用 ID 或 NodeRef。焦点、视口、折叠、文本框和未提交的编辑内容不属于数据历史。

在容器上监听 `changeset.orgchart`，`detail.source` 为 `edit`、`undo` 或 `redo`，`detail.changes` 列出操作。同步批次在最外层结束时将已完成的编辑合并为一步，先将同一份变更交给渲染器，再通知一次监听器。回调抛错也会处理已完成的编辑。DOM 编辑保持同步，不会推迟每一次 DOM 写入。

```js
const controller = new AbortController();
const onProgress = (done, total) => console.log(done, total);
const svg = chart.exportSVG(); // 传入不带后缀的文件名还会下载
await chart.exportTiles({
  width: 2048, height: 2048, signal: controller.signal, onProgress,
  async onTile({ canvas, x, y, index }) {
    // saveTile 是业务侧保存函数；等待本块保存完再渲染下一块。
    await saveTile(index, x, y, canvas.toDataURL('image/png'));
  }
});
await chart.exportPages({ width: 794, height: 1123, margin: 32,
  orientation: 'landscape', filename: 'organization', signal: controller.signal, onProgress });
```

图块和纸张尺寸为逻辑像素。图块按行输出，`index` 从 0 开始，`scale` 为实际倍率；单块仍受浏览器尺寸保护。`controller.abort()` 在图块间取消，Promise 以 `AbortError` 拒绝。PDF 使用 jsPDF，按几何边界分页，可能切开节点；DOM 与 HTML 卡片截图需要 html2canvas。SVG 以路径和文本表示结构，不复制任意 HTML、图片和交互控件；大型图表建议分块输出。

`nodeStyle` 可设置 `borderColor`、`borderWidth`、`borderRadius`、`shadowColor`、`shadowBlur`、`fontSize`、`fontFamily`、`fontWeight`、`hoverColor`、`selectedColor` 和 `matchColor`。`connectorStyle: { color: '#397b72', width: 2, dashed: true, route: 'orthogonal', radius: 6 }` 可调整连线，路径也可选 `straight` 或 `bezier`。

“使用原生 DOM”不等于“只使用 HTML 和 CSS”：内联 SVG 元素也是浏览器 DOM 的一部分。引入多父节点后，改变的是**汇报线的画法**，不是把员工卡片改画成 SVG。组件按数据源选择渲染方式，不需要开启 SVG 选项。

| 数据源 | 卡片和连线的画法 |
| --- | --- |
| 嵌套树、带 `parent_id` 的平面记录、HTML `<ul>`、家谱分组数据 | 继续使用原有 HTML 树结构，通过 CSS 边框和伪元素画分支，不为汇报线创建 SVG 图层。 |
| 图对象 `{ nodes, edges }` | 每位员工只有一张 HTML 卡片。卡片后方另有一层内联 `<svg>`，每条汇报关系对应一个 `<path>`；相邻层级和跨层关系都由这一层绘制。 |

一个 HTML 元素只能有一个 DOM 父元素。把共享助理嵌在两位主管下面，就得复制卡片；只嵌在其中一位下面，嵌套结构本身又表达不出另一条关系。因此，多父图先把同一张卡片排在所有直属上级下方，再计算横竖线段和拐点，交给 SVG 绘制。**排在哪里、拐几个弯由布局决定，SVG 只负责画线。** 可以对照[跨层级多上级汇报（数据：节点与汇报关系；连线：SVG）](../demo/multi-parent.html)查看。

**对现有项目的影响。** 传统树图和家谱无需迁移。在图模式下，`nodeTemplate`、`createNode` 仍然定制 HTML 卡片，但针对树图连线伪元素写的 CSS 不会作用于 SVG 路径。要统一连线颜色，可在 `.orgchart` 上设置 `--oc-line-color`。平移和缩放会同时作用于卡片和连线。图模式目前只支持自上而下布局，不支持树模式的拖拽换上级和同级排序。

**渲染与导出。** 保留 `{ nodes, edges }` 数据，设置 `renderer: 'canvas'` 即可用 Leafer 绘制卡片和连线，替代 DOM 卡片和 SVG 连线。两种引擎均可用 `edgeTypes` 设置实线、虚线和图例文字。未配置的关系类型默认使用实线，以 `kind` 为图例文字。只要还有一条展开的上级路径，共享子节点就保持可见。PNG/PDF 导出可见内容，Canvas 直接绘制，DOM 使用 `html2canvas`，PDF 还需要 `jsPDF`。使用 SVG 画线不等于支持导出 SVG 文件。使用 `getGraph()` 可导出完整节点和边，包括已折叠的关系。

**移动卡片。** 两种引擎均支持 `graphDraggable: true` 自由拖动，或设置为 `'horizontal'` 限定同层横向移动。拖动时重新布线，不改变汇报关系，最后一个有效位置保存到 `graphPosition`。

**图表剪贴板。** 启用 `graphClipboard: true`（`graphDraggable: true` 时默认开启）后，Ctrl/⌘ 点击可混选卡片和文本框，整组拖动保持间距。Ctrl/⌘ + C/X/V 或 `copySelection()`、`cutSelection()`、`pasteSelection()` 只携带选中卡片之间的边。按 Delete 或调用 `deleteSelection()` 只删除选中项及其关联边，保留未选中的下级，不覆盖剪贴板。切换引擎保留卡片多选和复制内容。Canvas 使用当前选区，不接受显式传入的 DOM 元素。

**[双引擎对照示例](../demo/renderer-switch.html)。** Canvas 原生绘制卡片和连线。右键点击连线时，菜单回调收到 `ctx.type === 'edge'` 和关系数据副本 `ctx.edge`。文本框使用随图平移、缩放的可编辑 HTML 覆盖层。导出位图时绘制纯文本，不复刻任意 HTML 或 CSS。

请通过图表 API 读取选择状态，不要查询 CSS 类。图表统一管理选择，切换渲染器时保留选择。为兼容旧版 Graph 框选，DOM 适配器增量接收卡片和文本框的 `.selected` 变化，同一轮操作中立即读取也能生效。Canvas 与 SVG 共用文字和装饰布局；结构化 SVG 不包含外部图片和交互式 HTML 控件。

**切换引擎。** 只改变 `renderer` 时，保留图的选中节点、折叠状态和缩放比例，不重复触发 `selectionchange.orgchart`。选中卡片在容器内的位置保持不变；没有可见的选中节点时，以第一个根节点定位。被折叠隐藏的节点仍保留选中状态。

## 能做什么

OrgChart 是用于构建、浏览和维护组织架构、家谱及其他层级关系的浏览器组件。它覆盖从加载记录、编辑树图、追踪关系到分享结果的完整流程。

### 表达结构

- **绘制经典层级树。** 用[嵌套树形数据](../demo/local-datasource.html)、[带上级 ID 的平面记录](../demo/flat-datasource.html)或[已有 HTML 列表](../demo/ul-datasource.html)，呈现部门、岗位以及其他父子层级。
- **绘制多代家谱。** [让配偶并列成组](../demo/family-tree.html)，把后代分支连接到家庭组下。示例展示了如何[把平面家族记录组装成家谱](../demo/family-tree-with-flat-datasource.html)，以及如何[自定义亲属称谓、收养和前配偶标记](../demo/familytree-custom-properties.html)。
- **绘制矩阵汇报图，不必复制人员。** v9.0.0 引入的分层关系图可呈现[不同层级的多个主管](../demo/layered-layout.html)以及[区域与职能双线汇报](../demo/global-reporting.html)。用实线、虚线及图例区分[服务主责与后备](../demo/service-coverage.html)等职责。共享下属只要仍能经另一条已展开路径到达，就会留在图上。支持多个根节点，不支持循环汇报。

### 接入数据与安排版式

- **接入本地或远程数据。** 用已有记录建图，或[从服务器读取 JSON](../demo/ajax-datasource.html)。应用可[重新加载数据和布局选项](../demo/reload-data.html)，也可[按需加载并接入分支](../demo/ondemand-loading-data.html)，不必一次取回整个目录。
- **控制方向、密度与对齐。** 树图支持四向布局，可[从指定层级起改用竖排](../demo/vertical-level.html)、[在同一图中混用横排与竖排分支](../demo/data-prop-hybrid.html)，也支持[紧凑分组](../demo/data-prop-compact.html)、[层级偏移](../demo/level-offset.html)和[不等宽卡片](../demo/nodes-of-different-widths.html)。多主管关系图采用自上而下的布局。
- **适应容器空间与结构规模。** 可在[窄容器示例](../demo/responsive-design.html)预览嵌入效果；大型层级图可用紧凑布局、限制初始展开深度或按需加载分支。[一万节点示例](../demo/10000-nodes.html)用于实测设备的初始化耗时，不是性能承诺。

### 浏览与追踪关系

- **只展开当前需要的分支。** 支持[默认折叠](../demo/default-collapsed.html)及[展开到指定深度](../demo/expand-to-given-depth.html)。树图可带过渡效果地展收上级、下级或[单侧同级](../demo/toggle-sibs-resp.html)，支持鼠标、触屏，也可[用键盘操作分支控件](../demo/keyboard-navigation.html)。
- **在图中定位成员，并追回关系上下文。** 用鼠标或触屏手势[平移和缩放](../demo/pan-zoom.html)，或用[缩略图](../demo/minimap.html)导航。应用可[居中到选中卡片](../demo/center-on-selected-node.html)、[筛选记录](../demo/filter-node.html)、[高亮关联节点](../demo/get-related-nodes.html)或[追踪汇报路径](../demo/report-path.html)。关系图还支持查询全部直属主管、按类型筛选连线。

### 编辑、定制与集成

- **直接在树图上维护结构。** 可[添加上级、后代或同级节点，删除分支](../demo/edit-chart.html)，也可[原位更新卡片](../demo/update-node.html)，无需重新展开已折叠的分支。支持[拖动子树换上级](../demo/drag-drop.html)、[调整同级顺序](../demo/sort-siblings.html)及[在指定卡片前后插入同级](../demo/insert-siblings.html)，还可[限制拖拽目标](../demo/options-compact-drag.html)。拖拽换上级和同级排序不适用于多主管关系图。
- **按业务数据设计卡片。** 可选定节点标识、标题及内容字段，用[自定义模板](../demo/custom-template.html)展示头像、徽标和操作，用[配色区分部门](../demo/color-coded.html)，并[替换控件图标](../demo/custom-icons.html)。也可通过[卡片创建回调](../demo/option-createNode.html)添加自己的交互。
- **把图嵌入自己的应用。** 原生浏览器渲染，不依赖 jQuery；支持 npm 安装或直接加载独立构建产物，自带 TypeScript 类型。同一页面可挂载多个图实例，按需更新数据和选项、销毁实例；通过初始化、展收、更新和拖放事件接入业务流程，例如[选中地点时联动地图](../demo/integrate-map.html)。
- **搭建和布局 SVG 组织图。** 在[空白画布](../demo/build-svg-chart.html)上添加卡片、连接上下级并整理布局。右键点击已选节点或文本框，可剪切、复制或删除整组。右键点击未选项会改为只选该项，按住 Ctrl/⌘ 右键则追加到选区。右键空白处会清空选区并禁用剪切、复制和删除。仅当图表剪贴板内容有效时，空白处菜单才显示粘贴。整组从右键位置粘贴，越界时只做必要的平移，以整张画布为界。菜单会避开视口边界；滚动、平移、缩放、调整视口大小或切换图表时，菜单自动关闭，保留右键后的选区。启用 `graphClipboard: true` 后，按住 Ctrl/⌘ 点选节点和文本框即可混选。启用 `graphDraggable: true` 后，拖动任一已选节点或文本框即可整组移动，间距保持不变。用 Ctrl/⌘ + C、X、V 复制、剪切和粘贴整组，保留相对位置。只有两端都选中的连线才会随组粘贴，线型和标注也会保留。右键点击连线可选中起点或终点节点，也可删除连线及其全部标注。右键点击未选中的连线会只选中该线。按住 Ctrl/⌘ 多选连线后，右键点击其中任意一条即可批量删除。连线菜单禁用剪切和复制，不显示粘贴。框选不包含连线。[实时布线示例](../demo/live-svg-routing.html)使用尚未发布的 `graphDraggable: true` 选项，拖动卡片时连线会自动调整，汇报关系保持不变。
- **编辑汇报关系线。** 在实验性的[关系编辑与布线实验台](../demo/review/relationship-editor.html)中，可添加连线标注、批量设置样式、比较布局和撤销修改。应用还可[自定义连线菜单](./README.md#custom-line-menu)。

### 分析与评审

- **沿路径回答业务问题。** [物料清单示例](../demo/bicycle-parts.html)沿装配层级汇总同一零件的用量；[持股示例](../demo/joint-ventures.html)沿多条投资路径核算间接权益。OrgChart 提供关系结构，计算规则由应用定义。
- **区分结构调整与职责交接。** v9.0.0 之后尚未发布的[快照比对 API](../demo/review/compare-api.html)可找出节点新增、移除、更名，关系新增、结束，以及关系保留但职责改变的情况。[本地快照评审示例](../demo/review/snapshots.html#sample)可比较单个团队或整个组织的两个时间点，不上传输入文件。

### 分享、保存与打印

- **分享当前视图。** 将组织图导出为[含卡片照片的 PNG](../demo/export-chart-with-pictures.html) 或 [PDF](../demo/export-chart-pdf.html)。导出前，请展开希望展示的分支。
- **保存完整结构。** 获取[嵌套层级](../demo/get-hierarchy.html)、[扁平记录](../demo/get-flat-datasource.html)，或通过 `getGraph()` 获取多上级关系图。数据包含已折叠的分支，应用可据此保存并重新加载整个组织结构。
- **打印 A4 评审材料。** 要查看全貌，可在 [SVG 编辑器](../demo/review/relationship-editor.html)中预览单页 A4 矢量图。要跨页核对每条关系，可使用尚未发布的 [A4 关系手册示例](../demo/review/relationship-booklet.html)。手册打印的是带跨页索引的关系表，不会把组织图切成多页。

## SVG 组织图搭建与编辑指南

**从空白画布搭建。** 在 [SVG 搭建示例](../demo/build-svg-chart.html)中，把 **Node** 拖到网格上。拖动节点本体可移动节点，从主管节点底部的圆点拖到下属节点即可连线。开始拖动时按住 Shift 可创建矩阵汇报虚线。单击连线只选中，双击连线打开属性菜单。选中节点或连线后按 **Delete** 即可删除；删除节点会移除相连的线，但保留下属节点。**Tidy layout** 将整张图按层级排列，在网格中水平居中、靠上对齐，不改变汇报关系。[示例脚本](../demo/build-svg-chart.js)负责工具栏，通过 `getGraph()`、`OrgChart.compareGraphs()` 和 `init({ data })` 读取、校验并更新图数据；组件本身不内置工具栏。

双击同一条线的不同位置可添加多条标注。每条标注的小尾巴指向它在线上的位置。双击标注或尾巴指向的位置可编辑原文；清空文字只删除这条标注。**Save** 同时保存线型和标注，**Cancel**、Esc 或点击菜单外部均放弃本次修改。

空间足够时，同一主管下方的直属下级共用一根横梁。点击通往下级的支线即可选中该关系；公共主干和横梁不会选中任何连线。多位主管通往同一下级的线分别接入。手动摆放保留节点位置；**Tidy layout** 会让主管在下级上方居中，并把共同下级和它的主管排在一起。

从网格空白处拖动鼠标可以框选节点。**Greedy（贪婪，默认）** 会选中与矩形相交的节点；**Non-greedy（非贪婪）** 只选中完整落入框内的节点。选框使用当前主题色，不选中连线。单击空白处取消选择；按 **Delete** 删除选中的节点及其关联连线。

**SVG 实验流程：** [关系编辑与布线实验台](../demo/review/relationship-editor.html)用六节点样图串起手动连线、单线样式和标注、批量编辑、布线对比及带双向续接编号的 A4 矢量图。右击连线，或选中后打开 **Line properties**，即可编辑单线外观，并分别设置起点和终点符号。不改变默认图表或导出 API。

在[实时布线示例](../demo/live-svg-routing.html)中，把 **Park** 拖到虚线圆圈上但先别松手：**A → B** 会绕开，**C → D** 不变。节点移动是 SVG 图模式的选项；交互式连线编辑、标注和自定义菜单由实验台展示。CSS 连线示例维持原有行为。在实验台中，右击单条连线的目标位置，填写 **New annotation at …% along the line**，再点 **Save**；换个位置重复即可追加标注。要移动节点，请选择 **Placement → Drag cards and reroute live** 并关闭 **Connect on chart**。可用 **Load JSON** 重载已保存的布局，或用 **Preview A4 map** 查看手动布局的单页 A4 矢量图。

单击选中一条线，按住 Ctrl 或 ⌘ 点击可多选，选中的线会高亮。按 **Delete** 或点击删除按钮只删除选中的线，不删除节点。右击已选中的线可编辑整个选区；右击未选中的线则只编辑该线。批量编辑只应用勾选的属性，保留各线的标注和职责；整批操作可一次撤销。

实验台的 **Layered layout（分层布局）** 保持主管在下属上方，只允许同层横向拖动（`graphDraggable: 'horizontal'`）；**Free layout（自由布局）** 使用 `graphDraggable: true`，不以卡片位置表达层级。两种视图和打印图的箭头都从主管指向下属，不受自定义端点符号影响。

要跨层连线，开启 **Connect on chart**，从 **C** 拖向 **Z**。经过空白时显示虚直线，移到可用目标时切换为正交虚线；在目标上松手创建实线，按 Esc 可取消。不允许重复或成环，但不限制目标在屏幕上的位置。若当前位置无法清楚布线，编辑器会提示先腾出空间。

删除连线时，其标注也会从当前图、JSON 导出和打印预览中移除。撤销时，连线和标注会一起恢复。

在 SVG 实验台中，先单击一张卡片，再按住 Ctrl 或 ⌘ 点击其他卡片，最后按 **Delete**。只删除选中的卡片、它们的入线和出线，以及这些线上的标注；可一次撤销。卡片和连线分开选中，图中至少要保留一张卡片。

实验台的 `window.relationshipEditor.setLineMenu(render)` 把菜单 `div`、连线上下文及关闭／打开默认属性面板的函数交给接入方。接入方可放入任意 DOM 并绑定自己的事件，不受菜单项结构限制。留空不弹出，传入 `null` 恢复默认。参见[接口与示例](./README.md#custom-line-menu)。
默认弹层中，只有 **Save** 会提交修改；点击 **Cancel**、按 Esc 或点击弹层外都会放弃修改。

## 安装
图表渲染、编辑和节点拖拽均为内置功能，无需额外的树处理库。只有导出图片或 PDF 时才需要加载 `html2canvas`，导出 PDF 还需加载 `jsPDF`。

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
在 CommonJS 环境中，`require('orgchart')`会直接导出 `OrgChart` 构造函数。

浏览器打包项目可使用 `import OrgChart from 'orgchart'` 和 `import 'orgchart/style.css'`。浏览器 ESM 入口静态引入 Leafer 和视口插件，保证同步初始化 Canvas。Node ESM 复用 CommonJS，导入时不加载浏览器引擎。传统脚本仍使用 `window.OrgChart`。

轻量入口使用 `import OrgChart, { loadCanvas } from 'orgchart/light'`。首次创建 Canvas 或切换到 Canvas 之前调用 `await loadCanvas()`。两个浏览器 ESM 入口按导出需要动态加载 html2canvas 和 jsPDF，优先使用已有全局依赖。业务打包器需开启代码分割才能分包下载。

从 8.1.0 开始，npm 包自带 TypeScript 类型声明，无需安装 `@types`。启用 ES 模块互操作时可使用 `import OrgChart from 'orgchart'`，CommonJS 可使用 `import OrgChart = require('orgchart')`。通过 `new OrgChart<Employee>(...)` 可指定节点的业务字段。普通浏览器脚本仍使用 `window.OrgChart`。

可参考这个例子, [在React中使用jQuery Orchart](https://stackblitz.com/edit/vitejs-vite-hqv4nbdt)

## [gihtub pages实例集合](https://dabeng.github.io/OrgChart/)

支持切换的示例默认使用 **DOM**。通过 **Theme** 下方的单选按钮可切换到 **Canvas**，首次切换时才加载相关依赖。SVG 和 Canvas 专用示例保持原引擎。可通过预览下方的 **Example files** 查看 HTML 和引用的本地源码，切换文件不会重置图表。组件构建产物、共用主题切换脚本和 BrowserSync 开发客户端不单独显示为源码标签页。
## [基于嵌套ul的实例集合](https://codepen.io/collection/nWqvzY)
## [基于嵌套table的实例集合](https://codepen.io/collection/AWxGVb/) (过时)

### 天马行空的需求
- [我想在500毫秒内渲染10,000个节点](https://dabeng.github.io/OrgChart/10000-nodes.html)

- [ul数据源 (嵌套 UL)](https://dabeng.github.io/OrgChart/ul-datasource.html)(感谢 [Tobyee的好点子 :blush:](https://github.com/dabeng/OrgChart/issues/1))

- [本地数据源](https://dabeng.github.io/OrgChart/local-datasource.html)
- [用方向键在卡片间移动，并用键盘展开和收起分支](https://dabeng.github.io/OrgChart/keyboard-navigation.html)

- [带 parent_id 的平面数组数据源 (parent_id 平面记录)](https://dabeng.github.io/OrgChart/flat-datasource.html)
- [全球组织：区域树与双线汇报（数据：平面名册；双线视图连线：SVG）](../demo/global-reporting.html)：从同一份名册切换视图，查看上海与柏林研发团队的区域和职能上级，无需复制团队。
- [自行车物料树 (料号与用量树)](../demo/bicycle-parts.html)：沿装配层级连乘数量，再按料号合并不同分支中的零件，生成领料清单。修改订单数量不会展开已折叠的分支。

- [跨层级多上级汇报（数据：节点与汇报关系；连线：SVG）](../demo/multi-parent.html)
- [矩阵汇报：每位主管负责什么（数据：职能与项目汇报关系；连线：SVG）](../demo/matrix-reporting.html)
- [全图分层排布：沿线阅读、平移和缩放（数据：节点与汇报关系；连线：SVG）](../demo/layered-layout.html)
- [关系编辑与布线实验台](../demo/review/relationship-editor.html)（尚未发布的示例）：选择 **Keep sample layout when possible** 后连接 **A → Y**，再与 **Recalculate layout** 比较。可拖动或依次选两张卡片建线，选中线条后编辑；可预览批量改职责、删节点的影响，并一步撤销整批操作。样例为新线预留等间距通道，不能保持原布局时会明确提示并重新排布。屏幕支持直角正交、圆角正交和 Bézier 弯线；A4 矢量图以正交几何分页，用双向续接编号追踪跨页路径。实验台仅支持样例节点 ID，不新增核心编辑或打印 API。

**从业务数据到关系图。** 以下示例各自把原始数据转换为 `{ nodes, edges }`，并非新增三种内置输入格式。每次渲染的关系图仍须无环。

| 示例 | 可以探索的问题 |
| --- | --- |
| [追踪直接与间接持股（数据：持股明细表；连线：SVG）](../demo/joint-ventures.html) | 投资方通过几条路径持有同一家合资公司？沿每条路径连乘持股比例，再汇总为经济权益。 |
| [主管交接评审](../demo/reorg-timeline.html) | 选择两个日期，在位置不变的图上查看谁接任直属主管、谁仍负责项目交付；可将此示例的完整关系清单和图打印为 A4，不受浏览时折叠分支的影响。 |
| [用自己的快照做本地评审](../demo/review/snapshots.html) | 在浏览器中打开两份脱敏的 `{ nodes, edges }` 文件，不上传。选择 **Entire organization** 打印完整名册和关系表，或选择一个团队，只打印其直属主管关系图和两期职责对照表。按稳定 ID 识别改名，只在一期出现的团队也可选择。附样例文件。 |
| [结构化快照对比 API 演练](../demo/review/compare-api.html) | 编辑两份 JSON，对照前后组织图和 API 返回结果，区分主管更替与同一主管的职责变化。API 本身不依赖图表渲染。 |
| [可跨页追溯的 A4 关系手册](../demo/review/relationship-booklet.html) | 点击组织图中的服务直达对应页，沿页码和同一 R 编号在两个端点之间往返，确认后再打印关系索引。 |
| [查找服务的主责与后备团队（数据：服务 × 团队矩阵；连线：SVG）](../demo/service-coverage.html) | 将非空单元格转换为主责或后备关系，无需改表就能切换“找团队／找服务”，或隐藏后备关系。 |

- [我想平移/缩放组织结构图，像在地图应用上那样](https://dabeng.github.io/OrgChart/pan-zoom.html)

- 我想以不同的方向布局组织结构图(感谢 [fvlima 和 badulesia 的好点子 :blush:](https://github.com/dabeng/OrgChart/issues/5))

  从上到下 -- 默认的布局方向

  [从下到上](https://dabeng.github.io/OrgChart/bottom2top.html)

  [从左到右](https://dabeng.github.io/OrgChart/left2right.html)

  [从右到左](https://dabeng.github.io/OrgChart/right2left.html)

- [我想通过点击左右两边的箭头来展开/折叠当前节点的左右两边单侧的兄弟节点](https://dabeng.github.io/OrgChart/toggle-sibs-resp.html)

- [我想通过ajax请求获得远程数据源，然后构造组织结构图](https://dabeng.github.io/OrgChart/ajax-datasource.html)

- [我想按需载入数据源，进而渲染不同的组织结构图](https://dabeng.github.io/OrgChart/ondemand-loading-data.html)

- [我想定制组织结构图中节点内的结构](https://dabeng.github.io/OrgChart/option-createNode.html)

- [我想把组织结构图导出成一个图片](https://dabeng.github.io/OrgChart/export-chart.html)

这里使用了第三方的工具[html2canvas](https://github.com/niklasvh/html2canvas).

**注意:**

(1) 如果你想在IE或Edge导出，请先引入[es6-promise.auto.js](https://github.com/stefanpenner/es6-promise)到项目中.

(2) 如果你的操作系统是Windows，请先检查“缩放设置”，需调整"Change the size of text, apps, and other items" to 100%.(感谢[sayamkrai](https://github.com/sayamkrai)的[研究](https://github.com/dabeng/OrgChart/issues/152))

(3) 此外，如果你想导出成pdf文件, 请先引入[jspdf](https://github.com/MrRio/jsPDF)到项目中，然后设置"exportFileextension"选项为"pdf"。

- [我想把地理信息集成到组织结构图里](https://dabeng.github.io/OrgChart/integrate-map.html)

[地图示例](../demo/integrate-map.html)使用 OpenLayers 渲染随示例提供的美国州界数据（来自 [us-atlas](https://github.com/topojson/us-atlas)）。点击节点即可定位到对应的办公城市，无需在线瓦片服务或地图 API Key。

- [我想编辑组织结构图的节点或者某个分支](https://dabeng.github.io/OrgChart/edit-chart.html)

本插件中暴露来若干方法--addParent(), addSiblings(), addChildren(), removeNodes()，可以帮助开发者很方便的实现上述需求。

- [原地修改姓名和职务，下载更新后的 JSON](https://dabeng.github.io/OrgChart/update-node.html)

- [我想通过拖放的方式来改变组织结构图的结构](https://dabeng.github.io/OrgChart/drag-drop.html)

一旦启用了"draggable"选项，我们就可以通过拖放来改变组织结构图的层次结构了。但是注意，这个特性在IE浏览器上不工作。后续地，我们还可以利用dropCriteria选项，来定制更细致的拖放限制准则。默认情况下，插件只提供了一条限制准则--不能直接把父节点放到它的子节点里。

- [我希望这个插件能提供给一个方法，调用它返回给我一个结果，该结果能描述出当前组织结构图的层次结构 (嵌套 UL)](https://dabeng.github.io/OrgChart/get-hierarchy.html)

我们有个getHierarchy()方法，专门干这事。

- [我想渲染一个颜色编码的组织结构图](https://dabeng.github.io/OrgChart/color-coded.html)

我们只需要把css的样式与数据源中的id字段或css类字段关联起来就好。

- [我想构造一个混合布局的（水平方向 + 垂直方向）组织结构图](https://dabeng.github.io/OrgChart/vertical-level.html)

这个特性的灵感来源于这两个话题的讨论--[Aligning Children Vertical](https://github.com/dabeng/OrgChart/issues/46), [Hybrid(horizontal + vertical) OrgChart](https://github.com/dabeng/OrgChart/issues/61)。感谢[mfahadi](https://github.com/mfahadi)和[Destructrix](https://github.com/Destructrix)建设性的讨论:blush:尤其感谢[tedliang](https://github.com/tedliang)提供了非常棒的混合布局的解决方案。

与 `compact` 同时配置时，`verticalLevel` 从指定层级开始决定布局方式。方向、层级限制和拖放仍按照真实的父子关系处理。

- [我想在组织结构图初始化时，就默认折叠掉若干节点（不限时这些节点的子节点）](https://dabeng.github.io/OrgChart/default-collapsed.html)

这个好办。在数据源中，给父节点追加`'collapsed': true`，给子节点追加`'className': 'slide-up'`。

- [基于初始的数据源和options实例化组织结构图之后，如果我还想变更某些option或者改动原始的数据源，然后让组织结构图基于这些变更刷新](https://dabeng.github.io/OrgChart/reload-data.html)

我们暴露了init()方法帮你完成上述任务，把新的option传到init()方法里就好了。

- [我想自己定制节点的内部结构，而非只是”名字和职位“的简单构成](https://dabeng.github.io/OrgChart/custom-template.html)

没问题，我们推荐使用ES6的模版字符串。

- [我想将节点安置在特定的层级. 咋做 ?](https://dabeng.github.io/OrgChart/level-offset.html)

你需要的是一个复合的解决方案： **levelOffset data prop** + callback createNode() + CSS custom properties(variables)

- [我想构造一个组织结构图，每个节点宽度都可以不同的](https://dabeng.github.io/OrgChart/nodes-of-different-widths.html)

- [我想在混合布局中实现拖/放功能](https://dabeng.github.io/OrgChart/drag-drop-hybrid-chart.html)

- [我想指定从某一分支开始，其下所有子节点都以垂直样式显示](https://dabeng.github.io/OrgChart/data-prop-hybrid.html)

**hybrid data property** 就派上用场了. 在数据源的某个节点中提供"hybrid"属性，那么它的所有后代节点都会垂直布局.

- [我想用Font Awesome图标代替内置的图标](https://dabeng.github.io/OrgChart/custom-icons.html)

- [子节点众多的时候，我想以一种压缩起来的展示方式尽可能节省空间](https://dabeng.github.io/OrgChart/data-prop-compact.html)

**compact data property** 就派上用场了. 在数据源的某个节点里提供了"compact"属性，并赋为真值，那么它和它的子节点就会展示为压缩模式。

紧凑布局可以与 `draggable`、`visibleLevel`、方向、平移、缩放和小地图同时使用。`compact: true` 会将所有分支设为紧凑布局，也可以通过回调选择子节点较多的分支。`drag` 是 `draggable` 的别名，同时提供两者时以 `draggable` 为准。紧凑布局中的拖放和节点编辑可能重建图表，操作后应重新查询已渲染的节点元素。

家谱分组数据中的每个成员都使用配置的 `nodeId`，层级与 JSON、UL 数据一样从第 1 层起算。紧凑家谱的子节点按家庭分组排列成网格。两种渲染器都按家庭整组拖放，保留各成员名下的后代，组内每位成员都必须通过配置的拖放权限检查。编辑或删除单个成员不会删除配偶。家谱修改可能重建节点元素。`getHierarchy()` 会保留家谱分组数组，关联节点查询包含同一图表父级下的全部成员。

- [我想构造族谱，家谱，宗谱的关系图 (家谱分组数组)](https://dabeng.github.io/OrgChart/family-tree.html)

我们使用如下的二维数组数据源来构建家谱。“outsider”代表外姓人。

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

- [使用平面记录构建相同的家谱 (parent_id + family_id)](https://dabeng.github.io/OrgChart/family-tree-with-flat-datasource.html)

此示例在每条平面记录中增加 `family_id` 来标识配偶组，`parent_id` 指向承接该组的父辈成员记录。同组成员使用相同的 `parent_id`，根组设为 `null`。页面在创建 OrgChart 前，将这些记录转换为已有的家谱分组数据源。转换仅在 demo 中实现：`family_id` 不是组件的内置数据属性或选项，仅靠 `parent_id` 无法表达配偶关系。

- [我想往族谱里追加一些自定义的标识 (家谱分组数组)](https://dabeng.github.io/OrgChart/familytree-custom-properties.html)

![familytree-custom-properties](http://dabeng.github.io/OrgChart/img/familytree-custom-properties.png)

- [我想通过小地图导航组织结构图](https://dabeng.github.io/OrgChart/minimap.html)

启用 `minimap` 选项即可显示概览导航器。拖动其中的视口可以移动组织结构图，在小地图上滚动鼠标滚轮可以缩放。

### 本地运行orgchart

- 必须安装node.js v6+，因为我们的单元测试是基于jsdom v11。
- 必须安装现代浏览器（忽略IE浏览器）。因为orgchart插件几乎所有的行为和特性都是基于HTML5和CSS3环境下开发与测试的。
- 运行命令 `npm install`来安装必要的依赖。
- 图表样式在 `src/scss/orgchart.scss`，演示页样式在 `src/scss/style.scss`。运行 `npm run build:css` 即可编译、检查并压缩样式。使用者仍可直接加载 `dist/css/orgchart.min.css`，无需安装 Sass。
- 更新[在线演示](https://dabeng.github.io/OrgChart/)时，在开发分支运行 `npm run deploy:demo`。命令先运行单元和集成测试、构建演示资源，再将 `demo/` 的内容发布到 `origin/gh-pages` 的根目录，只在线上存在的旧页面会保留。需要对 `origin` 有推送权限，并在 GitHub Pages 中选择 `gh-pages` 分支的 `/ (root)`。此命令不会发布 npm 版本。
- 运行 `npm start` 启动开发预览，访问 BrowserSync 输出的地址（通常为 http://localhost:3000）。修改 TypeScript 或 Sass 只重新编译对应的演示资源，修改示例则直接刷新浏览器。可通过源码映射在 `src/orgchart.ts` 中打断点。文档缺失或过期时才重新生成。
- 开发预览跳过类型检查、测试、代码检查和压缩。运行 `npm run test:types` 检查类型，`npm test` 运行测试，`npm run build` 执行包含测试的完整生产构建。

### 展开折叠回归测试

运行 `npm run e2e-tests:collapse`，依次执行单元和集成测试、同步示例资源，再验证所有组织图示例在 1200px 和 390px 下的行为。需要安装 Chrome；可通过 `CYPRESS_BROWSER` 选择其他已安装且受 Cypress 支持的浏览器。无需单独启动服务器。这些测试也包含在 `npm test` 和 `npm run e2e-tests` 中。浏览器启动失败或断言失败都会使命令失败。

矩阵从示例目录自动发现 HTML 页面，并与首页链接核对，避免新增示例遗漏测试。按每种布局和初始展开状态选择实际存在的父、子、左右兄弟、垂直和紧凑布局控件。两轮切换覆盖鼠标、Enter 和空格操作、快速重复点击、动画中移出再移入、最终可见性、后代隐藏、箭头类名及控件显隐。真实 CSS 动画在 25% 和 75% 处采样，检查中间透明度、位移和方向，再完成动画并检查清理。现有家谱和深度限制专项测试额外检查连接线几何关系与嵌套分支恢复。

外部头像使用仓库图片，现代测试浏览器不加载过时的 Promise 补丁，地图提供方 API 使用测试替身。OrgChart 渲染和交互逻辑不打桩；这些检查不验证第三方地图瓦片或地图动画。失败截图保存在 `test/cypress/screenshots/demo-collapse.cy.js`。

### 家谱回归测试

运行 `npm run e2e-tests:family-tree`，依次执行单元测试和集成测试、同步示例资源，再运行针对 `demo/family-tree.html` 的独立 Cypress 测试套件。无需单独启动开发服务器。任何家谱测试失败时，该命令都会以失败状态退出。这套测试也包含在现有的 `npm test` 和 `npm run e2e-tests` 命令中。

70 项端到端测试覆盖桌面（1200px）和窄屏（390px）视口：初始成员、头像和父节点图标；夫妻任一方的共享子树控制；左右箭头；祖先链；单配偶状态下的子节点连线；隐藏兄弟家庭后完整恢复夫妻双方；嵌套分支恢复；键盘与焦点行为；快速点击与重复操作；以及动画中间帧的配偶连线透明度和位移同步。头像请求使用仓库中的本地图片，测试等待实际状态变化，而不使用固定延时。截图保存在 `test/cypress/screenshots/family-tree.cy.js` 目录。

## 使用

### 实例化组织结构图
```js
var oc = new OrgChart({
  chartContainer: '#chartContainerId',
  data: datasource
});
```

### 数据源示例
```js
{
  'id': 'rootNode', // 可选属性。将来插件会基于它，创建节点的id，data-parent（当前节点的父节点的id属性）等特性
  'collapsed': true, // 默认初始化时，当前节点处于折叠状态，其子节点不显示
  'className': 'top-level', // 可选属性。将来组件会把它的值追加到节点的CSS 类中
  'nodeTitle': 'name', // 可选属性。插件会以该属性的值为属性，
  // 来检索数据源，然后渲染默认结构样式的节点的上半部分
  'nodeContent': 'title', // 可选属性。插件会以该属性的值为属性，
  // 来检索数据源，然后渲染默认结构样式的节点的下半部分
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
  'otherPro': anyValue // 数据源中可以追加任意其他字段，只要你觉得
  // 在之后的渲染和操作组织结构图时派得上用场
};
```

#### 跨层级多上级汇报

员工可以向多位上级汇报时，传入 `{ nodes, edges }`。每人只写一条节点记录，每条 `{ from, to }` 表示**从上级到直属下属**的一条汇报线，不区分主次。汇报线只用水平和垂直线段，跨层连线也是如此。

```js
const oc = new OrgChart('#chart-container', { data: {
  nodes: [{ id: 'vp', name: '副总' }, { id: 'lead', name: '组长' }, { id: 'analyst', name: '分析师' }],
  edges: [{ from: 'vp', to: 'lead' }, { from: 'vp', to: 'analyst' }, { from: 'lead', to: 'analyst' }]
} });
```

分析师只显示一次，位于组长下方，同时有一条来自副总的跨层连线。收起组长时，分析师仍通过副总可见。只有从所有根节点出发的展开路径都被收起，该员工才隐藏。允许多个根节点和没有汇报关系的员工；拒绝重复 ID、重复连线、找不到端点的连线和循环汇报。ID 字段由 `nodeId` 指定（默认 `id`）；图节点不混用 `children` 或 `parent_id`。

多父图采用自上而下布局，不支持树模式的紧凑/垂直布局、拖拽换上级或同级排序。要修改关系，编辑 `oc.getGraph()` 的返回值，再调用 `oc.init({ data: graph })`。PNG/PDF 导出当前可见图，JSON 保留所有节点和关系。[示例：一名助理向三位不同层级的上级汇报，助理的下属也有两位上级（数据：节点与汇报关系；连线：SVG）](../demo/multi-parent.html)。

**手动移动节点（`graphDraggable`，默认 `false`）。** 图模式开启后可拖动单个卡片，不会换上级；`pan: true` 仍单独控制拖动空白处平移整图。与卡片相连的线，以及被卡片挡住的无关连线，都会在拖动中正交重布线。节点会停在最后一个不重叠且可布线的位置。完成拖动后，节点的 `graphPosition` 保存图内像素坐标 `{ x, y }`，可通过 `getGraph()` 保存和重新加载。如果图的布局变化使已保存的位置无法应用，则显示自动布局。可在[分层布线示例](../demo/layered-layout.html)体验，也可在[关系编辑与布线实验台](../demo/review/relationship-editor.html)选择 **Drag cards and reroute live**，使用撤销、重做和单页 A4 矢量预览。

跨层连线从卡片之间预留的空隙穿过；交叉处的断口表示两条线不相连。点击卡片或用 Tab 聚焦，可突出它的直属上级和下属；按 Esc 恢复全图。收起分支不会挪动其他卡片。

#### 矩阵汇报：为关系标注职责

多父节点是**数据模型**，全图分层是**布局方式**，矩阵汇报是一个**业务场景**。例如，林工的专业发展由工程经理负责，项目交付由项目经理负责。职责属于两人之间的关系，并不是员工卡片本身的属性：

```js
const oc = new OrgChart('#chart', {
  data: { nodes: [{ id: 'eng', name: '工程经理' }, { id: 'pm', name: '项目经理' }, { id: 'lin', name: '林工' }],
    edges: [{ from: 'eng', to: 'lin', kind: 'functional' }, { from: 'pm', to: 'lin', kind: 'project' }] },
  edgeTypes: { functional: { label: '专业发展', lineStyle: 'solid' },
    project: { label: '项目交付', lineStyle: 'dashed' } }
});
oc.getEdges({ to: 'lin' }); // 返回两位主管的汇报关系及其职责类型，包括已折叠的关系。
```

`kind` 可省略，由业务自行命名。未配置的类型使用原名和实线；不含 `kind` 的图保持原样，不显示图例。PNG/PDF 包含图例和线型，`getGraph()` 保存 `kind`。虚线不代表次要上级，不改变排层或折叠。即使职责类型不同，也不能重复传入同一对 `from`、`to`。

#### 快照评审

`OrgChart.compareGraphs(before, after, { nodeId: 'id', nodeTitle: 'name' })` 是静态方法，不需要创建组件，也不需要浏览器 DOM。输入为两份完整的 `{ nodes, edges }`；分别校验 ID、端点、重复边及循环关系。两期之间允许关系反向。数字 ID 与对应字符串视为同一节点；缺少名称时使用 ID。其他业务字段、排列顺序及屏幕坐标不参与比较。

返回的 `nodes` 记录 `{ id, before?, after?, status }`，状态为 `added / removed / renamed / unchanged`。`edges.started / ended / continuing` 返回关系记录；同一对端点的 `kind` 改变时，`edges.changed` 返回 `{ before, after }`，不算作换主管。

[直接体验 Studio 团队评审](../demo/review/snapshots.html#sample)，无需准备文件；也可以在[本地评审页](../demo/review/snapshots.html)载入自己的快照。可打印单团队或全组织清单，或明确选择 **Preview A4 booklet for all nodes** 生成涵盖所有节点的手册。长表续页，同一关系两端使用相同 R 编号并标注对端所在的实际页码。请用 A4 纵向、100% 打印。这是关系索引，不是对画布截图切片。[服务交接示例](../demo/service-coverage.html)可把当前选择的主责、后备互换方案直接打开为手册；若浏览器阻止新标签页，仍可下载两份快照。

#### 带 parent_id 的平面数组

可以直接传入数据库查询得到的一维记录数组，无需额外转换工具：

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

非空数组必须恰好有一个根节点，其 `parent_id` 为 `null` 或省略。ID 字段由 `nodeId` 选项指定，默认为 `id`；同一 ID 的数字和字符串形式可以匹配，数值 `0` 也是有效 ID。父记录不必排在子记录前面，同级节点保留输入顺序。重复 ID、缺失父节点、缺失或无效 ID、循环关系会抛出错误；空数组不渲染节点。

组件会复制每条记录，根据 `parent_id` 生成 `children`，其他字段仍可用于 `nodeTitle`、`nodeContent` 和 `createNode`，不会修改原始记录。内部数据源会归一化为嵌套树；节点编辑、选项更新和 `getHierarchy()` 都使用这棵树，不会同步回写为平面表格。原有二维家谱数组保持兼容。参见[完整示例 (parent_id 平面记录)](../demo/flat-datasource.html)。

**默认键盘操作：** 按 **Tab** 聚焦节点即可显示它的可用控件，再按 **Tab** 移到控件，用 **Enter** 或**空格**展开、收起对应分支。**Shift+Tab** 可反向移动。焦点轮廓标明当前位置，鼠标移出不会移除正由键盘操作的控件。原有的鼠标悬停和触屏选中仍可使用。[键盘导航示例](https://dabeng.github.io/OrgChart/keyboard-navigation.html)额外支持用方向键在卡片间移动，在卡片上直接按 **Enter** 或**空格**展开或收起下属，并让整张图只占一个 Tab 停靠点。

`createNode` 回调执行时没有预建的交互按钮，请通过 `icons` 定制图标，不要查询初始化时的箭头元素。按需加载由 demo 或业务层通过 `createNode` 创建独立请求按钮，并使用事件委托处理请求；请求按钮应使用与内置控件不同的行为选择器。加载后调用 `addAncestors()`、`addChildren()` 或 `addDescendants()` 加入真实节点，不需要关系元数据或新的加载回调选项。`getNodeState()` 只描述已加载的关系，不推断服务端尚未加载的数据。旧的关系属性和关系预处理方法不再支持。

### 数据属性
<table>
  <thead>
    <tr>
      <th>名称</th>
      <th>类型</th>
      <th>描述</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>parent_id</td>
      <td>string / number / null</td>
      <td>仅用于平面数组数据源，指向父记录的 ID，ID 字段由 nodeId 指定，默认为 id。根节点设为 null 或省略此字段。参见<a href="#带-parent_id-的平面数组">带 parent_id 的平面数组</a>。</td>
    </tr>
  </tbody>
</table>

### Canvas 兼容范围

#### 双引擎兼容矩阵

下表按公开类型的成员名归类，重载合并列出。“两者”表示适用的数据模式相同，不保证像素、事件目标或 DOM 结构相同。跨引擎业务代码请使用 ID，不要保存节点元素引用。

| 配置项 | DOM | Canvas |
|---|---|---|
| `renderer`、`chartContainer`、`container`、`data`、`dataFormat`、`chartClass` | 默认引擎 | 需 Leafer 和有高度的容器 |
| `nodeId`、`nodeTitle`、`nodeContent`、`visibleLevel` | 支持 | 支持 |
| `direction`、`verticalLevel`、`compact`、`toggleSiblingsResp` | 树、家族树 | 同左；Graph 仅自上而下，不支持树布局 |
| `pan`、`zoom`、`zoominLimit`、`zoomoutLimit`、`minimap` | 支持 | 支持 |
| `draggable`、`drag`、`sortableSiblings`、`canDrop`、`dropCriteria` | 树的移动与排序 | 同左；回调元素可能是临时卡片 |
| `graphDraggable`、`graphClipboard`、`edgeTypes` | 仅 Graph | 仅 Graph |
| `nodeTemplate`、`createNode`、`nodeStyle`、`icons` | DOM 节点与控件 | 原生或混合卡片，控件复用；原生绘制不解析任意 CSS |
| `canvasTemplateMode`、`canvasAutoSize` | 不适用 | 模板选择与按需测量 |
| `enhancedInteractions` | 默认关闭；开启键盘、框选、长按和拖拽边缘平移 | 同左；原生卡片增加标题级 LOD |
| `history` | 默认关闭，`true` 保留 30 步，或指定正整数 | 同左，普通树复用未改动的分支 |
| `workerLayout` | 同步布局 | 可选的树形后台布局与 Graph 层级坐标计算 |
| `connectorStyle` | 颜色、横线及 Graph 线宽和虚线 | 颜色、宽度、虚线；普通树横排还支持路径类型和圆角 |
| `contextMenu`、`initCompleted` | 支持 | 节点菜单以数据为准；初始化完成不代表异步测量结束 |
| `exportButton`、`exportButtonName`、`exportFilename`、`exportFileextension`、`exportScale` | 支持 | 支持，超大画布限制实际导出比例 |

| 方法或属性 | 适用范围及差异 |
|---|---|
| `chart`、`chartContainer`、`init`、`setOptions`、`destroy` | 两者；`chart` 是渲染根元素，不是每张卡片 |
| `setChartScale`、`resetView`、`centerNode`、`attachMinimap`、`detachMinimap`、`updateMinimap` | 两者；`resetCanvasView` 仅 Canvas |
| `getNodeRef`、`selectNode`、`clearSelection`、`getSelectedNode` | 两者；选择与居中相互独立 |
| `getNodeState`、`getParent`、`getParents`、`getChildren`、`getSiblings`、`getRelatedNodes` | 两者用 ID；Graph 多父关系用 `getParents` |
| `addChildren`、`addDescendants`、`addSiblings`、`removeNodes` | 两者的树及家族树，按 ID；`addDescendants(data, parentId)` 的数据在前 |
| `batch` | 两者；同步回调可嵌套，合并 Canvas 数据编辑布局与 DOM 图刷新；DOM 节点修改和单节点事件仍同步。异常不回滚，回调结束后再读取布局。 |
| `loadChildren`、`cancelLoad` | 两者的普通树和家族树；显式加载，按 ID 去重，支持取消和重试。 |
| `undo()`、`redo()`、`canUndo()`、`canRedo()`、`clearHistory()` | 两者；撤销和重做返回是否成功。同步批次合并为一步，切换渲染器保留记录。 |
| `exportSVG(filename?)`、`exportTiles(options)`、`exportPages(options?)` | 两者；返回 SVG 字符串，或异步返回图块数、PDF 页数。 |
| `searchNodes`、`filterNodes`、`clearFilter` | 两者；文本不区分大小写，匹配 ID、标题、内容，或传入快照谓词。前两者返回命中 ID 数组，后者清除结果。过滤保留祖先路径，不改变数据和折叠状态。 |
| `selectNodes(ids)`、`getSelectedIds()` | 两者；普通树和家庭树批量选择，监听 `multiselectionchange.orgchart` 的 `detail.ids`。Graph 沿用原多选手势。 |
| `addParent`、`addAncestors` | 两种引擎都支持 `addParent` 包裹普通树根、非根节点或单个家庭成员；旧 `addAncestors` 仍为 DOM 操作 |
| `updateNode` | 两者；DOM 成功返回元素，Canvas 返回 `null` |
| `hideChildren`、`showChildren`、`hideParent`、`showParent`、`hideSiblings`、`showSiblings` | 两者；Graph 只切换子代 |
| `getHierarchy`、`getFlatDatasource` | 两者的树及家族树 |
| `getGraph`、`getEdges`、`compareGraphs` | 两者的 Graph；比较为静态方法 |
| `addTextBox`、`getTextBoxes`、`removeTextBox` | 两者均使用真实编辑器 |
| `copySelection`、`cutSelection`、`pasteSelection`、`canPaste`、`deleteSelection` | Graph 剪贴板；Canvas 操作当前选择，不传元素数组 |
| `export`、`exportPNG`、`exportPDF` | 两者；HTML 栅格化需要 html2canvas，PDF 另需 jsPDF |

| 事件 | 适用范围及差异 |
|---|---|
| `init.orgchart`、`selectionchange.orgchart`、`update.orgchart` | 两者；数据读 `detail.data`，Canvas 更新事件的 `detail.node` 为 `null` |
| `show-parent.orgchart`、`hide-parent.orgchart`、`show-children.orgchart`、`hide-children.orgchart`、`show-siblings.orgchart`、`hide-siblings.orgchart` | 两者的关系控件；不要假定调用同名方法必然触发控件事件 |
| `nodedrop.orgchart`、`otherdropped.orgchart` | 两者的树内拖放可取消；外部拖入事件仅 DOM |
| `orgchart:graphdrag`、`orgchart:graphmove`、`orgchart:clipboard`、`orgchart:clipboardblocked` | 两者的 Graph 移动及剪贴板 |
| `orgchart:contextmenu`、`orgchart:contextmenuopen`、`orgchart:contextmenuaction`、`orgchart:contextmenuclose` | 两者的菜单请求、打开、操作与关闭 |
| `export-error.orgchart`、`avatarerror.orgchart` | 两者报告导出失败；原生头像错误仅 Canvas |
| `cardmount.orgchart`、`cardunmount.orgchart` | Canvas HTML 卡片插入后、移除前；`detail.node` 为真实元素，`detail.data` 为浅快照 |

#### 自动测量与回收

在[对照示例](../demo/renderer-switch.html)勾选 **HTML cards**。`canvasAutoSize: true` 通过 `ResizeObserver` 测量已挂载的 HTML 卡片，按已测最大宽高统一预留空间。默认关闭。尺寸只增不减，重建渲染器后重新测量；未进入视口的模板不预先测量。仅靠 CSS 修改简单模板时，使用 `canvasTemplateMode: 'html'`。

固定尺寸和自动测量两种模式都将有焦点的卡片离屏暂留到失焦。失焦、切换引擎、更新或销毁前应持久化草稿。可在容器监听上述挂载和卸载事件来绑定、释放组件资源；临时拖放和导出元素不是视口挂载。

节点显隐、Graph 拖动和右键菜单事件也提供 `event.ref`（非节点目标为 `null`）。`nodedrop.orgchart` 的 `ref`、`parentRef`、`targetRef` 分别指向拖动节点、原父节点和投放目标；缺失的引用为 `null`。原有事件详情和取消规则不变。

两种引擎都可通过 `nodeStyle(data)` 返回 `{ backgroundColor, color, contentColor }`，分别设置卡片背景、标题和正文颜色。使用 `#123456` 等颜色值，省略字段或返回 `undefined` 恢复主题。悬停和选中背景优先。

标题中的 `img.avatar` 可设置 `avatarSize`（正数，最大为行高）和 `avatarRadius`（非负数，`0` 表示方形），单位均为像素。`textAlign` 设置标题和正文对齐方式（`left`、`center`、`right`）。`statusColor` 添加状态点；`badge` 用短文本徽标替代 `span.office`，`badgeColor` 和 `badgeTextColor` 分别设置徽标背景和文字颜色。可在[双引擎示例](../demo/renderer-switch.html)中勾选 **Avatars** 查看。

启用拖拽或同级排序后，`canDrop({ draggedData, parentData, targetData })` 返回布尔值决定是否允许放下。两个回调都接收浅快照，不依赖元素，可能多次执行。原父节点 `parentData` 可能为 `null`。若还配置了 `dropCriteria`，两者都必须允许。

`centerNode(id)` 将可见卡片移到视口中心，不改变缩放或选择。成功返回 `true`，目标隐藏时返回 `false`，不会自动展开；找不到 ID 时抛出 `RangeError`。[跳转到第 100 万个节点](../demo/1000000-nodes-canvas.html)。

`enhancedInteractions: true` 时，Ctrl/⌘ 点击或长按 500 ms 切换树节点选择，Shift 拖框按卡片中心选取（Canvas 缩放至少 0.5）。启用 `pan` 和拖动后，靠近边缘时自动平移。Tab 聚焦图表，上下移动，左右折叠、展开或访问父子节点，Home/End 到首尾，Esc 清除。原生 Canvas 在 0.5 到 0.75 倍之间只画标题，更小时画色块并合并密集叶子。`chart.centerNode(id, 250)` 或 `ref.center(250)` 以毫秒指定动画时长；默认立即定位，尊重减少动态效果设置。搜索结果是快照，编辑后请重新查询。

`await chart.loadChildren(id, (parent, signal) => fetch(url, { signal }).then(r => r.json()))` 将返回的子节点数组追加到指定节点。`parent` 是实时节点引用，同一 ID 的并发调用共享 Promise。`chart.cancelLoad(id)` 返回是否取消了待处理请求；移除父节点、重建图表及销毁也会取消请求。取消以 `AbortError` 拒绝，失败后可重新调用。`chart.batch(() => { ... })` 仅接收同步回调，不要在其中等待加载。

`const ref = chart.getNodeRef(id)` 按图表和 ID 实时查找。`ref.data` 返回新的浅快照，`ref.element` 返回当前挂载的卡片或 `null`。支持 `state(relation?)`、`select()`、`center()`、`update(patch)`、`parents()`、`children()`、`siblings()`，关系查询返回快照数组。切换引擎无需重新获取引用；节点不存在时查找或操作抛出 `RangeError`，重新插入同 ID 后引用恢复可用。`selectionchange.orgchart`、`update.orgchart`、`cardmount.orgchart` 和 `cardunmount.orgchart` 提供 `event.ref`，不改变 `event.detail`；取消选择或无有效 ID 时为 `null`。

普通单根树可用 `selectNode(id)` 按 `nodeId` 选中节点。找不到 ID 时抛出 `RangeError`，原选择不变。`getSelectedNode()` 返回不含 `children`、`level`、`parentId` 的浅快照，未选中时返回 `null`。`clearSelection()` 取消选中。点击或调用这些方法改变选择时，触发冒泡的 `selectionchange.orgchart`。在容器上监听即可通过 `event.detail.previous` 和 `event.detail.data` 读取前后快照或 `null`。切换引擎保留选择，不重复发事件。

普通树的两种引擎共用编辑模型。`updateNode(id, patch)` 成功应用非空补丁时触发一次冒泡的 `update.orgchart` 事件。两种引擎都可通过 `event.detail.data` 读取更新后的记录。`event.detail.node` 在 DOM 模式下是原节点元素，在 Canvas 模式下为 `null`。空补丁不触发事件。

单根树可通过 ID 共用业务代码。`getParent`、`getParents`、`getChildren`、`getSiblings` 和 `getRelatedNodes` 传入 ID 时返回浅拷贝的节点快照，不含 `children`、`level`、`parentId`。DOM 模式传元素仍返回元素。`getNodeState(id, relation)` 判断逻辑可见性，不要求在视口内。

```js
const chart = new OrgChart({
  chartContainer: '#chart-container',
  renderer: 'canvas', // 也可以使用 'dom'
  data: { id: 'team', name: '团队', children: [{ id: 'lead', name: '主管' }] }
});
chart.addParent('team', { id: 'org', name: '总部' });
chart.addChildren('lead', [{ id: 1, name: '小林' }]);
chart.addSiblings(1, [{ id: 2, name: '小周' }], 'after');
console.log(chart.getChildren('lead'));
```

`hideParent` / `showParent`、`hideSiblings` / `showSiblings` 也支持 ID，同级方法可指定 `'left'` 或 `'right'`。Canvas 会缓存最近查询过的路径，首次查找可能遍历整棵树。

`renderer: 'canvas'` 不会自动切回 DOM。使用 `orgchart.css` 和有明确高度的容器。

- **数据和布局**：支持单根嵌套树、`parent_id` 扁平树和 HTML 列表，方向为 `t2b`。支持 `nodeId`、`nodeTitle`、`nodeContent`、`visibleLevel`、`verticalLevel`、`collapsed` 和 `hybrid`。`chartClass` 作用于容器，`icons` 用于悬停控件，卡片不是独立 DOM 元素。
- **数据 API**：`getHierarchy()`、`getHierarchy(true)` 和 `getFlatDatasource()` 包含折叠和视口外的节点，需要有效 ID。读取全量数据会分配与节点数成正比的内存。修改数据后调用 `init({ data })`。
- **视口**：两种引擎都支持 `setChartScale()`、`resetView()`（恢复 100%）和 `resetView(true)`（让当前可见树适应容器），均受缩放上下限约束。Canvas 保留 `resetCanvasView()`。通过 `setOptions()` 调整 `pan`、`zoom`、`zoominLimit`、`zoomoutLimit` 不重建树；更换数据或布局会重新初始化。支持 `initCompleted`、`destroy()`。
- **切换引擎**：单根树调用 `chart.setOptions('renderer', 'canvas')` 或 `chart.setOptions('renderer', 'dom')` 时，保留数据编辑、子级展开折叠、隐藏的祖先和兄弟、选中状态及缩放比例（受新上下限约束）。切换时以可见的选中节点或当前可见的根节点定位。替换数据树、改变 `nodeId` 或 `visibleLevel` 会按新配置初始化。
- **恢复层级**：`showParent(id)` 每次显示一层父级。`showSiblings(id, 'left')` 或 `showSiblings(id, 'right')` 恢复单侧兄弟节点。两种引擎的箭头事件（如 `hide-children.orgchart`）均可通过 `event.detail.data` 读取节点浅快照。
- **导出**：支持 `exportButton`、`exportButtonName`、`exportFilename`、`exportFileextension`、`exportScale` 和 `export()`。原生绘制当前展开的整棵树，不含网格和悬停控件。大图会限制分辨率并简化细节，PDF 仍需 jsPDF。
- **按 ID 操作**：两种引擎都支持 `hideChildren(id)`、`showChildren(id)`、`updateNode(id, patch)` 和 `removeNodes(id)`，传入 `nodeId` 指定的字符串或数字。Canvas 在整棵树中查找，包含隐藏节点，找不到时抛出 `RangeError`。删除根节点会销毁图表。
- **交互**：`toggleSiblingsResp` 分别控制左右兄弟。`draggable` 允许更换父节点，`sortableSiblings` 允许同级排序。两项同时开启时，拖到卡片中间一半区域更换父节点，拖到边缘排序。Canvas 支持指针拖到卡片上，不支持间隙落点或外部 DOM 拖入。
- **布局方向**：两种引擎都支持 `direction` 的四个值：`t2b`、`b2t`、`l2r`、`r2l`。Canvas 在屏幕和导出图片中均保持文字正向。
- **小地图和右键菜单**：`minimap: true` 支持拖动视口框和滚轮缩放，`setOptions('minimap', true)` 不重建树。`contextMenu` 的节点操作可使用 `ctx.data` 和配置的节点 ID。`ctx.node` 在 DOM 下为 `HTMLElement`，在 Canvas 下为 `null`。
- **紧凑布局**：可设置 `compact: true`、提供 `compact(data)` 判断函数，或在分支数据中标记 `compact: true`。紧凑组默认收起，`showChildren(id)` 展开网格，`hideChildren(id)` 收起并重置嵌套组。竖排布局优先。
- **仅使用可信 HTML**，插入外部字段前请转义。默认 `canvasTemplateMode: 'auto'` 原生绘制简单的 `nodeTemplate`：一个 `div.title`、可选的 `div.content` 和 `span.office`，内容为纯文本、HTML 实体或下述头像。其他结构使用真实 HTML。依赖自定义 CSS 时可设为 `'html'` 强制使用 HTML 模板；`'native'` 会拒绝不支持的结构及 `createNode`。模板结果会缓存，请使用纯函数。
- **头像**：可在 `div.title` 内放一个 `<img class="avatar" src="photo.jpg" alt="">`。Canvas 按需加载、按地址缓存，在标题左侧居中裁剪成圆形。跨域图片需允许匿名 CORS。导出比例 ≥ 0.5 时会等待头像加载；加载失败或超过 10 秒会触发 `avatarerror.orgchart`（`event.detail.src` 为图片地址），用占位头像继续导出。在[双引擎示例](../demo/renderer-switch.html)中勾选 **Avatars** 体验。
- **家族树**：每代使用二维分组，例如 `[[{id: 'a'}, {id: 'b', children: [[{id: 'c'}]]}]]`。夫妻只有一份子代列表时从中间连线，查询和导出仍以挂载列表的成员为准。多配偶的子代分别连线。可按 ID 编辑字段、展开或折叠子代。
- **家族树编辑**：`addChildren(id, rows)` 向指定成员追加子代分组。`addSiblings(id, rows, 'before' | 'after')` 在成员所在整组之前或之后插入，省略位置则追加到同级末尾。一维数组中每位成员单独成组。`removeNodes(id)` 删除成员及其名下的子代，保留配偶。更换父母或重组配偶请用 `init({ data })`。
- **家族树显隐**：按 ID 调用 `hideSiblings` / `showSiblings` 只影响其他分组，保留同组配偶。`hideParent` 只保留当前组及其子代，`showParent` 每次恢复一代。Canvas 箭头遵循该规则；旧版 DOM 元素的同级箭头仍可单独切换配偶。
- **家族树拖拽**：拖动任一成员都会移动整组，各自的子代归属不变。开启 `draggable` 后，拖到目标卡片中央可将整组追加到该成员名下；开启 `sortableSiblings` 后，拖到同级卡片边缘可调整分组顺序。同组成员必须全部通过 `canDrop` 检查。每次放置只触发一次 `nodedrop.orgchart`，事件标识实际拖动的成员，调用 `preventDefault()` 可取消整组移动。
- **家族树左右独立显隐**：设置 `toggleSiblingsResp: true` 后，任一配偶的左右箭头都以当前家庭为单位，独立控制两侧的其他家庭。根层分组也支持 `hideSiblings(id, 'left')` 和 `showSiblings(id, 'right')`。
- **家族树布局**：同组配偶保持并排。`compact: true` 将子代家庭排成网格，默认收起，可对持有子代列表的成员调用 `showChildren(id)` 展开。`verticalLevel: 3` 从第三代开始将家庭上下排列，优先于紧凑布局。在[双引擎示例](../demo/renderer-switch.html)中选择 **Family → Family layout** 体验。
- **家族树切换引擎**：保留两侧显隐状态、选中成员、缩放比例和子代展开折叠状态。以可见的选中成员定位，否则以当前顶层的可见成员定位。替换数据、改变 `nodeId` 或 `visibleLevel` 会重置状态。
- 在[对照示例](../demo/renderer-switch.html)勾选 **HTML cards**。`createNode` 使用真实卡片。缩放比例 ≥ 0.5 时，HTML 卡片按视口挂载到固定尺寸的节点位置，离屏回收。回调可能再次运行，请将编辑状态保存到数据中。树的 `dropCriteria` 接收真实卡片（必要时临时创建），但没有完整 DOM 树层级。导出 HTML 卡片需加载 html2canvas，CSS 支持以该库为准。

### 选项
<table>
  <thead>
    <tr>
      <th>名称</th>
      <th>类型</th>
      <th>必填</th>
      <th>默认值</th>
      <th>描述</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>data</td>
      <td>object / array / HTMLUListElement</td>
      <td>是</td>
      <td></td>
      <td>数据源可以是 JSON 树对象、带 parent_id 的平面记录数组、家谱分组数组、多父图 <code>{ nodes, edges }</code> 或 HTML ul 元素。平面数组和 UL 数据会在内部规范化，后续修改选项时仍会保留编辑结果。</td>
    </tr>
    <tr>
      <td>dataFormat</td><td>'auto' / 'tree' / 'graph'</td><td>否</td><td>'auto'</td>
      <td>默认按数据结构识别。旧员工记录碰巧有 nodes 和 edges 自定义字段时可指定 'tree'；指定 'graph' 则要求图数据。该设置在 init 后保留，传 'auto' 恢复自动识别。</td>
    </tr>
    <tr>
      <td>edgeTypes</td><td>对象</td><td>否</td><td></td>
      <td>仅用于图数据。以 kind 为键配置可选的图例文字 label 和线型 lineStyle（'solid' 或 'dashed'）；图例只列出数据中出现的类型。</td>
    </tr>
    <tr>
      <td>renderer</td><td>string</td><td>否</td><td>dom</td>
      <td>设为 <code>canvas</code> 时，在有明确高度的容器中绘制图表。保留 orgchart.css，在 OrgChart 前依次加载 leafer-ui/dist/web.min.js 和 @leafer-in/viewport/dist/viewport.min.js。点击节点选中，使用悬停箭头展开或折叠父级、同级和子级。支持 compact、direction、verticalLevel、visibleLevel、collapsed、pan 和 zoom。调用 <code>resetView(true)</code> 查看当前整棵树，调用 <code>resetView()</code> 重置视图。复杂模板使用 HTML 覆盖层。<a href="../demo/1000000-nodes-canvas.html">百万节点示例</a></td>
    </tr>
    <tr>
      <td>pan</td>
      <td>boolean</td>
      <td>否</td>
      <td>false</td>
      <td>启用本选项，用户可以通过鼠标拖拽组织结构图。</td>
    </tr>
    <tr>
      <td>zoom</td>
      <td>boolean</td>
      <td>否</td>
      <td>false</td>
      <td>启动本选项，用户可以通过鼠标滚轮或触摸板对组织结构图进行缩放。</td>
    </tr>
    <tr>
      <td>minimap</td>
      <td>boolean</td>
      <td>否</td>
      <td>false</td>
      <td>显示小地图导航。拖动视口框可移动图表，在小地图上使用滚轮可缩放；即使 zoom 为 false，小地图自身的滚轮缩放仍然可用。</td>
    </tr>
    <tr>
      <td>zoominLimit</td>
      <td>number</td>
      <td>否</td>
      <td>7</td>
      <td>包含边界的最大缩放比例。缩放步长会限制到此边界。上下限必须为有限正数，且下限不能大于上限。</td>
    </tr>
    <tr>
      <td>zoomoutLimit</td>
      <td>number</td>
      <td>否</td>
      <td>0.5</td>
      <td>包含边界的最小缩放比例，不能大于 zoominLimit。无效的上下限会在替换图表前抛出 RangeError。</td>
    </tr>
    <tr>
      <td>direction</td>
      <td>string</td>
      <td>否</td>
      <td>"t2b"</td>
      <td>该选项用来设置布局方向。"t2b"代表从上到下，是默认值。"b2t"代表从下到上。"l2r"代表从左到右。"r2l"代表从右到左。</td>
    </tr>
    <tr>
      <td>verticalLevel</td>
      <td>integer(>=2)</td>
      <td>否</td>
      <td></td>
      <td>表示组织结构图从哪一层开始，从水平布局节点转变为垂直布局节点。</td>
    </tr>
    <tr>
      <td>toggleSiblingsResp</td>
      <td>boolean</td>
      <td>否</td>
      <td>false</td>
      <td>启动该选项，用户点击了节点的两侧箭头按钮时，会展开/折叠一侧的兄弟节点；默认的行为是用户点击了节点任何一侧的箭头按钮，都会折叠起所有的兄弟节点，不区分左右。</td>
    </tr>
    <tr>
      <td>visibleLevel</td>
      <td>非负整数或布尔值</td>
      <td>否</td>
      <td>999</td>
      <td>指定初始展开深度。true 使用默认深度（999）；false 只显示第一层；0 隐藏所有初始节点。更深的分支可以随后展开。</td>
    </tr>
    <tr>
      <td>nodeTitle</td>
      <td>string</td>
      <td>否</td>
      <td>"name"</td>
      <td>将默认节点结构中的标题部分关联到数据源中的一个属性</td>
    </tr>
    <tr>
      <td>nodeContent</td>
      <td>string</td>
      <td>否</td>
      <td></td>
      <td>将默认节点结构中的内容部分关联到数据源中的一个属性</td>
    </tr>
    <tr>
      <td>nodeId</td>
      <td>string</td>
      <td>no</td>
      <td>"id"</td>
      <td>选取一个数据源中的字段作为组织结构图中的每个节点的唯一标识</td>
    </tr>
    <tr>
      <td>nodeTemplate</td>
      <td>function</td>
      <td>否</td>
      <td></td>
      <td>应该为该选项提供一个节点结构模版生成函数，该函数只接收一个参数，就是涵盖子树渲染的数据源片段。</td>
    </tr>
    <tr>
      <td>contextMenu</td>
      <td>function / false</td>
      <td>否</td>
      <td>关闭</td>
      <td>为画布、节点或图模式连线返回菜单项或已有弹层，详见下方“右键菜单”。</td>
    </tr>
    <tr>
      <td>createNode</td>
      <td>function</td>
      <td>否</td>
      <td></td>
      <td>为该选项提供的函数，会在默认节点结构创建完毕后调用。利用传入的两个参数--"node"和"data"，可以帮助开发者定制或改动现有的节点结构。</td>
    </tr>
    <tr>
      <td>exportButton</td>
      <td>boolean</td>
      <td>否</td>
      <td>false</td>
      <td>启用该选项，插件会追加“导出”按钮到组织结构图的容器DIV里。</td>
    </tr>
    <tr>
      <td>exportButtonName</td>
      <td>string</td>
      <td>否</td>
      <td>"Export"</td>
      <td>导出按钮的名字。</td>
    </tr>
    <tr>
      <td>exportFilename</td>
      <td>string</td>
      <td>否</td>
      <td>"OrgChart"</td>
      <td>导出文件的文件名。</td>
    </tr>
    <tr>
      <td>exportFileextension</td>
      <td>string</td>
      <td>否</td>
      <td>"png"</td>
      <td>导出文件的扩展名。</td>
    </tr>
    <tr>
      <td>exportScale</td>
      <td>number</td>
      <td>否</td>
      <td>2</td>
      <td>PNG 和 PDF 的目标分辨率倍数。非正数或非有限值按 1 处理；超大图表可能使用较低倍率。</td>
    </tr>
    <tr>
      <td>chartClass</td>
      <td>string</td>
      <td>否</td>
      <td>""</td>
      <td>通过指定该选项，来给组织结构图追加自定义的CSSl类名，尤其是在你的组织结构图容器中要承载夺冠chart的时候，这个选项就显得很重要了。</td>
    </tr>
    <tr>
      <td>sortableSiblings</td><td>boolean</td><td>否</td><td>false</td>
      <td>拖动调整同一父节点下的顺序，不换上级，也不拆开配偶。<code>dropCriteria</code> 仍然生效，树形和平面导出都遵循新顺序。参见<a href="../demo/sort-siblings.html">同级排序示例</a>。</td>
    </tr>
    <tr>
      <td>draggable</td>
      <td>boolean</td>
      <td>否</td>
      <td>false</td>
      <td>启用该选项，用户就可以拖放节点的方式改变组织结构图的结构了。**注意：**将当前的某个父节点拖放到其下面的某个子节点里，这样的操作是不允许的。因为如果插件顺从了这样的操作，会产生孤立的子树；本选项在IE浏览器上不可用。</td>
    </tr>
    <tr>
      <td>dropCriteria</td>
      <td>function</td>
      <td>否</td>
      <td></td>
      <td>用户可以通过该选项定制更细致的拖放节点的限制准则。你需要为该选项提供一个返回boolean值的函数，该函数用来判断当拖放操作结束时，是否允许将当前拖拽的节点从拖动区域摘出来插入到松放区域里。该函数接受3个参数--draggedNode, dragZone, dropZone。</td>
    </tr>
    <tr>
      <td>initCompleted</td>
      <td>function</td>
      <td>否</td>
      <td></td>
      <td>组织结构图初始化完成后，该选项指定的回调函数被触发。该函数接受一个参数--"chart", 即初始化后的组织结构图元素。</td>
    </tr>
    <tr>
      <td>icons</td>
      <td>json</td>
      <td>否</td>
      <td></td>
      <td>自定义图标的 CSS 类名。部分图标对象会逐字段与默认值合并，父节点图标使用 icons.parentNode 设置。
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
      <td>布尔值或函数</td>
      <td>否</td>
      <td></td>
      <td>true 会将所有分支设为紧凑布局；接收节点数据的回调可选择额外的紧凑分支。节点数据中显式设置的 compact 属性会保留。在适用的节点上，垂直或混合布局优先。</td>
    </tr>
  </tbody>
</table>

### 方法
使用 `new OrgChart(options)` 创建实例。`chartContainer` 和 `chart` 属性分别提供原生容器元素与已渲染的组织结构图元素。

```js
const oc = new OrgChart({ chartContainer: '#chartContainerId', data: datasource });
```

公开方法见 [API 参考](#api-参考)。节点和图表参数使用原生 `HTMLElement`；`updateNode` 按 ID 查找节点，`getEdges` 按端点 ID 或关系类型筛选汇报线。

#### 数据与生命周期契约
初始化和编辑先复制节点记录及子节点数组，再添加内部布局信息，不修改原始数据。`createNode` 接收实例拥有的数据记录。请通过 `getHierarchy(true)` 或 `getFlatDatasource()` 获取当前编辑结果，不要依赖原始输入对象变化。默认标题和内容按文本渲染；HTML 应放在明确可信或经过净化的 `nodeTemplate` 中。

从 v8 开始，标题字段中的 `<a>` 字符串会原样显示。要保留默认节点布局和控件，请将标题文字存为纯文本，再用 `createNode` 创建链接：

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

链接可以正常跳转，无需自定义点击处理函数。如果 URL 来自不可信的数据，请先验证再赋给 `href`。

紧凑和家谱编辑尽可能只更新受影响分支，并保留选中、键盘焦点、展开和视口位置。重建分支中的节点可能被替换，应重新查询这些元素；子树更新不会替换无关分支。替换根数据或修改配置仍会重建图表。移除图表容器前调用 `destroy()`，释放全局监听器、Observer、待完成动画、拖拽预览和生成的控件。删除树根节点使用相同清理流程。

默认情况下，根节点、其他父节点和叶节点都是白底。可在 `.orgchart` 上设置 `--oc-node-background` 统一调整底色，也可以用 `--oc-root-background` 和 `--oc-branch-background` 单独指定根节点和分支的底色。`--oc-line-color` 同时控制树和图的连线，`--oc-node-shadow` 和 `--oc-node-active-shadow` 控制常态与高亮阴影，`--oc-control-color` 和 `--oc-control-hover-color` 控制交互按钮的配色。

所有示例默认使用 **green**。在示例标题栏右上角的 **Theme** 菜单中可切换到 **red** 或 **blue**，不用重新加载图表。四个方向的箭头和展开／折叠按钮默认使用浅主题色，只有指针停留的按钮会变深。主题只改变配色，不改变布局，也不覆盖示例显式指定的部门颜色或自定义模板。

悬停或键盘聚焦时，卡片使用浅主题色（`--oc-hover-color`）。按下和选中使用稍浓的主题色（`--oc-selected-color`），选中后移开鼠标仍保持。文字保持深色，不加边框；键盘焦点保留独立轮廓。

OrgChart 默认在**四周各预留三格（60 CSS 像素）**，从卡片量到网格纸边缘，不含容器外的白边。四个方向的树和关系图均使用此规则。支持 `calc-size()` 和 `round()` 的浏览器还会把画布向上取整到完整方格。[本地数据示例](../demo/local-datasource.html)另外固定了全部展开时的画布尺寸，折叠节点或缩小窗口不会让画布缩小。

节点卡片默认使用直角，标题和正文各为 130 × 20 CSS 像素。阴影贴着可见卡片，不包含外侧为箭头和连线预留的透明空间。可用 `--oc-node-divider-color` 调整两行之间的细线；设为 `transparent` 即可隐藏。

`--oc-node-width` 和 `--oc-row-height` 控制卡片尺寸。`--oc-duration` 控制分支过渡；减少动态效果偏好会关闭过渡，且不会阻塞状态清理。导航和 Observer 引起的小地图刷新按帧合并；公开 `updateMinimap()` 仍同步执行。

独立脚本内部按生命周期、小地图、视口、数据查询、可见性、拖拽、渲染编辑和导出划分职责模块。这些内部模块不是新增公开 API；加载和发布仍使用一个脚本和一个样式表。

#### API 参考
| 调用 | 参数 | 返回值与调用行为 |
| --- | --- | --- |
| `oc.init(options)` | 部分选项对象；传入 `data` 可替换数据源。 | 重新构建图表并返回 `oc`。 |
| `oc.destroy()` | 无。 | 释放图表资源和生成控件，恢复接管的容器样式，将 `chart` 设为 `null`，返回 `oc`；可重复调用。 |
| `oc.setOptions(options)`<br>`oc.setOptions(name, value)` | 部分选项对象，或选项名称及对应值。 | 原地更新导航与导出设置；数据、布局或节点渲染设置会重建图表；返回 `oc`。 |
| `oc.attachMinimap()`<br>`oc.detachMinimap()`<br>`oc.updateMinimap(forceRefresh)` | `forceRefresh` 可选；传入 `true` 会重绘节点预览。 | 创建、移除或刷新小地图。常规启用应使用 `setOptions('minimap', value)`。 |
| `oc.addAncestors(data, parentId)` | 祖先数据，以及接收原根节点的祖先节点 id。 | 插入祖先层级；无返回值。 |
| `oc.addDescendants(data, parent)` | 后代数据数组和父节点 ID，DOM 也可传父 `.node`。 | 追加后代层级；无返回值。 |
| `oc.addParent(target, data)` | 节点 ID 或 DOM 节点元素，以及新父节点数据。 | 在原位置用新父节点包裹目标节点，不移动其兄弟或配偶；无返回值。 |
| `oc.setOptions('sortableSiblings', enabled)` | 布尔值，默认 `false`，独立于 `draggable`。 | 拖到插入线可调整同一上级下的顺序，子树随节点移动。若同时开启 `draggable`，拖到高亮的节点中央则是换上级。[同级拖拽排序示例](https://dabeng.github.io/OrgChart/sort-siblings.html) |
| `oc.addSiblings(node, data, position?)` | 已渲染的参照节点、同级节点数据、可选的 `'before'` 或 `'after'`。 | 按传入顺序整批插入，无需启用拖拽。省略 `position` 保持原行为，无返回值。[指定位置插入示例](https://dabeng.github.io/OrgChart/insert-siblings.html) |
| `oc.addChildren(node, data)` | 已渲染的父节点和子节点数据数组。 | 新增子节点，无返回值。 |
| `oc.removeNodes(node)` | 节点 ID 或 DOM 元素。 | 删除该节点及其后代；无返回值。 |
| `oc.updateNode(id, patch)` | 节点 ID（字符串或数字）及要修改的字段。 | DOM 返回原元素，找不到时返回 `null`；Canvas 成功返回 `null`，找不到时抛出 `RangeError`。 |
| `oc.getHierarchy(includeNodeData)` | 可选布尔值，默认 `false`。 | 树数据返回层级对象，家谱数据返回分组数组；图表或必要节点 id 不可用时返回错误字符串。 |
| `oc.getFlatDatasource()` | 无。 | 返回包含节点数据和当前 parent_id 的平面记录数组，根节点为 null；家谱分组额外生成 family_id。错误返回与 getHierarchy() 一致。 |
| `oc.getGraph()` | 仅限图数据源。 | 按输入顺序返回 `{ nodes, edges }`，包括隐藏的员工和汇报线。图模式下 `getHierarchy()` 和 `getFlatDatasource()` 返回错误字符串，不会静默丢弃关系。 |
| `oc.getEdges(filter?)` | 仅限图数据源。可传 `{ from?, to?, kind? }`；ID 按图端点规则匹配。 | 按输入顺序返回同时满足所有条件的关系记录副本，包含已隐藏的关系。省略筛选返回全部；对树数据调用会抛错。 |
| `oc.getParents(node)` | 已渲染的节点。 | 返回全部直属上级的节点元素，包括当前隐藏的上级。没有上级或有多位上级时，`getParent(node)` 返回 `null`。 |
| `oc.getNodeState(node, relation)` | 已渲染 `.node`；`relation` 为 `parent`、`children` 或 `siblings`。 | 返回 `{ exist, visible }`。 |
| `oc.getParent(node)` | 已渲染 `.node`。 | 返回父 `.node`，不存在时返回 `null`。 |
| `oc.getChildren(node)`<br>`oc.getSiblings(node)` | 已渲染 `.node`。 | 返回直接子节点或兄弟节点 `.node` 元素数组。 |
| `oc.getRelatedNodes(node, relation)` | 已渲染 `.node`；`relation` 为 `parent`、`children` 或 `siblings`。 | 通用关联查询；parent 返回节点或 `null`，其他关系返回数组。 |
| `oc.hideParent(node)` / `oc.showParent(node)`<br>`oc.hideChildren(node)` / `oc.showChildren(node)` | 已渲染 `.node`；子级方法在两种引擎中也接受 ID。 | 隐藏或显示关联分支；无返回值。 |
| `oc.hideSiblings(node, direction)`<br>`oc.showSiblings(node, direction)` | 已渲染 `.node`；可选 `direction` 为 `left` 或 `right`。 | 隐藏或显示指定一侧的兄弟节点；省略方向时处理全部兄弟节点；无返回值。 |
| `oc.setChartScale(chart, multiplier, zoomAnchor)` | 通常传入 `oc.chart`；正数的相对缩放倍数；可选浏览器视口坐标 `{ x: event.clientX, y: event.clientY }`，单位为 CSS 像素。 | 两种引擎都在缩放范围内固定锚点。无需减去容器偏移或根据布局方向旋转坐标。 |
| `oc.export(filename, extension)` | 可选文件名和 `png` 或 `pdf` 扩展名。 | 返回 Promise，下载后完成并提供渲染 canvas；不可用或忙碌时返回 `false`。错误使 Promise 拒绝，并触发带 `detail.error` 的 `export-error.orgchart`；成功和失败都会清理遮罩。需要 html2canvas；PDF 还需要 jsPDF。 |
| `oc.exportPNG(canvas, filename)`<br>`oc.exportPDF(canvas, filename, exportScale)` | 已准备的 canvas、文件名；PDF 缩放默认 `1`。 | 将传入 canvas 直接下载为 PNG 或 PDF；通常应调用 `export()`。 |

#### init(newOptions)
当你想基于新的options或数据源刷新组织结构图时，这个方法就派上用场了。

#### setOptions(options) / setOptions(name, value)
无需重新构建图表即可更新 `pan`、`zoom`、`minimap`、缩放上下限，以及导出的分辨率倍数、文件名和扩展名。其他选项会重建图表。可传入部分选项对象，或选项名称及对应值。后续 `init()` 调用会保留这些变更，图标默认值逐字段合并。重建后应重新查询节点元素。

#### attachMinimap() / detachMinimap()
创建或移除当前图表的小地图覆盖层。通常应使用 `setOptions('minimap', true|false)`，以保证选项状态和覆盖层保持同步。

#### updateMinimap(forceRefresh)
在修改图表变换或布局后重新计算小地图视口。传入 `true` 会重绘小地图中的节点预览。

#### addAncestors(data, parentId)
为当前的组织结构图增加祖先节点，可以不止一个层级。
<table>
  <thead>
    <tr>
      <th>名称</th>
      <th>类型</th>
      <th>必填</th>
      <th>默认值</th>
      <th>描述</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>data</td>
      <td>json</td>
      <td>是</td>
      <td></td>
      <td>用于构造祖先节点的数据源</td>
    </tr>
    <tr>
      <td>parentId</td>
      <td>string</td>
      <td>yes</td>
      <td></td>
      <td>将当前的组织结构图追加到某一个祖先节点里，该节点的id</td>
    </tr>
  </tbody>
</table>

#### addDescendants(data, parent)
为指定的父节点增加后代节点。
<table>
  <thead>
    <tr>
      <th>名称</th>
      <th>类型</th>
      <th>必填</th>
      <th>默认值</th>
      <th>描述</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>data</td>
      <td>array</td>
      <td>yes</td>
      <td></td>
      <td>用于构造后代节点的数据源</td>
    </tr>
    <tr>
      <td>parent</td>
      <td>HTMLElement</td>
      <td>yes</td>
      <td></td>
      <td>后代节点要追加到的父节点对象</td>
    </tr>
  </tbody>
</table>

#### addParent(currentRoot, data)
为当前的组织结构图增加父节点。
<table>
  <thead>
    <tr>
      <th>名称</th>
      <th>类型</th>
      <th>必填</th>
      <th>默认值</th>
      <th>描述</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>currentRoot</td>
      <td>HTMLElement</td>
      <td>是</td>
      <td></td>
      <td>当前组织结构图的根节点，新父节点会包裹这个根节点</td>
    </tr>
    <tr>
      <td>data</td>
      <td>json object</td>
      <td>是</td>
      <td></td>
      <td>构造根节点的数据源</td>
    </tr>
  </tbody>
</table>

#### addSiblings(node, data, position?)

`oc.addSiblings(anchor, [x, y], 'after')` 的结果是 `anchor, x, y`；传 `'before'` 则是 `x, y, anchor`。这里的前后指数据顺序，不是屏幕左右。不传第三个参数就保持原行为。指定位置时，参照节点必须属于一个同级列表，不能是单根树的根节点；家谱按整个家庭分组前插或后插。

`getHierarchy(true)` 和 `getFlatDatasource()` 都会反映插入后的顺序。[试试在同一个节点前后批量插入](../demo/insert-siblings.html)。
<table>
  <thead>
    <tr>
    <th>名称</th>
    <th>类型</th>
    <th>必填</th>
    <th>默认值</th>
    <th>描述</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>node</td>
      <td>HTMLElement</td>
      <td>是</td>
      <td></td>
      <td>基于该节点增加其兄弟节点</td>
    </tr>
    <tr>
      <td>data</td>
      <td>array</td>
      <td>是</td>
      <td></td>
      <td>用于构造兄弟节点的数据源</td>
    </tr>
    <tr>
      <td>position</td><td><code>'before'</code> 或 <code>'after'</code></td><td>否</td><td>省略</td>
      <td>紧挨参照节点之前或之后插入，按数据顺序判断，不受图表方向影响。</td>
    </tr>
  </tbody>
</table>

#### addChildren(node, data)
为指定的节点增加孩子节点。
<table>
  <thead>
    <tr>
      <th>名称</th>
      <th>类型</th>
      <th>必填</th>
      <th>默认值</th>
      <th>描述</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>node</td>
      <td>HTMLElement</td>
      <td>是</td>
      <td></td>
      <td>基于该节点增加其孩子节点</td>
    </tr>
    <tr>
      <td>data</td>
      <td>array</td>
      <td>是</td>
      <td></td>
      <td>构造孩子节点的数据源</td>
    </tr>
  </tbody>
</table>

#### removeNodes(node)
删除指定的节点及其后代节点。
<table>
  <thead>
    <tr>
      <th>名称</th>
      <th>类型</th>
      <th>必填</th>
      <th>默认值</th>
      <th>描述</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>node</td>
      <td>HTMLElement</td>
      <td>是</td>
      <td></td>
      <td>待删除的节点。</td>
    </tr>
  </tbody>
</table>

#### updateNode(id, patch)

只传要修改的字段。更新按字段浅合并，未传的字段保持不变。修改后仍是同一个节点，其他分支不会重建，已展开或折叠的分支也保持原状。

```js
// 设置 nodeContent: 'title' 后，图中显示姓名和职务，备注只保存在数据中。
oc.updateNode('lead', { name: '小林', title: '高级工程师', note: '团队导师' });
const json = JSON.stringify(oc.getHierarchy(true)); // 保存更新后的树
const rows = oc.getFlatDatasource();                // 或保存平面记录
```

ID 取 `nodeId` 配置指定的字段值。DOM 成功时返回原节点元素，找不到时返回 `null`；Canvas 成功时返回 `null`，找不到时抛出 `RangeError`。ID 或补丁无效，或补丁包含标识、结构或布局字段（如 `children`、`parent_id`、`collapsed`）时，会抛出 `TypeError`，不会应用其他字段。

默认标题和内容按纯文本显示。使用 `nodeTemplate` 时，只重新渲染该节点的模板。`createNode` 不会重复执行；如需同步自定义控件，可监听冒泡的 `update.orgchart` 事件，从 `event.detail.node` 和 `event.detail.data` 取得节点及新数据。使用 `contenteditable` 时，请在保存时显式调用 `updateNode`，图表不会从自定义 HTML 猜测要写回的字段。[查看示例](../demo/update-node.html)。

#### getHierarchy()
这个方法被设计用来提供组织结构图的层次结构关系。举个例子，当你采取某种手段对当前的组织结构图的结构进行了改动后，可以调用本方法获得最新的结构，并将其保存到后台。

<table>
  <tr>
    <th>名称</th>
    <th>类型</th>
    <th>必填</th>
    <th>默认值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>includeNodeData</td>
    <td>Boolean</td>
    <td>否</td>
    <td>false</td>
    <td>如果传入的该参数为true，那么导出的层次结构对象中就加入nodeData数据。</td>
  </tr>
</table>

#### getFlatDatasource()
按深度优先顺序返回全部已加载节点的平面数组快照，包括已折叠或隐藏的后代。节点字段与 `getHierarchy(true)` 相同，根据配置的 `nodeId` 重新计算 `parent_id`，并移除 `children`、`level` 和内部字段 `parentId`。根记录的 `parent_id` 为 `null`，导出不会修改图表数据。图表、节点或必要 ID 缺失时，返回与 `getHierarchy()` 相同的错误字符串。

```js
const records = oc.getFlatDatasource();
```

普通树的返回数组可以直接作为 `data` 重新渲染。家谱数据会额外生成同组共享的 `family_id`，例如 `family-1`；它们描述本次导出的分组，会替换原有 `family_id`，不是持久化的家庭标识。重建家谱时应使用[平面家谱示例 (parent_id + family_id)](../demo/family-tree-with-flat-datasource.html)中的转换代码，而不是把记录直接作为单根平面数据源传入。参见 [getFlatDatasource 示例 (嵌套 UL)](../demo/get-flat-datasource.html)，查看节点移动后的重复导出。

#### hideParent(node)
隐藏指定节点的父节点。当然其兄弟节点及祖先节点也一并隐藏了。
<table>
  <tr>
    <th>名称</th>
    <th>类型</th>
    <th>必填</th>
    <th>默认值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>Yes</td>
    <td>None</td>
    <td>指定节点元素。</td>
  </tr>
</table>

#### showParent(node)
显示指定节点的父节点。但不包括更上一层的祖先节点。

<table>
  <tr>
    <th>名称</th>
    <th>类型</th>
    <th>必填</th>
    <th>默认值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>是</td>
    <td></td>
    <td>指定节点元素。</td>
  </tr>
</table>

#### hideChildren(node)
隐藏指定节点的孩子节点。当然这其中包含了所有的后代节点。

<table>
  <tr>
    <th>名称</th>
    <th>类型</th>
    <th>必填</th>
    <th>默认值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>是</td>
    <td></td>
    <td>指定节点元素。</td>
  </tr>
</table>

#### showChildren(node)
显示指定节点的孩子节点。默认只显示紧邻的下一个层级，并不包括所有的后代节点。

<table>
  <tr>
    <th>名称</th>
    <th>类型</th>
    <th>必填</th>
    <th>默认值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>是</td>
    <td></td>
    <td>指定节点元素。</td>
  </tr>
</table>

#### hideSiblings(node, direction)
隐藏指定节点的兄弟节点。

<table>
  <tr>
    <th>名称</th>
    <th>类型</th>
    <th>必填</th>
    <th>默认值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>是</td>
    <td></td>
    <td>指定节点元素。</td>
  </tr>
  <tr>
    <td>direction</td>
    <td>string</td>
    <td>否</td>
    <td></td>
    <td>可供选择的值有"left"和"rigth". 如果指定某一侧，就只隐藏某一侧的兄弟节点。如果不提供该参数，就隐藏所有的兄弟节点</td>
  </tr>
</table>

#### showSiblings(node, direction)
显示指定节点的兄弟节点。

<table>
  <tr>
    <th>名称</th>
    <th>类型</th>
    <th>必填</th>
    <th>默认值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>是</td>
    <td></td>
    <td>指定节点元素。</td>
  </tr>
  <tr>
    <td>direction</td>
    <td>string</td>
    <td>否</td>
    <td></td>
    <td>可供选择的值有"left"和"rigth". 如果指定某一侧，就只显示某一侧的兄弟节点。如果不提供该参数，就显示所有的兄弟节点</td>
  </tr>
</table>

#### getNodeState(node, relation)
该方法帮你了解指定节点的相关节点的显示状况。

<table>
  <tr>
    <th>名称</th>
    <th>类型</th>
    <th>必填</th>
    <th>默认值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>是</td>
    <td></td>
    <td>指定节点元素。</td>
  </tr>
  <tr>
    <td>relation</td>
    <td>String</td>
    <td>是</td>
    <td></td>
    <td>可选的值有--"parent", "children" 和 "siblings"。 指定明确的关系，然后本方法返回给你相关节点的显示状态。</td>
  </tr>
</table>

本方法的返回对象的结构如下:
```js
{
  "exist": true|false, // 标识你想了解的父节点，孩子节点，兄弟节点是否存在
  "visible":true|false, // 标识相关节点当前是否可见
}
```
#### getRelatedNodes(node, relation)
获得指定节点的关联节点。

<table>
  <tr>
    <th>名称</th>
    <th>类型</th>
    <th>必填</th>
    <th>默认值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>node</td>
    <td>HTMLElement</td>
    <td>是</td>
    <td></td>
    <td>指定节点元素。</td>
  </tr>
  <tr>
    <td>relation</td>
    <td>String</td>
    <td>是</td>
    <td></td>
    <td>可选的值有--"parent", "children" 和 "siblings"。用来指定具体的关系。</td>
  </tr>
</table>

#### getParent(node)
返回指定节点的父节点；如果不存在父节点，则返回 `null`。

#### getChildren(node)
返回指定节点的直接子节点数组。返回值中的每一项都是原生 `HTMLElement`。

#### getSiblings(node)
返回指定节点的兄弟节点数组。返回值中的每一项都是原生 `HTMLElement`。

#### setChartScale(chart, newScale, zoomAnchor)
用这个方法可以帮你为指定的组织结构图设置新的scale系数。

`zoomAnchor` 为可选参数，格式为视口坐标 `{ x, y }`。提供该参数后，缩放时会固定该坐标点。

<table>
  <tr>
    <th>名称</th>
    <th>类型</th>
    <th>必填</th>
    <th>默认值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>chart</td>
    <td>HTMLElement</td>
    <td>是</td>
    <td>None</td>
    <td>组织结构图容器中的某一个图。</td>
  </tr>
  <tr>
    <td>newScale</td>
    <td>Float</td>
    <td>是</td>
    <td>None</td>
    <td>用于缩放组织结构图的缩放系数。</td>
  </tr>
</table>

#### export(exportFilename, exportFileextension)
将当前的组织结构图导出为png图片或pdf文档。

<table>
  <tr>
    <th>名称</th>
    <th>类型</th>
    <th>必填</th>
    <th>默认值</th>
    <th>描述</th>
  </tr>
  <tr>
    <td>exportFilename</td>
    <td>String</td>
    <td>否</td>
    <td>'OrgChart'</td>
    <td>导出文件的文件名。</td>
  </tr>
  <tr>
    <td>exportFileextension</td>
    <td>String</td>
    <td>否</td>
    <td>'png'</td>
    <td>导出文件的扩展名</td>
  </tr>
</table>

导出仍是一张 PNG 或单页 PDF。若按目标倍率渲染后任一边超过 16,384 像素，或总面积超过 16,777,216 像素，图表会在创建画布前等比缩小。这样能保留完整布局，但超大图中的小字清晰度会降低。是否缩小取决于尺寸，而不是节点数。PDF 通常保留图表的逻辑尺寸；超过 jsPDF 的页面上限时，页面和图片会一起等比缩小，避免裁掉末端节点。

如果浏览器无法编码画布，不会触发下载；导出 Promise 会被拒绝，图表会触发 `export-error.orgchart`，可从 `event.detail.error` 读取原因。[导出示例](../demo/export-chart.html)可切换超宽图和 721 节点的窄图。

#### exportPNG(canvas, exportFilename)
将准备好的 canvas 导出为 PNG 下载。当应用自行提供 canvas 时可直接调用；大多数场景应使用 `export()`。

#### exportPDF(canvas, exportFilename, exportScale)
将准备好的 canvas 导出为 PDF 下载。`exportScale` 是 canvas 的渲染缩放比例，用于保持 PDF 的逻辑尺寸；大多数场景应使用 `export()`。

### 文本框

树图和关系图都内置纯文本备注，无需加载 SVG 搭建示例。坐标相对图表左上角，位置和尺寸单位为 CSS 像素。默认尺寸为 192 × 64，省略 `text` 可直接输入。

```js
const box = chart.addTextBox({ x: 12, y: 8, width: 160, height: 48, text: '草稿' });
const notes = chart.getTextBoxes();
chart.removeTextBox(box);
```

`init()` 保留文本框，`destroy()` 清除文本框。请将 `getTextBoxes()` 的结果与组织数据分开保存，恢复时逐条调用 `addTextBox()`。空白文本框失焦后移除。

### SVG 剪贴板

在图模式下设置 `graphClipboard: true`，无需加载搭建示例即可使用内置多选和剪贴板。`graphDraggable: true` 时默认开启，可用 `graphClipboard: false` 关闭。按住 Ctrl 或 ⌘ 点选节点和文本框可加入或移出选区。Ctrl/⌘ + C、X、V 分别在当前图表内复制、剪切、粘贴。编辑文字时保留系统快捷键。

`copySelection()` 和 `cutSelection()` 默认操作当前选区，也可传入元素数组。用 `canPaste()` 检查后调用 `pasteSelection()`，或用 `pasteSelection({ x, y })` 指定整组选区的左上角位置。复制可反复粘贴，每次生成新节点 ID。剪切立即移除相连的线和标注，只能粘贴一次。可监听 `orgchart:clipboard`（`detail.action`、`detail.count`）及放置失败时的 `orgchart:clipboardblocked`。粘贴失败会保留剪贴板内容。

### 右键菜单

在 SVG 搭建示例中，右键点击画布空白处，选择 **Add text box** 添加文本节点。可单击或框选，拖动框体移动，拖动右下角调整大小。双击或按 Enter 编辑，按 Esc 结束编辑，选中后按 Delete 删除。文本节点始终位于普通节点和连线下方，不能连线。

[SVG 搭建示例](../demo/build-svg-chart.html) 使用 `contextMenu` 在画布右键位置添加节点或整理布局，在节点上剪切、复制或删除，在空白处粘贴节点，在连线或标注上选中起点或终点节点，或删除连线及其全部标注。组件负责定位、按 Esc 或点击外部关闭，并在 `init()` 或 `destroy()` 时清理菜单。

```js
chart.setOptions({
  contextMenu(ctx) {
    if (ctx.type === 'node') return [
      { label: '聚焦节点', disabled: !ctx.node, action: () => ctx.node?.focus() }
    ];
    if (ctx.type === 'edge') return document.getElementById('line-actions');
    return null; // 空白处保留浏览器菜单
  }
});
```

`ctx.target` 是命中元素，`ctx.originalEvent` 提供视口坐标。`canvas` 表示空白；`node` 提供节点元素 `node` 和不含子节点的浅拷贝 `data`；`edge` 提供连线浅拷贝 `edge`（仅图模式）；`textBox` 提供 `textBox` 和 `editor`；`control` 表示其他交互控件或图例。请显式判断 `ctx.type`，不处理的目标返回 `null`。图内自定义热区或标注可用 `data-oc-from` 和 `data-oc-to` 关联已有连线。

- 返回 `{ label, action(ctx, click), disabled?, keepOpen? }` 数组、新建的 HTML 元素（关闭时自动移除），或已挂载且带 `popover="auto"` 的元素。
- 返回 `false` 可禁止组件菜单和原生菜单，适合直接打开自己的对话框。返回 `null` 或 `[]` 保留原生菜单。配置 `contextMenu: false` 则禁用功能。浏览器不支持 Popover API 时仍可执行回调，但无法显示内置菜单。
- 只替换某一类右键行为时，在事件监听器内同步调用 `detail.respondWith(result)`，即可跳过原回调，不影响其他目标。例如在 SVG 搭建示例中：

```js
document.querySelector('#workspace').addEventListener('orgchart:contextmenu', ({ detail }) => {
  if (detail.type !== 'edge') return;
  detail.respondWith([{ label: '查看连线', action: () => console.log(detail.edge) }]);
});
```

### 事件

OrgChart 会派发可冒泡的原生 `CustomEvent`。请使用 `addEventListener` 订阅，事件参数位于 `event.detail`。

启用 `contextMenu` 后，图表在回调前派发 `orgchart:contextmenu`。在该自定义事件上调用 `preventDefault()` 可取消组件菜单。`orgchart:contextmenuopen` 和 `orgchart:contextmenuclose` 提供 `detail.menu`。点击内置菜单项会派发 `orgchart:contextmenuaction`，提供 `menu`、`item` 和点击事件 `event`。取消该事件可阻止操作并保持菜单打开；否则默认先关闭再执行操作，设置 `keepOpen: true` 可保持打开。

```js
oc.chart.addEventListener('nodedrop.orgchart', function (event) {
  const { draggedNode, dragZone, dropZone } = event.detail;
});
```

<table>
  <thead>
    <tr>
    <th>类型</th>
    <th>附带参数</th>
    <th>描述</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>nodedrop.orgchart</td>
      <td>普通树的 <code>event.detail</code> 包含被拖节点、原父节点和目标节点的浅快照 <code>draggedData</code>、<code>parentData</code>（可能为空）、<code>targetData</code>。只有 DOM 提供 draggedNode、dragZone、dropZone 元素。仅同级排序时包含 <code>position</code>，值为 <code>'before'</code> 或 <code>'after'</code>。两种引擎都可调用 <code>event.preventDefault()</code> 取消拖放。</td>
      <td>在节点移动前于图表元素上触发。调用 <code>event.preventDefault()</code> 可取消本次拖放。</td>
    </tr>
    <tr>
      <td>otherdropped.orgchart</td>
      <td><code>event.detail</code>: draggedItem, dropZone</td>
      <td>非 OrgChart 的可拖放项被放到节点上时，于图表元素上触发。</td>
    </tr>
    <tr>
      <td>init.orgchart</td>
      <td>无；<code>event.target</code> 为图表元素</td>
      <td>图表渲染完成后触发。</td>
    </tr>
    <tr>
      <td>show-[relation].orgchart</td>
      <td></td>
      <td>关联节点显示时在该节点上触发；<code>relation</code> 为 parent、children 或 siblings。</td>
    </tr>
    <tr>
      <td>hide-[relation].orgchart</td>
      <td></td>
      <td>关联节点隐藏时在该节点上触发；<code>relation</code> 为 parent、children 或 siblings。</td>
    </tr>
  </tbody>
</table>

### Tips
#### 默认的展开/折叠节点功能虽然很好，但是我想禁掉它，咋办？
关于这个需求的展开讨论可以看这个[问题](https://github.com/dabeng/OrgChart/issues/25)。感谢[der-robert](https://github.com/der-robert)和[ActiveScottShaw](https://github.com/ActiveScottShaw)的非常有建设性的讨论:blush:

我们提供了一个CSS类"noncollapsable"，可以方便地完成这件事。
```js
oc.chart.classList.add('noncollapsable'); // 禁掉展开/折叠

oc.chart.classList.remove('noncollapsable'); // 开启展开/折叠
```

#### 为啥根节点消失了，看不到了？
比如说我渲染了一个非常庞大的组织结构图，同时我启用了“平移”特性，这时如果我隐藏掉某个节点的大量的后代节点，可能会导致上层的一些节点在当前可视区域内消失。
跟多的细节，可以参考这个[问题](https://github.com/dabeng/OrgChart/issues/85)的讨论。感谢[manuel-84](https://github.com/manuel-84) 的问题抛出 :blush:

## 浏览器兼容性检查
- Chrome 19+
- Firefox 4+
- Safari 6+
- Opera 15+
- IE 10+
