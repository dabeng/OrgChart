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

### 分析与评审

- **沿路径回答业务问题。** [物料清单示例](https://dabeng.github.io/OrgChart/bicycle-parts.html)沿装配层级汇总同一零件的用量；[持股示例](https://dabeng.github.io/OrgChart/joint-ventures.html)沿多条投资路径核算间接权益。OrgChart 提供关系结构，计算规则由应用定义。
- **区分结构调整与职责交接。** v9.0.0 之后尚未发布的[快照比对 API](https://dabeng.github.io/OrgChart/review/compare-api.html)可找出节点新增、移除、更名，关系新增、结束，以及关系保留但职责改变的情况。[本地快照评审示例](https://dabeng.github.io/OrgChart/review/snapshots.html#sample)可比较单个团队或整个组织的两个时间点，不上传输入文件。

### 分享、保存与打印

- **导出当前展示的图面。** 可通过导出按钮或应用操作下载[含卡片照片的 PNG](https://dabeng.github.io/OrgChart/export-chart-with-pictures.html)或 [PDF](https://dabeng.github.io/OrgChart/export-chart-pdf.html)。图面导出不会绘出已经折叠的分支。
- **保存完整结构，而不只是保存图片。** 可取回[嵌套层级](https://dabeng.github.io/OrgChart/get-hierarchy.html)（包括分组家谱）、[平面记录](https://dabeng.github.io/OrgChart/get-flat-datasource.html)或含关系类型的完整多主管图数据，供应用保存、重新加载或后续处理。折叠不会丢掉这些数据。
- **准备纸面关系评审材料。** 尚未发布的 [A4 关系手册示例](https://dabeng.github.io/OrgChart/review/relationship-booklet.html)将关系表分页，并用双向跨页索引方便读者在纸上核对。这是独立的评审流程，不是对任意图面的自动分页导出。

**移动卡片不改变汇报关系（尚未发布）。** SVG 图模式开启 `graphDraggable: true` 后，连线在拖动过程中按正交规则避让；`pan: true` 单独控制拖动空白处平移整图。在[实时布线示例](https://dabeng.github.io/OrgChart/live-svg-routing.html)里，把 **Park** 拖到虚线圆圈上，先别松手：**A → B** 会绕开卡片，**C → D** 保持原样。传统 CSS 连线示例维持原有行为。

**从空白画布搭建 SVG 组织图。** 搭建示例（尚未上线）从容器顶部水平居中的 800 × 800 空网格开始。可以从容器内的浮动工具栏拖入部门、团队和岗位卡片，用实线或虚线建立汇报关系，再用 **Tidy layout** 紧凑分层并重新布线，不改变汇报关系。

**SVG 实验流程：** [关系编辑与布线实验台](https://dabeng.github.io/OrgChart/review/relationship-editor.html)用六节点样图串起手动连线、单线样式和标注、批量编辑、布线对比及 A4 矢量图。在 **Placement** 中选择 **Drag cards and reroute live**，可拖动卡片并撤销或重做。右击连线，或选中后打开 **Line properties**，即可编辑单线外观，并分别设置起点和终点符号。

在 **Layered layout（分层布局）** 中，卡片只能在同层横向移动；在 **Free layout（自由布局）** 中，可以任意摆放卡片而不改变汇报关系。箭头始终从主管指向下属，独立于自定义端点符号，打印图也遵循同一规则。

开启 **Connect on chart**，在 **C** 上按住鼠标左键拖向 **Z**，即可跨层连线。经过空白时是虚直线；悬停在可用目标时切换为正交虚线。能否连线由汇报关系决定，不取决于目标在画面上的位置。在目标上松手才创建实线；按 Esc 或在其他位置松手可取消。

要添加标注，在单条线的目标位置右击，填写 **New annotation at …% along the line**，再点 **Save**；换个位置重复即可追加第二条。保存 JSON 后可用 **Load JSON** 重载；手动布局下用 **Preview A4 map** 查看单页 A4 矢量图。交互式连线编辑、标注和自定义菜单是实验台能力，不是每个 SVG 示例的默认交互。

单击选中一条线，按住 Ctrl 或 ⌘ 点击可多选，选中的线会高亮。按 **Delete** 或点击删除按钮只删除选中的线，不删除节点。右击已选中的线可编辑整个选区；右击未选中的线则只编辑该线。批量编辑只应用勾选的属性，保留各线的标注和职责；整批操作可一次撤销。

删除连线时，其标注也会从当前图、JSON 导出和打印预览中移除。撤销时，连线和标注会一起恢复。

在 SVG 实验台中，先单击一张卡片，再按住 Ctrl 或 ⌘ 点击其他卡片，最后按 **Delete**。只删除选中的卡片、它们的入线和出线，以及这些线上的标注；可一次撤销。卡片和连线分开选中，图中至少要保留一张卡片。

实验台提供[右键菜单容器接口](https://dabeng.github.io/OrgChart/docs/#custom-line-menu)，应用可以自行渲染内容并绑定交互。
默认弹层中，只有 **Save** 会提交修改；点击 **Cancel**、按 Esc 或点击弹层外都会放弃修改。
