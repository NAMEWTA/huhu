# 全站微动效与物理手感体系（Motion & Micro-Interactions）

> 严格遵循 `dev-ui-motion`、`dev-ui-design/references/motion.md`、`zh-modern-web-guidance`（`motion`、`natural-interactions`、`animate-to-from-top-layer`）与对抗性审查（K06/M12/F32–36/F46）。所有来自 `.agents/skills/dev-ui-motion` 的源码仅提取最小动作 `@part`，**严禁带入演示页外壳、全局 `postMessage` 桥、模拟计时或改写几何 `width`/`left`/`top` 的非合成动画**。

---

## 一、HUHU 物理动效宪法

1. **优先合成层，如实标注例外**：常规动效只驱动 `transform`（`translate` / `scale` / `rotate`）与 `opacity`。SVG 矢量路径微变、有限 `clip-path` 与背景模糊（Apple 主题）均须在 E3 中实测 60/120Hz 耗时与 Paint 成本，超预算立刻降级为纯透明度或无动画。
2. **明确区分四个独立时点（绝不混为一谈）**：
   - ① **业务派发**（点击后立即执行，逻辑零等待）；
   - ② **视觉首次反馈**（目标 ≤ 16ms）；
   - ③ **网络/磁盘真实确认**（区分成功 / 拒绝 / 部分成功 / **结果未知** / 已失权，动效绝不伪造完成或掩盖未知态！）；
   - ④ **过渡动画收尾**（独立于业务状态，随时可被反向输入或卸载取消并捕获 `AbortError`）。
3. **共享物理时间轴**：统一读取 `tokens.css` 动效变量与 `linear()` 弹簧曲线（`--ease-spring-snappy` 110–140ms / `--ease-spring-smooth` 180–220ms / `--ease-spring-settle` 220–260ms / `--ease-exit` 130–160ms）。
4. **双重降动效绝对优先**：系统 `prefers-reduced-motion: reduce` 或应用设置 `html[data-motion="reduced"]` **任一路开启**，立即停止一切位移、缩放、旋转与光斑，运行中切换偏好立即收尾到真实业务终态；进度、报错、焦点与恢复入口永远可见。
5. **独立 Web 能力探测与优雅回退**：Electron 44（Chromium 152）完整支持顶层离散过渡与 Popover；独立 Web 须按 Modern Web Guidance 使用 `canTransitionDisplay()`、`'overlay'` 探测、`CSS.supports('position-area: block-end')` 及 `@supports (content-visibility: hidden)`，在 Firefox/Safari 回退到 `data-closing` / JS 定位 / `display: none`，基础可用路径零依赖新 CSS。

---

## 二、现有 6 类交互与手势问题根治方案

| 现有问题（已核源码） | 精确修复方案 | 必测边界与护栏 |
| --- | --- | --- |
| **1. `ActionMenu` 退场后才派发动作**（`ActionMenu.tsx:60-65,82-92`、`AnchoredPopover.tsx:111-155`） | 普通菜单项点击后**同步立即派发**（保留 `active` / `disabled` 校验）；仅当菜单项标记会打开二级弹层/模态时，保留 `resolveNextFocus` 与焦点交接保护，避免旧弹层 `onCloseAutoFocus` 夺走新对话框焦点 | 测量普通动作逻辑 0 动画等待；验证“菜单项 → 打开第二个 Popover / Dialog”焦点不闪退、不双触发 |
| **2. 常驻 Rail 展开驱动网格列宽**（`shell.css:4,326-353`） | 按 **Q6** 分支：Q6-A 改为纯 `transform: translateX()` 悬浮覆层（表面材质服从 Q3：`Q3-B` 下用不透明实心底衬无毛玻璃，`Q3-A` 按主题材质及能力回退；点外/Esc 关闭并还焦）+ 可选“固定侧栏”图钉占位（变窄/专注转抽屉、离开被拒保持原页与输入）；Q6-B 取消逐帧过渡改为一次性瞬时切宽 + 标签淡入 | E3 录轨对比 Layout 耗时；验证点外、Esc、键盘进出、固定占位、窗口切宽与离场守卫拒绝后的回退态 |
| **3. 顶抽屉通知灵动岛横滑分支 & 写死裁切**（`SlideDrawer.tsx:176,298-316`） | `side="top"` 禁用横向滑动，改为**仅从抽屉把手发起**垂直上滑收起，通知列表正文保留完整原生竖向滚动（杜绝首行上滑滚动与关闭手势冲突），始终提供显式关闭按钮；基于触发胶囊实时 `DOMRect` 计算 Morph 坐标 | 验证横滑 0 位移、正文首行/中段上滑正常滚动、把手轻扫收起与取消、忙态/嵌套弹窗与显式关闭按钮 |
| **4. 浮层初值、关闭不对称与 `FloatingActionMenu`**（`Dialog.tsx:147,260-266`、`overlays.css:376-388`、`FloatingActionMenu.tsx:153-215`） | 进场由 `opacity: 0` + 轻位移/微缩起步；全部遮罩统一 `pointerStartedOutside + pointerUp` 关闭；`FloatingActionMenu` 改用纯 `transform`/`opacity` 对称进出并分离 DOM 读写避免强排；保留 `AnchoredPopover` 无动画兜底完成路径 | 测弹窗内按住拖出松手不误关、快速连点开关打断、降动效下瞬时收尾 |
| **5. `useEdgeLight` 指针测量成本**（`useEdgeLight.ts:26-50`） | 仅在精细指针（`pointer: fine`）且未降动效时启用；如 E3 实测绘制/布局成本超预算直接关闭该装饰效果，不在非关键材质上浪费帧预算 | E3 实测 60/120Hz 指针高速扫过首页卡片时的脚本与 Paint 耗时 |
| **6. 模块切换 `mode="instant"`**（`AppShell.tsx:660,723`） | 主内容区切页升级为极轻 `120ms` 合成层透明度+4px 微移入场（非活跃面按保活策略处理，见 [performance-engineering.md](./performance-engineering.md)），降动效时直切 | 验证连续快速切 5 个模块不残影、焦点按规则落位、不阻断未保存离场守卫 |

---

## 三、`dev-ui-motion` 12 类离线微交互严格裁剪落位表（解决 M12/F46）

所有片段均已核实存在于 `.agents/skills/dev-ui-motion/assets/components/`，并逐项剥离演示外壳与非合成写法：

| 编号 | 目标场景 | 源码出处（已验证存在） | 严格裁剪改造要求（防止性能与语义事故） | 降动效与核心验收 |
| --- | --- | --- | --- | --- |
| **01** | **分段控件**（笔记三视图、首页任务筛选、插件子页签） | `navigation/animated-background/script.js:1`（`@part animated-background`） | 原脚本第 46 行直接写 `plate.style.width`；**改造为**：切换时一次性测量新旧边界，全程仅用 `transform: translateX() scaleX()` 纯合成滑动，且只跟随已提交选择（禁悬停抢跑）；保留原键盘方向键语义，隐藏恢复/换行/字体加载后重算 | 降动效瞬时换底；验证不破坏原有分段键盘导航 |
| **02** | **开关（`ChoiceSwitch`）** | `feedback/everyday-actions/script.js:301-309`（`@part stretch-switch`） | 原 SVG 改写几何宽度；**改造为**：外层 44px 触控命中框绝对不动，仅内部滑块用短时 `scaleX` 微弹性提示；严格对齐 `PluginCenterModule.tsx:157-215` 语义：**仅当启用选择未保存失败时回退开关；若启用选择已保存但插件启动失败，开关保持打开状态并展示运行失败与重试启动；结果未知先重读状态** | 降动效滑块直落；验证保存失败回退、已保存但启动失败保持打开、以及未知结果重读 |
| **03** | **发送与提交按钮** | `feedback/everyday-actions/script.js:451-462`（`@part submit-ring` / `send-arrow`） | 原素材改宽；**改造为**：固定按钮宽度与焦点不位移，仅内部固定图标槽展示 `idle → pending 旋转 → committed 勾`；**严格区分“未受理（可重试）”“部分成功”“结果未知（按该能力的原业务标识如邮件 `draftId+revision`→`mail.outbox.list/status` 或持久意图查 `/api/v1/operations`，禁盲目重发）”**，绝不用抖动替代清晰错误文案 | 降动效静态图标+文案；验证慢请求、取消、晚到响应与双路径未知态回查 |
| **04** | **复制反馈** | `feedback/everyday-actions/script.js:486`（`@part copy-roll` + `label-roll`） | 仅在剪贴板真实写入兑现后触发反馈，不掩盖系统权限拒绝；**桌面端**联动 30s 串行定时清空倒计时，**Web 端**如实标注无法在关页后强制清空并提供手动清理按钮；读屏文本绝对不含秘密明文 | 降动效原位换 Check；验证连续复制后旧定时器不误清最新内容 |
| **05** | **保险箱锁定/解锁** | `feedback/everyday-actions/script.js:760`（`@part hinge-lock`） | **安全优先顺序**：锁定时**先同步卸载/清空一切敏感明文 DOM 与内存**，再播放图标扣合，绝不因等动画延迟隐藏密码；解锁须等认证与代次校验全部有效后才进入工作区 | 降动效静切开闭锁；验证认证失败不播放开锁 |
| **06** | **数字变化**（KPI / 账本余额） | `typography/sliding-number/script.js:41,75-87`（`@part sliding-number`） | **克制使用**：高频秒表、未读连发和长列表余额默认直接 `tabular-nums` 更新（避免每秒重排逐位 DOM）；仅对单次明确业务变化（如完成任务 KPI +1、记一笔汇总变化）施以短滚动，保留负号、币种、小数精度与读屏最终业务值 | 降动效直接更新数值；验证跨零、进位与大金额不挤邻列 |
| **07** | **完成勾选、收藏星标、置顶** | `feedback/everyday-actions/script.js:356,637,819`（`@part check-mark`、`favorite-star`、`pin-lift`） | 严格由真实状态驱动，连点按顺序可复核、失败回滚；行内操作按钮与整行选中点击严格隔离，绝不双触发 | 降动效静切；验证高频连点与键盘空格激活 |
| **08** | **快捷新建浮层** | `overlays/morphing-popover/script.js:1`（`@part morphing-popover`） | 接入项目现有层栈、锚点定位与草稿守卫；打开浮层不破坏编辑器选区，触发器被卸载时提供安全回焦后备，Esc 仅关闭最顶层 | 降动效 80ms 淡入；验证 Esc 层栈与草稿保留 |
| **09** | **局部面板搜索展开** | `inputs/toolbar-dynamic/script.js:1`（`@part toolbar-dynamic`） | **剔除原脚本 99–106 行演示 `postMessage` 桥**，仅提取展开/收起交互逻辑；IME 组合输入期间按 Esc 优先交由输入法取消选词，清词、收起与焦点归还三动作分离 | 降动效直接显隐输入框；验证中文选词不误收起 |
| **10** | **通知铃铛与刷新同步** | `feedback/everyday-actions/script.js:723,745`（`@part bell-notify`、`refresh-turn`） | 铃铛**仅对真实新到达未读事件**轻摆一次，历史重放与旧邮件回流绝不摆动；长耗时同步超 10s 自动转为低耗静态进度提示，隐藏页立即暂停旋转绘制 | 降动效静态红点/图标；验证旧信回流 0 摆动 |
| **11** | **卡片微聚光（可选低优）** | `cards/spotlight/script.js:1`（`@part spotlight`） | 原脚本 47–60 行直接写 `left`/`top` 违反合成层原则；**策略**：可先省略；若保留，必须重构为纯 `transform: translate3d()` 合成层、仅精细指针单卡命中生效、滚动/缩放立即失效坐标，E3 绘制超预算即彻底移除 | 降动效与触屏默认关闭 |
| **12** | **真实传输进度** | `progress/matrix-upload/script.js:1,30`（`@part dot-progress`、`matrix-check`） | **严格限定落点**：**仅挂载于具备真实字节进度的传输场景**（SFTP 上传下载、Vault 数据包导入导出），绝不用于无字节进度的插件开关或自动化计划！剥离原脚本 162–219 行模拟循环；未知总量时展示不定态进度，区分传输、校验、落盘阶段及取消/失败/续传恢复 | 降动效静态进度条+完成勾；验证取消与断点续传状态 |
