# OrgChart

## 能做什么

- **用现有数据建图。** 支持嵌套 JSON、带 `parent_id` 的平面记录、HTML 列表和家谱分组数据。可使用本地 JSON 或从远程 URL 加载 JSON，也可由应用按需加载更多分支。
- **展示多条汇报线。** 从 9.0.0 起，支持使用 `{ nodes, edges }` 在自上而下的图中展示矩阵汇报和跨层级汇报，每人只显示一张卡片。
- **布局和浏览大型图表。** 树图可选择四种布局方向，并可用垂直、紧凑或混合布局节省空间。支持用鼠标、触摸或键盘展开和折叠分支，也可平移和缩放查看局部。
- **直接编辑树图。** 可增删节点、更新卡片内容，并通过拖拽更换父节点或调整同级节点的顺序。多父节点图不支持拖拽编辑。
- **定制卡片并集成到应用。** 可用 `nodeTemplate` 或 `createNode` 添加照片、徽标等内容。OrgChart 不依赖 jQuery，随包提供 TypeScript 类型声明。
- **保存数据或分享快照。** 可将树图导出为层级结构或平面记录，或用 `getGraph()` 保存完整图数据，包括已折叠的汇报关系。使用 `html2canvas` 将当前可见的图表导出为 PNG 或 PDF（PDF 还需要 `jsPDF`）。

## [Docs](https://dabeng.github.io/OrgChart/docs/zh-cn/)

## [Demos](https://dabeng.github.io/OrgChart/)
