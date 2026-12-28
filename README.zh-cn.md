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

- **按需展开分支。** [设置初始展开深度](https://dabeng.github.io/OrgChart/expand-to-given-depth.html)，再用鼠标、触屏或[键盘](https://dabeng.github.io/OrgChart/keyboard-navigation.html)显示或隐藏上级、下级和同级节点。
- **追踪汇报关系。** [筛选记录](https://dabeng.github.io/OrgChart/filter-node.html)、[高亮关联节点](https://dabeng.github.io/OrgChart/get-related-nodes.html)，或[沿汇报路径追溯到根节点](https://dabeng.github.io/OrgChart/report-path.html)。
- **浏览大型图表。** [平移和缩放](https://dabeng.github.io/OrgChart/pan-zoom.html)、用[缩略图](https://dabeng.github.io/OrgChart/minimap.html)导航，或[切换 DOM 和 Canvas 渲染模式](https://dabeng.github.io/OrgChart/renderer-switch.html)。试试在[百万节点 Canvas 示例](https://dabeng.github.io/OrgChart/1000000-nodes-canvas.html)中按 ID 查找节点。

### 编辑、定制与集成

- **编辑树结构。** [增删节点](https://dabeng.github.io/OrgChart/edit-chart.html)、[拖动分支更换上级](https://dabeng.github.io/OrgChart/drag-drop.html)，或[调整同级节点顺序](https://dabeng.github.io/OrgChart/sort-siblings.html)。
- **定制卡片。** 用[自定义模板](https://dabeng.github.io/OrgChart/custom-template.html)添加头像、徽标和操作按钮，或用[不同颜色区分部门](https://dabeng.github.io/OrgChart/color-coded.html)。
- **集成到应用中。** 通过图表事件更新其他视图，例如[在地图上显示选中的地点](https://dabeng.github.io/OrgChart/integrate-map.html)。
- **搭建 SVG 组织图。** 在空白画布上[排列卡片并连接上下级](https://dabeng.github.io/OrgChart/build-svg-chart.html)。用实验性的[关系编辑器](https://dabeng.github.io/OrgChart/review/relationship-editor.html)标注连线、比较布局和撤销修改。

### 分析与评审

- **沿路径回答业务问题。** [物料清单示例](https://dabeng.github.io/OrgChart/bicycle-parts.html)沿装配层级汇总同一零件的用量；[持股示例](https://dabeng.github.io/OrgChart/joint-ventures.html)沿多条投资路径核算间接权益。OrgChart 提供关系结构，计算规则由应用定义。
- **区分结构调整与职责交接。** v9.0.0 之后尚未发布的[快照比对 API](https://dabeng.github.io/OrgChart/review/compare-api.html)可找出节点新增、移除、更名，关系新增、结束，以及关系保留但职责改变的情况。[本地快照评审示例](https://dabeng.github.io/OrgChart/review/snapshots.html#sample)可比较单个团队或整个组织的两个时间点，不上传输入文件。

### 分享、保存与打印

- **分享当前视图。** 将组织图导出为[含卡片照片的 PNG](https://dabeng.github.io/OrgChart/export-chart-with-pictures.html) 或 [PDF](https://dabeng.github.io/OrgChart/export-chart-pdf.html)。导出前，请展开希望展示的分支。
- **保存完整结构。** 获取[嵌套层级](https://dabeng.github.io/OrgChart/get-hierarchy.html)、[扁平记录](https://dabeng.github.io/OrgChart/get-flat-datasource.html)，或通过 `getGraph()` 获取多上级关系图。数据包含已折叠的分支，应用可据此保存并重新加载整个组织结构。
- **打印 A4 评审材料。** 要查看全貌，可在 [SVG 编辑器](https://dabeng.github.io/OrgChart/review/relationship-editor.html)中预览单页 A4 矢量图。要跨页核对每条关系，可使用尚未发布的 [A4 关系手册示例](https://dabeng.github.io/OrgChart/review/relationship-booklet.html)。手册打印的是带跨页索引的关系表，不会把组织图切成多页。
