# 原型走查与版本

直接用浏览器打开 [prototype/index.html](prototype/index.html)。原型可离线运行，示例数据只在当前页面内存中。右下角「走查设置」可以切换主题、模拟只读 Vault、指定下一次写入结果，或重置示例。「窄屏预览」可在桌面窗口内切换到 420px 的工作台。用真实窄窗口也会触发单栏。

当前候选为 v2，16 个资源文件的目录指纹为 `05a7806cf8306c398d28a3be2b52a83d327cbb561050bcf1265bb250c7e14aed`，[v2 快照](../../../../../../../temp/skills-hub/dev/2026-12-02-workbench-interaction-motion/motion-v2.zip)可完整恢复 HTML、CSS、JS、品牌图标和三张照片。v1（Git tree `0d11a5bb`，指纹 `13a5f60a…`）的新建与筛选是可以下拖关闭的底部抽屉。按用户 2026-12-02 的答复，v2 改为在工作区居中弹出，删除了拖柄手势，其余不变。原型只演示各项交互的参考实现，其他模块怎样采用见[适用规则](spec.md#全工作台适用规则)，Tasks 的采用见 tasks-nexttodo 原型 v2。示例沿用 Huhu 字体栈，本地字形由浏览器和系统提供。[设计依据](design.md) · [资源来源](reuse.md)

### 按实际任务走查

| 入口 | 可以亲手尝试 | 对应源码与请求 |
| --- | --- | --- |
| 默认收件箱 | 宽屏连续点两条记录，观察左侧列表与右侧详情。点击底部「窄屏预览」，从列表点开记录，再用左上「收件箱」返回。若缩窄前已在读某一条，会先看到那条详情。 | 01/15 · [selectRecord、backInbox、setInboxLayout](prototype/inbox.js) · [#inbox-shell](prototype/views.css) |
| 收件记录的关联图片、或「知识库 → 海岸影像」 | 点击任一封面看它展开成头图，向下滚动到「文件信息」，观察标题收紧并吸顶。点「查看原图」看完整画幅，再返回刚刚那张卡片。 | 02/16 · [openPhoto、photoSwap、backPhoto、foldCover](prototype/library.js) · [.photo-cover、.photo-bar](prototype/views.css) |
| 顶部功能标签、左侧图标 | 在顶部点首页/知识库看 200ms 交叉渐变，再通过左侧邮件图标看不同原点的缩放。连续点击不同标签，只能操作最后选中的内容。 | 03/04 · [go、swap](prototype/workbench.js) · [#stage](prototype/index.html) |
| 收件箱「新建」「筛选」 | 弹窗在工作区居中出现。输入标题后点「关闭（保留草稿）」或按 Esc，再次新建恢复草稿。保存后新项和计数更新。选择来源后点取消或应用，对照列表结果。 | 05 · [createForm、filterForm](prototype/inbox.js) · [openDialog](prototype/workbench.js) |
| 左上菜单、右上放大镜 | 点击遮罩关闭导航，或从抽屉切换模块。点击放大镜/按 Mod+K，输入「海岸」，用方向键和 Enter 打开命中记录。搜索不存在的标题，再按 Esc。 | 06/08 · [drawer、openSearch、searchResults](prototype/workbench.js) · [#search-wrap](prototype/workbench.css) |
| 收件行末「…」或触屏左滑 | 揭示红色删除键，先取消确认。再在走查设置选「回收站拒收」后删除，核对第二次确认的焦点。选「失败一次」能试重试。只有成功后才收行。 | 07/13 · [makeRecord、confirmRemoval](prototype/inbox.js) · [.swipe-row](prototype/views.css) |
| 收件箱的三种状态 | 横拖下划线上方的分类栏，观察内容和线条一起横移。再用左右键、Home、End 切换。分类手势和行内左滑有独立区域。 | 09 · [initInbox、paintCategories](prototype/inbox.js) · [#status-pages](prototype/index.html) |
| 菜单中的「工作台导览」 | 手指横滑整页，或点击圆点和下一页。到第三页点完成。也可在中途跳过。 | 10 · [tour](prototype/setup.js) · [.pager、.dots](prototype/views.css) |
| 「邮件 → 添加账户」 | 输入示例邮箱，从 1/3 进入测试连接，再选择文件夹。中途退回保留地址。走查设置选择「失败一次」可体验测试失败与重试。最终账户列表显示所选文件夹。 | 11 · [accountWizard、showAccounts](prototype/setup.js) · [#step-host](prototype/views.css) |
| 「首页 → 卡片目录/编辑布局」 | 翻卡查看推荐尺寸与来源，再翻回。进入编辑，长按左侧手柄拖动。也可聚焦手柄按上下键，或点上/下移按钮。取消与保存会得到不同的布局结果。 | 12/14 · [initBoard、bindGrip、moveWidget](prototype/dashboard.js) · [.face、.board-item](prototype/views.css) |

### 已执行的浏览器走查

2026-12-02，Linux，DPR 1。分别在 Chromium 158.0.8127.18 和项目自带 Electron 44.9.1 / Chromium 152.0.7977.167 的隔离窗口中，加载同一份本地 HTML。按以上入口播放动效并实际操作，记录正常、取消、失败、重试和重置。两端均完成了 01–16 的主要路径，浏览器页面异常和失败资源请求均为零。

- 收件箱宽屏切换保留同一个列表节点。选中后缩窄继续读原记录，返回恢复行焦点。（v1）抽屉下拖后正文草稿保留，模拟首次保存失败再试，创建结果出现一次。点击遮罩不能跳过删除确认。回收站拒收时再度聚焦「取消」，失败重试后才观察到行高收为零。
- 正常模式捕获到同级新旧两层同时使用 200ms 的动画，以及按图标在工作区内实际坐标计算的缩放中心。Web 额外连续切换四次，再在转场中开启系统减少动效，最终仅一个页面可操作。减少动效下的照片往返和模块切换未发起脚本空间动画。
- Web 额外用浏览器协议派发触摸输入，实际左滑揭示及右滑收回、下拖抽屉（v1）、整页翻导览、长按调序。拖动过程中派发原生 pointercancel 后原序恢复，再次拖动能调整草稿，取消编辑恢复最初顺序。圆点在滚动期间给出视觉状态，整页落位后更新 aria-current。
- Web 记录了同一张图片的原生 View Transition 就绪和前后矩形。1280×820 下，目录封面从约 966×300 展开到约 1224×312。滚动 100px 后头图可见高度随之减小，到顶后返回按钮保留。两种来源分别能够返回。显式移除 View Transitions API 后仍可用键盘进入详情并回到原卡片。
- 邮箱流程覆盖必填校验、返回修改、验证中途取消、失败重试、选择文件夹和账户行回读。首页覆盖 180° 翻转、键盘调序后取消、长按调序后保存。只读控制和示例重置均从 UI 验证。
- 检查 320、390、819、820、1280 CSS px 的根布局，无页面级横向溢出。Web 切换四套主题各自的浅/深色。保存了宽窄收件箱、图片详情/折叠终态、抽屉、删除确认和三步接入画面，正常播放的动作另存于轨迹。

**v2 回归（2026-12-02）。** 把原脚本中的下拖断言改为「居中弹窗关闭后恢复草稿」，在 Chromium 158 和 Electron 44.9.1 / Chromium 152 各跑一遍，全部路径通过，浏览器异常为零。另测弹窗在 1280×820 下水平居中、初始焦点在标题、保存只新增一条、筛选按 Esc 关闭。[v2 原件](../../../../../../../temp/skills-hub/dev/2026-12-02-workbench-interaction-motion/v2/)

走查脚本、逐项输出、PNG 及 Playwright 操作轨迹在项目根 `temp/dev/2026-12-02-workbench-interaction-motion/`。`walk.cjs` 走上述双宿主路径，`edges.cjs` 复现触摸和 API 降级，`shared-rects.json` 记录共享图片几何。该目录是本机过程证据。取证时将几何采样移到抽屉入场完成之后，将导览语义断言移到滚动吸附完成之后，以便分别观察运动中与终态。

### 用户确认与产品验证

**v2 已确认（2026-12-02）。** 用户在三个 Change 修订完成后走查 v2，答复：

> 两份 V2 确认；Q4 按你的推荐

确认对象是指纹 `05a7806c…` 的 v2 全部 16 个文件，覆盖上表 01–16 的入口，其中新建与筛选为居中弹窗。各模块怎样采用按[适用规则](spec.md#全工作台适用规则)，Tasks 的采用以 tasks-nexttodo 已确认的 v2 为准。（[批次 Q1](../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#q1)）

本轮未运行生产应用全量单测、E2E、构建或发布。真实 Vault、回收站、系统窗控、邮箱服务、操作系统读屏、物理触摸设备、Firefox/Safari 和产品帧时间预算留待产品验收。原型使用的 Playwright 操作轨迹用于核对行为。产品流畅度指标按[性能协议](design.md)采集。[实施票据与同名验收报告](plan.md)
