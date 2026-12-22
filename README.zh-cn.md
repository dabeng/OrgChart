# OrgChart

## [Docs](https://dabeng.github.io/OrgChart/docs/zh-cn/)

## [Demos](https://dabeng.github.io/OrgChart/)

## 能做什么

OrgChart 是用于构建、浏览和维护组织架构、家谱及其他层级关系的浏览器组件。它覆盖从加载记录、编辑树图、追踪关系到分享结果的完整流程。

### 表达结构

- **绘制经典层级树。** 用[嵌套树形数据](https://dabeng.github.io/OrgChart/local-datasource.html)、[带上级 ID 的平面记录](https://dabeng.github.io/OrgChart/flat-datasource.html)或[已有 HTML 列表](https://dabeng.github.io/OrgChart/ul-datasource.html)，呈现部门、岗位以及其他父子层级。
- **绘制多代家谱。** [让配偶并列成组](https://dabeng.github.io/OrgChart/family-tree.html)，把后代分支连接到家庭组下。示例展示了如何[把平面家族记录组装成家谱](https://dabeng.github.io/OrgChart/family-tree-with-flat-datasource.html)，以及如何[自定义亲属称谓、收养和前配偶标记](https://dabeng.github.io/OrgChart/familytree-custom-properties.html)。
- **绘制矩阵汇报图，不必复制人员。** v9.0.0 引入的分层关系图可呈现[不同层级的多个主管](https://dabeng.github.io/OrgChart/layered-layout.html)以及[区域与职能双线汇报](https://dabeng.github.io/OrgChart/global-reporting.html)。用实线、虚线及图例区分[服务主责与后备](https://dabeng.github.io/OrgChart/service-coverage.html)等职责。共享下属只要仍能经另一条已展开路径到达，就会留在图上。支持多个根节点，不支持循环汇报。

### 接入数据与安排版式

- **接入本地或远程数据。** 用已有记录建图，或[从服务器读取 JSON](https://dabeng.github.io/OrgChart/ajax-datasource.html)。应用可[重新加载数据和布局选项](https://dabeng.github.io/OrgChart/reload-data.html)，也可[按需加载并接入分支](https://dabeng.github.io/OrgChart/ondemand-loading-data.html)，不必一次取回整个目录。
- **控制方向、密度与对齐。** 树图支持四向布局，可[从指定层级起改用竖排](https://dabeng.github.io/OrgChart/vertical-level.html)、[在同一图中混用横排与竖排分支](https://dabeng.github.io/OrgChart/data-prop-hybrid.html)，也支持[紧凑分组](https://dabeng.github.io/OrgChart/data-prop-compact.html)、[层级偏移](https://dabeng.github.io/OrgChart/level-offset.html)和[不等宽卡片](https://dabeng.github.io/OrgChart/nodes-of-different-widths.html)。多主管关系图采用自上而下的布局。
- **适应容器空间与结构规模。** 可在[窄容器示例](https://dabeng.github.io/OrgChart/responsive-design.html)预览嵌入效果；大型层级图可用紧凑布局、限制初始展开深度或按需加载分支。[一万节点示例](https://dabeng.github.io/OrgChart/10000-nodes.html)用于实测设备的初始化耗时，不是性能承诺。

### 浏览与追踪关系

- **只展开当前需要的分支。** 支持[默认折叠](https://dabeng.github.io/OrgChart/default-collapsed.html)及[展开到指定深度](https://dabeng.github.io/OrgChart/expand-to-given-depth.html)。树图可带过渡效果地展收上级、下级或[单侧同级](https://dabeng.github.io/OrgChart/toggle-sibs-resp.html)，支持鼠标、触屏，也可[用键盘操作分支控件](https://dabeng.github.io/OrgChart/keyboard-navigation.html)。
- **在图中定位成员，并追回关系上下文。** 用鼠标或触屏手势[平移和缩放](https://dabeng.github.io/OrgChart/pan-zoom.html)，或用[缩略图](https://dabeng.github.io/OrgChart/minimap.html)导航。应用可[居中到选中卡片](https://dabeng.github.io/OrgChart/center-on-selected-node.html)、[筛选记录](https://dabeng.github.io/OrgChart/filter-node.html)、[高亮关联节点](https://dabeng.github.io/OrgChart/get-related-nodes.html)或[追踪汇报路径](https://dabeng.github.io/OrgChart/report-path.html)。关系图还支持查询全部直属主管、按类型筛选连线。

### 编辑、定制与集成

- **直接在树图上维护结构。** 可[添加上级、后代或同级节点，删除分支](https://dabeng.github.io/OrgChart/edit-chart.html)，也可[原位更新卡片](https://dabeng.github.io/OrgChart/update-node.html)，无需重新展开已折叠的分支。支持[拖动子树换上级](https://dabeng.github.io/OrgChart/drag-drop.html)、[调整同级顺序](https://dabeng.github.io/OrgChart/sort-siblings.html)及[在指定卡片前后插入同级](https://dabeng.github.io/OrgChart/insert-siblings.html)，还可[限制拖拽目标](https://dabeng.github.io/OrgChart/options-compact-drag.html)。拖拽换上级和同级排序不适用于多主管关系图。
- **按业务数据设计卡片。** 可选定节点标识、标题及内容字段，用[自定义模板](https://dabeng.github.io/OrgChart/custom-template.html)展示头像、徽标和操作，用[配色区分部门](https://dabeng.github.io/OrgChart/color-coded.html)，并[替换控件图标](https://dabeng.github.io/OrgChart/custom-icons.html)。也可通过[卡片创建回调](https://dabeng.github.io/OrgChart/option-createNode.html)添加自己的交互。
- **把图嵌入自己的应用。** 原生浏览器渲染，不依赖 jQuery；支持 npm 安装或直接加载独立构建产物，自带 TypeScript 类型。同一页面可挂载多个图实例，按需更新数据和选项、销毁实例；通过初始化、展收、更新和拖放事件接入业务流程，例如[选中地点时联动地图](https://dabeng.github.io/OrgChart/integrate-map.html)。
- **搭建和布局 SVG 组织图。** 在[空白画布](./demo/build-svg-chart.html)上添加卡片、连接上下级并整理布局。右键点击已选节点或文本框，可剪切、复制或删除整组。右键点击未选项会改为只选该项，按住 Ctrl/⌘ 右键则追加到选区。右键空白处会清空选区并禁用剪切、复制和删除。仅当图表剪贴板内容有效时，空白处菜单才显示粘贴。整组从右键位置粘贴，越界时只做必要的平移，以整张画布为界。菜单会避开视口边界；滚动、平移、缩放、调整视口大小或切换图表时，菜单自动关闭，保留右键后的选区。启用 `graphClipboard: true` 后，按住 Ctrl/⌘ 点选节点和文本框即可混选。启用 `graphDraggable: true` 后，拖动任一已选节点或文本框即可整组移动，间距保持不变。用 Ctrl/⌘ + C、X、V 复制、剪切和粘贴整组，保留相对位置。只有两端都选中的连线才会随组粘贴，线型和标注也会保留。右键点击连线可选中起点或终点节点，也可删除连线及其全部标注。右键点击未选中的连线会只选中该线。按住 Ctrl/⌘ 多选连线后，右键点击其中任意一条即可批量删除。连线菜单禁用剪切和复制，不显示粘贴。框选不包含连线。[实时布线示例](https://dabeng.github.io/OrgChart/live-svg-routing.html)使用尚未发布的 `graphDraggable: true` 选项，拖动卡片时连线会自动调整，汇报关系保持不变。
- **编辑汇报关系线。** 在实验性的[关系编辑与布线实验台](https://dabeng.github.io/OrgChart/review/relationship-editor.html)中，可添加连线标注、批量设置样式、比较布局和撤销修改。应用还可[自定义连线菜单](https://dabeng.github.io/OrgChart/docs/#custom-line-menu)。

### 分析与评审

- **沿路径回答业务问题。** [物料清单示例](https://dabeng.github.io/OrgChart/bicycle-parts.html)沿装配层级汇总同一零件的用量；[持股示例](https://dabeng.github.io/OrgChart/joint-ventures.html)沿多条投资路径核算间接权益。OrgChart 提供关系结构，计算规则由应用定义。
- **区分结构调整与职责交接。** v9.0.0 之后尚未发布的[快照比对 API](https://dabeng.github.io/OrgChart/review/compare-api.html)可找出节点新增、移除、更名，关系新增、结束，以及关系保留但职责改变的情况。[本地快照评审示例](https://dabeng.github.io/OrgChart/review/snapshots.html#sample)可比较单个团队或整个组织的两个时间点，不上传输入文件。

### 分享、保存与打印

- **分享当前视图。** 将组织图导出为[含卡片照片的 PNG](https://dabeng.github.io/OrgChart/export-chart-with-pictures.html) 或 [PDF](https://dabeng.github.io/OrgChart/export-chart-pdf.html)。导出前，请展开希望展示的分支。
- **保存完整结构。** 获取[嵌套层级](https://dabeng.github.io/OrgChart/get-hierarchy.html)、[扁平记录](https://dabeng.github.io/OrgChart/get-flat-datasource.html)，或通过 `getGraph()` 获取多上级关系图。数据包含已折叠的分支，应用可据此保存并重新加载整个组织结构。
- **打印 A4 评审材料。** 要查看全貌，可在 [SVG 编辑器](https://dabeng.github.io/OrgChart/review/relationship-editor.html)中预览单页 A4 矢量图。要跨页核对每条关系，可使用尚未发布的 [A4 关系手册示例](https://dabeng.github.io/OrgChart/review/relationship-booklet.html)。手册打印的是带跨页索引的关系表，不会把组织图切成多页。
