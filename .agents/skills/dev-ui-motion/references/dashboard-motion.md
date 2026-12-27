# 仪表盘与数据可视化微动效设计方法

本指南汇总分析仪表盘、金融报表与容器响应布局的高频视觉语法与交互模式。所有图表均已拆分为**独立原子组件**，迁移到其他项目时只需按需取用单张图表或微卡，自由组合进你的页面网格。

## 视觉层级与纹理语义

1. **用纹理区分「未达标 / 剩余 / 高风险」与「达标 / 焦点」**：在[斜纹阈值柱状图](../assets/components/visualization/hatched-threshold-chart/guide.md)、[双期面积对比擦洗图](../assets/components/visualization/comparison-area-chart/guide.md)、[引线分段占比条](../assets/components/visualization/leader-proportion-bar/guide.md)与[3D 气泡象限矩阵](../assets/components/visualization/bubble-quadrant-chart/guide.md)中，未达标柱体、空余容量、周末低频带与高难度象限统一采用 45° 细斜线，把高饱和渐变和实色只留给超过阈值或当前焦点对象，避免把整页涂满彩虹色。
2. **指标数字自带微缩语境**：在[余额点阵](../assets/components/cards/kpi-balance-dots/guide.md)、[收入频谱](../assets/components/cards/kpi-income-bars/guide.md)、[预算光点](../assets/components/cards/kpi-budget-meter/guide.md)与[工作负载微环卡](../assets/components/progress/workload-rings/guide.md)中，大号等宽数字（`font-variant-numeric: tabular-nums`）紧跟涨跌胶囊与微缩点阵/频谱/进度条，让读数同时传递量级、方向与近期分布。
3. **明暗主题保留同一套层次语法**：浅色底依靠极淡边界与克制灰阶区分轨道，深色底依靠内描边（`inset 0 0 0 1px`）与微弱表层抬升分层；高饱和色面积克制在焦点元素与阈值线上。

## 独立图表组件与微交互对照

| 场景 | 交互与动效原则 | 对应独立组件 |
| --- | --- | --- |
| KPI 指标微卡 | 数值滚动叠加微缩点阵峰群、细竖条频谱与光点预算条，支持键盘擦洗 | [余额点阵](../assets/components/cards/kpi-balance-dots/guide.md)、[收入频谱](../assets/components/cards/kpi-income-bars/guide.md)、[预算光点](../assets/components/cards/kpi-budget-meter/guide.md) |
| 点阵矩阵柱图 | 28×11 点阵波浪生长、指标/粒度形变、Y 轴避让浮层与列擦洗 | [点阵矩阵柱状图](../assets/components/visualization/dot-matrix-chart/guide.md) |
| 阈值实时达标判断 | 可拖动橙色水平阈值线，柱体越线在斜纹与霓虹绿间平滑淡入翻转 | [斜纹阈值柱状图](../assets/components/visualization/hatched-threshold-chart/guide.md) |
| 状态分布与占比构成 | 柔和圆角六瓣径向绽放、引线分段条 DOM 复用形变、斜纹构成条金额滚动 | [六瓣状态分布](../assets/components/visualization/petal-funnel/guide.md) · [引线分段占比条](../assets/components/visualization/leader-proportion-bar/guide.md) · [斜纹轨道构成进度条](../assets/components/visualization/striped-breakdown-bars/guide.md) |
| 阶段负载进度 | 四联圆环居中读数、阶段切换弧线平滑补间与摘要条联动 | [工作负载微环卡](../assets/components/progress/workload-rings/guide.md) |
| 时间序列与多粒度擦洗 | 双期面积配周末斜纹带、多粒度双波曲线形变、竞品超越里程碑点亮与排序浮层 | [双期面积对比擦洗图](../assets/components/visualization/comparison-area-chart/guide.md) · [多粒度双波对比曲线](../assets/components/visualization/granularity-spline-chart/guide.md) · [竞品超越多折线图](../assets/components/visualization/crossover-line-chart/guide.md) |
| 归因交叉筛选 | 砖纹堆叠柱与带图示筛选菜单及影响列表双向联动，非匹配行平滑淡退 | [砖纹归因堆叠柱图](../assets/components/visualization/brick-attribution-bars/guide.md) |
| 象限分布、意图与重叠 | 3D 球体平滑跟随光环与数值插值、同心多环复用形变、布尔遮罩三区韦恩图 | [3D 气泡象限矩阵](../assets/components/visualization/bubble-quadrant-chart/guide.md) · [同心多环进度图](../assets/components/visualization/concentric-intent-arcs/guide.md) · [交互式韦恩重叠图](../assets/components/visualization/venn-overlap-chart/guide.md) |
| 周次胶囊与双向镜像柱 | 近四周炭黑高亮胶囊柱、沿零轴上下镜像生长的流入流出与净现金流读数 | [近四周高亮胶囊柱图](../assets/components/visualization/capsule-week-bars/guide.md) · [双向镜像现金流柱图](../assets/components/visualization/mirror-cashflow-chart/guide.md) |
| 表格行内时间回放 | 擦洗行内迷你折线实时改写同行的动态排名、关键词数与十格分段刻度条 | [行内擦洗折线联动表](../assets/components/visualization/scrub-sparkline-table/guide.md) |
| 轻量迷你趋势与操作反馈 | 路径描边光点折线、错峰柱状生长、导出菜单联动弹簧暗色胶囊 Toast | [趋势折线描边光点](../assets/components/visualization/spark-draw/guide.md) · [错峰柱状生长高亮](../assets/components/visualization/bar-growth/guide.md) · [导出菜单与胶囊轻提示](../assets/components/feedback/export-action-toast/guide.md) |

## 单容器三端响应重排

报表工作台既可能铺满整页，也可能嵌入侧栏、弹窗或移动视口。优先用 **CSS Container Queries（`container-type: inline-size`）** 驱动结构重排，而不是绑定全局 `@media` 视口宽度（完整实现见[三端容器响应报表台](../assets/components/cards/responsive-report-shell/guide.md)）：

1. **宽容器（桌面形态）**：左侧导航栏 + 完整多列表格（主标题、客户、分类、负责人、日期、状态、右对齐等宽金额）+ 动态统计状态标签与筛选芯片条。
2. **中容器（平板形态）**：收起侧栏并隐去次要列，将客户与日期优雅并入主列副标题，筛选芯片平滑换行。
3. **窄容器（移动形态）**：隐藏表头并将语义表格重构为双行信息卡片列表（含全宽空状态保护），底部浮现紧凑四项标签栏。缩放过程中筛选状态与焦点始终连续不重建 DOM。

## 工程与丝滑度守则

- **零外部依赖与多实例隔离**：SVG `<defs>` 中的渐变、遮罩、`<clipPath>` 与 `<pattern>` 编号按实例唯一化，确保同页挂载多个图表时不冲突。
- **杜绝交互毛刺**：浮层首次显露时跳过位移过渡（避免从上次坐标飞入）；悬停监听守卫同一目标（避免子元素反复触发闪烁）；入场错峰 `transition-delay` 完成后清空；切换维度/周期时复用节点使过渡真正播放；含圆点或文字的 SVG 不使用 `preserveAspectRatio="none"`。
- **无障碍与系统偏好**：所有可擦洗图表提供键盘焦点与方向键/`Home`/`End`/`Esc`；下拉菜单支持上下方向键与外部点击收起；监听 `prefers-reduced-motion: reduce` 与 `forced-colors: active` 实时生效。
