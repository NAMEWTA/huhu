# 原型走查与用户确认（HUHU 产品完美化重构）

> 本记录位于 `prototype/` 目录之外，用于登记可恢复的固定原型版本、目录 SHA-256 指纹、场景覆盖、真实浏览器走查证据与待用户确认的 Q1–Q8 产品取舍。**未收到用户针对本版本的明确回复前，严禁将本原型记为已确认。**

---

## 入口与依据

- **原型入口及打开方式**：
  - 本地零依赖直接打开：`file:///D:/Document/code/huhu/.agents/skills-hub/dev/changes/2026-12-22-product-perfection-overhaul/prototype/index.html`（直接双击或在 Chrome / Edge / Firefox 打开，无需起本地服务器、零外部 CDN）。
  - 点击页面右下角浮动胶囊 **「原型控制台 · Q1–Q8 / 8主题 / 压力矩阵 ▲」** 可随时展开/收起独立调试条（收起时不占用产品顶栏、底栏或编辑区高度）。
- **本次需求与经 Codex 四轮对抗性审查 `GO` 的最终文档（12 份合并 SHA-256：`200be7bec7ee5217cd97df806479b7b49afa27d6a2c3c215c79e4f1bf1b30d74`）**：
  - 总览与规范：[README.md](./README.md) · [brief.md](./brief.md) · [spec.md](./spec.md) · [decisions.md](./decisions.md) · [roadmap-and-prototype-plan.md](./roadmap-and-prototype-plan.md)
  - 体验、视觉与动效：[ui-audit.md](./ui-audit.md) · [design-system-v2.md](./design-system-v2.md) · [motion-and-microinteractions.md](./motion-and-microinteractions.md) · [plugin-experience-blueprint.md](./plugin-experience-blueprint.md)
  - 性能与架构：[breakthrough.md](./breakthrough.md) · [performance-engineering.md](./performance-engineering.md) · [architecture-and-code-audit.md](./architecture-and-code-audit.md)
  - 对抗性审查证据链（全 4 轮）：[R1](./adversarial-review-codex.md) → [R2](./adversarial-review-codex-r2.md) → [R3](./adversarial-review-codex-r3.md) → [R4 (GO)](./adversarial-review-codex-r4.md)
- **完整资源版本与 SHA-256 内容指纹**：
  - 仓库基线：`main` · `HEAD 85b92d71173942c8f0127d5af38023515f997a15`（产品基线 `81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1` / `v0.0.23`，零产品源码改动）
  - 计算命令：`node .agents/skills/dev-prototype/scripts/fingerprint.mjs .agents/skills-hub/dev/changes/2026-12-22-product-perfection-overhaul/prototype`
  - **资源包 SHA-256**：`32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`（共 8 个文件，零外链）：
    - `index.html`: `b2e0fbd868e0c88ee8df22b888c49c9b23bbd83b2167593ac1b36120e9460f98`
    - `styles.css`: `b312da9dcddd3805d7b63356a6b908d0eff780c657cd64c2383ffa6492b7a121`
    - `data.js`: `9832021991b144b0a1aa4221383b31a1bd2a8500fef8f80e16ed3aaf472c06ad`
    - `motion.js`: `f4f10a5fcd8635802eb177ee53be70c3b1d537762882181dfb324cb005ea9c7e`
    - `views-core.js`: `e58a6f375bdfe42d11dc20759376933130ce7606814eae16c6322b0eb5776877`
    - `views-business.js`: `7419380389caa0b66d06a2cc8d3485e9b92d4f5ce5ff9bb5751f3d4ff961a3a2`
    - `views-ops.js`: `d01d87c933fc8a303fe791b79d3b50dcb884e3413d0f7c0df2fb71bbe0cc4a1e`
    - `app.js`: `3340c4bb34f302977009dd03ac1f393bb118bec6b96d9fbed9fd14d2c85c7698`
- **继承的项目基线与规范**：
  - 真实品牌图标来自 `assets/brand/huhu-mark-mono.svg`（内联 SVG）；
  - 4 套主题（Claude / Apple / Notion / Vercel）× 亮暗（8 态）继承 `packages/ui/src/themes/{claude,apple,notion,vercel}.ts` 品牌基因，并按 [design-system-v2.md](./design-system-v2.md) 修正暗色阶梯单调性、色温污染与 Q3-A/Q3-B 正交材质；
  - 动效原语基于 `.agents/skills/dev-ui-motion` 裁剪去壳改造（`animated-background` 纯 `transform`、`stretch-switch`、`submit-ring`、`copy-roll`、`hinge-lock`、`sliding-number`、`bell-notify`、`dot-progress`/`matrix-check` 仅用于真实字节传输）。
- **模拟内容与无法由 HTML 原型证明的后台约束**：
  - 原型全部使用内存中可确定性重置的虚构资料库（零真实磁盘写入、零真实剪贴板覆写、零真实外发邮件/SSH/Git 推送）。
  - 以下硬性约束**无法由静态 HTML 证明**，实施与验收阶段必须按 [spec.md](./spec.md) 与 [performance-engineering.md](./performance-engineering.md) 在真实仓库实测：受限检索 BM25 等价性（K01）、单写者锁与 5 类存储 × 7 种故障矩阵（K09/K10）、Desktop `minify` 与双入口独立 CSP/ASAR（K11）、E1–E3 冷启/L3 热读/INP/600 MiB RSS 指标、Windows 隔离桌面原生命中/DPI 及三平台安装包与 Linux 服务端验收。

---

## 需求与场景覆盖

| 需求 / 视图组 | 页面入口与分支 | 可真实操作、状态变化与可见结果 | 取消 / 异常 / 恢复闭环 | 实际原型源码定位 | 生产验证或未覆盖项 |
| --- | --- | --- | --- | --- | --- |
| **P1 · 启动页、Web 登录与导览** | P7 → `P1 桌面启动` / `P1 Web登录`；Q4-A/B 切换 | 桌面 8 态实时主题预览、打开/新建/导入、Q4-A 一键受管示例（展示受管路径/编辑/另存正式库）与 Q4-B 先选目录、本进程最近列表/首次空态切换、平台 `<kbd>` 导览弹窗；Web 独立登录页（无桌面目录选择器）、身份切换与深链恢复 | 示例缺失、非空目录提示、锁冲突只读打开、取消目录选择、Q4-A 另存失败留原副本与重开选择（续用原副本/递增新建 `demo-02`）；Web 有稿退出 4 选项（取消/保留/导出/清除）、过期重登与 `alice`/`bob` 草稿隔离 | `views-core.js` (`renderLaunchPage`, `renderWebLoginPage`)；`app.js` (`launch-*`, `web-*`, `demo-*`) | 真实 Electron `startup-vault.ts` 与 OS 目录拾取器在实施期测 |
| **P2 · 首页工作室** | 默认进入 / 左侧 Rail `首页` | 合并头、4 张 KPI 卡（勾选任务触发 `sliding-number` 滚动）、默认 4 卡 + 按需添加习惯卡、`今天/全部` 滑动分段、SVG 环形专注计时仪、自定义看板（上下重排与显隐开关） | 自定义取消保留原排序、保存后切走回读一致；任务插件停用占位与一键重新启用找回；双端修订冲突与统计失败重试；0 卡空态与长库名截断 | `views-core.js` (`renderHomeView`)；`app.js` (`home-*`) | 真实 `home.summary` 并发时间线待 E1 实测 |
| **P3 · 壳层与知识库（Notes）** | 顶栏 + Rail + `知识库`；Q1/Q5/Q6/Q7 正交切换 | Q1-A（3 层合并）vs Q1-B（独立 Tab 行）与 Q5-A/B 任意交叉组合；Q6-A（悬浮覆层+图钉，材质服从 Q3）vs Q6-B（原位）；Q7-A（矢量日月）vs Q7-B（像素粒子）；唯一 AppMenu 与 `+` 保留编辑器选区；独立首页与 Vault 切换；4 槽保活 LRU（含当前页，终端独立常驻）；文件树递归标签计数、行内菜单不压边框、紧凑行内 `tags`、批注单击直删、**实时预览/阅读/源码三视图内联查找（`Ctrl+F`）** | 4 槽全受保护时开第 5 页触发结算弹窗（取消留原页还焦 / 释放 1 槽打开）；阅读与只读模式禁替换但查找完整可用；纯文本严格区分 `GB18030` 编码错误与 `CRLF+LF` 混合换行 + `Mod+S` 与未知写回执恢复；主题保存失败回滚；只读新建目录按 `canCreate` 禁用 | `app.js` (`renderTopChrome`, `renderStatusBar`, `navigateModule`)；`views-core.js` (`renderNotesView`)；`styles.css` (`@layer layout`) | 真实 Windows `HTCLIENT` 原生命中与 `window-chrome.spec.ts` 需隔离桌面实测 |
| **P4 · 搜索与命令面板** | 顶栏搜索 / `Ctrl+K`；Q2-A/B 与 Q3-A/B 切换 | Q2-A（640px 居中模态）vs Q2-B（480px 右上非模态）；两案共享 `> @ # :` 四前缀 + 字面转义（`"@架构"`/前导空格）+ 单字汉字 + 实体图标 + `<mark>` 高亮 + 保留既有候选时的持续顶部进度条 | 编辑器与邮件内搜局部 `Mod+K` 优先让位；先慢后快丢旧响应竞态保护；搜索中失权即时撤除命令面板与目录树中的受限文档；IME 组合防误执行；断连行内重试；Esc 精准回焦；Q3-B 下无毛玻璃用不透明底衬 | `views-core.js` (`renderCommandPalette`)；`app.js` (`computeCommandResults`, `runCommandQuery`, `keydown`) | 真实 10,000 笔记分区 FTS5 BM25 延迟待 E2 实测 |
| **P5 · 通知灵动岛与统一浮层** | 顶栏正中胶囊 `通知`；P7 可开拖动区边界标线 | 胶囊 0.0px 精确居中并保护两侧拖动区；顶部抽屉列表自由竖向滚动、单条/全部已读、清除已读、来源跳转；`ActionMenu` 0ms 同步派发打开二级重命名弹窗并交接焦点 | **仅底部抽屉把手支持垂直上滑收起**（横滑 0 位移、正文不误关）+ 显式关闭按钮；新未读轻摆铃铛 vs 历史回流 0 摆动；已读写入失败回滚；来源模块不可用提示；弹窗遮罩“内按外放不误关” | `views-core.js` (`renderIslandDrawer`)；`app.js` (`bindIslandDragHandle`, `pointerdown/click`, `exec-action-menu`) | 触屏惯性手势与多窗口层栈待实机复验 |
| **P6-A · 核心业务（Safe / Tasks / Ledger / Plugins / Automations）** | 左侧 Rail / P7 快捷直达；Ledger 支持 **Q8-A/B/C** | ① **Safe**：`hinge-lock` 先清敏再扣锁、改主密码双框校验、显隐与高熵生成、Desktop 30s 倒计时 vs Web 手动清空；② **Tasks**：新任务手动确认新建、已有任务保留失焦受控保存、可视化字段级冲突对比；③ **Ledger**：同一旧账样本下 Q8-A 清派生索引回读 vs Q8-B/C 拒直读不覆盖并列 CSV 损失 + 各自新格式样本，新增回读与单删 5 秒跨页撤销；④ **Plugins**：`ChoiceSwitch` 严守 K06 与四维状态；⑤ **Automations**：行内暂停、计划名历史搜索 | Safe 锁后晚到详情按代次丢弃、复制被拒恢复、旧环/损坏拒开；Tasks 撤权拒写、Web 切换身份旧稿隔离与原身份重连先查 `intentKey`；Ledger 切至 Notes 第 4 秒撤销、版本冲突拒删、换库结算与独立 Git 开关；Plugins 保存失败回退 vs 已保存启动失败保持打开+重试启动、未知重读、外部摘要重信；Automations 终端审批拒绝与上游失权来源回读 | `views-business.js` (`renderSafeView`, `renderTasksView`, `renderLedgerView`, `renderPluginsView`, `renderAutomationsView`)；`app.js` (`startLedgerSingleDelete`, `plugin-toggle`) | 真实 `safe` 加密对象 GC、`ledger.sqlite` 派生索引与 `PlanDatabase` 调度待实施期实测 |
| **P6-B · 全业务补齐（Mail / HomeCLI / SSH / MCP / Versioning / 设置与无桥接恢复）** | 左侧 Rail / P7 快捷直达；设置页触发 K08 恢复页 | ① **Mail**：富文本加粗+链接双轨预览、密送/附件、>2 MiB 占位按需下载、自发自收、K06 未知发信按 `draftId+revision` 查 outbox 找回 `operationId`；② **HomeCLI & SSH（严格独立）**：HomeCLI 启动草稿/受控回答/观察模式 vs SSH 信任指纹/跳板/每主机本地书签隔离/**5,000 行虚拟 SFTP（仅渲染 18 DOM 行）**/`dot-progress` 可控断点续传/弹出归位；③ **MCP**：3 页签、脱敏 stderr、配置指纹绑定与重授、Web/工具密钥分离；④ **Versioning**：受控历史还原、**K02 显式 Git 范围预览（默认不勾选账本/MCP）**、包导出；⑤ **设置与恢复**：1920px 外缘滚动 + **独立桌面无桥接恢复页（K08）** | Mail 授权取消重进、旧信回扫 0 摆动、草稿+分栏双脏离开守卫、未知态禁盲目重发；SSH 中断续传跳过已传偏移；MCP OAuth 取消重登与委派到期拒权；Versioning 遗忘墓碑拒还原与导入遇同名拒覆盖；无桥接恢复页重载失败重试、成功回原模块与三选项关窗（保留窗口 / 重新加载工作台 / 未确认保存，仍关闭） | `views-ops.js` (`renderMailView`, `renderHomecliView`, `renderSshView`, `renderMcpView`, `renderVersioningView`, `renderSettingsView`)；`views-core.js` (`renderRecoveryScreen`) | 真实 SMTP/IMAP/Graph、真实 xterm/SSH socket、真实 Electron `window-error-page.ts` 与 `check-ok-css` 待实施期实测 |
| **P7 · 独立对比与压力调试条** | 右下角浮动胶囊 `原型控制台` | 一键切换 P1–P6 全部子视图、Q1–Q7（A/B）+ Q3-Mono（A/B）+ Q8（A/B/C）、8 态主题、3 密度、3 字号、5 视口（自适应/375/820/1280/1920）、3 动效态（共 864 基础态 / 576 折算态）、故障注入与确定性重置 | 重置保持调试栏展开便于连续对比；收起时位于底栏上方不遮挡产品状态栏 | `app.js` (`renderP7Controls`, `p7-*`)；`styles.css` (`@layer demo`) | 全矩阵组合人工抽样走查，未穷举全部 864×Q 排列 |

---

## 实际走查

- **检查的版本、日期、浏览器与视口 / 主题**：
  - 版本：本记录所载 SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`
  - 日期：2026-12-22（UTC+8）
  - 浏览器：本机无头 Chromium `151.0.7922.34`（Playwright `@playwright/test` 驱动，无桌面抢占，直接加载 `file:///.../prototype/index.html`）
  - 实测视口与主题组合：`1280×860`（Claude Light / Vercel Dark Q3-A / Apple Dark Q3-A & Q3-B）、`375×812`（Notion Dark + 触摸 44px 密度）、`1920×1080`（设置页外缘滚动验证）。
- **实际操作和断言结果（50 / 50 项通过，0 控制台错误，0 页面异常）**：
  - 全部 50 项真实点击/输入/键盘/拖拽/断言通过（详见下方走查验证项），包括：`Q1-A` 通知灵动岛水平居中偏差 `0.0px`；首页 KPI 递增、自定义取消保留与保存持久化；`Q4-A` 另存失败保副本与重开选择弹窗；Web 独立登录页 `alice`/`bob` 草稿隔离与 4 选项退出；`Q1-B` + `Q5-A` 正交组合；Notes 阅读模式内联查找（禁用替换、高亮命中）、GB18030 与混合换行分列、批注直删、编辑器内 `Mod+K` 让位；CommandPalette 实时撤权同时清除候选与目录树、`Q3-B` 实测 `backdropFilter === "none"`；通知抽屉把手垂直上滑关闭与遮罩内按外放不误关；4 槽受保护 LRU 开第 5 页触发结算与释放；Plugins `K06` 保存后启动失败保持开关打开+重试启动；Ledger `Q8-A/B/C` 对照与单删 5 秒宽限切至 Notes 仍可跨页撤销；Safe 改密不一致拦截与锁后晚到丢弃；Tasks 可视化冲突对比；Mail `K06` 未知发信禁盲目重发并通过 `draftId+revision` 找回 `op-mail-recovered-4410`；SSH 5,000 行 SFTP 仅挂载 18 个 DOM 行与可控字节中断；Versioning 默认未勾账本与墓碑拦截；Desktop 无桥接恢复页失败重试、三选项关窗深色高对比弹窗与成功回原目标；`375px` 零横向溢出且顶栏无重叠；`1920px` 设置滚动容器宽 `1866px` 贴紧外缘。
- **截图补充证据位置（全部 10 张已逐张目视审查）**：
  - `D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-product-perfection-overhaul\prototype-walkthrough\`（`01-home-claude-light.png` 至 `10-mobile-375-notion-dark-touch.png`）
- **首轮目视审查发现的 5 项视觉问题、修复与复查**：
  1. 无桥接恢复页关窗确认弹窗继承了浅色模式白底配深色模式浅字 → 已在 `styles.css` 为 `.hu-recovery-screen .hu-modal` 锁定独立深色高对比配色（`rgb(29, 33, 41)`），复查截图 `09` 清晰锐利。
  2. `375px` 窄屏下 `.hu-grid-2` 未折叠为单列且 Vault 胶囊碰撞中心通知胶囊 → 已在 `@container huhu-app (max-width: 820px / 480px)` 补齐 `.hu-grid-2` 单列与 Vault 图标折叠，复查截图 `10` 与断言均 0 重叠、0 溢出。
  3. 页内点击重绘时重复触发 `.anim-page-in` 导致截图 `07` 与页内操作出现瞬时透明度闪动 → 已在 `app.js` 改为仅跨视图/跨模块导航时触发入场动效，复查截图 `06/07/08` 清晰无闪烁。
  4. 分段控件 `.hu-segmented-plate` 1px 宽元素缩放拉伸边框导致 `阅读` / `Q8-C` 选区偏移 → 已改为激活项实底卡片 + 纯 `transform` 2px 底部强调滑动条，复查截图 `01/03/06` 对齐精准。
  5. 右下角 P7 调试胶囊原位置遮挡底栏右侧控件且 Q1-A 左栏略挤中心胶囊 → 已将 `.p7-fab` 上移至底栏上方（`bottom: 34px`）并为顶栏左右轨道增加 `overflow: hidden`，复查截图 `01` 中心偏差 `0.0px`、底栏右侧 100% 无遮挡。
- **未执行的检查与边界**：
  - 未在真实 Electron 窗口、macOS、Linux 或真实手机触控屏执行走查；未对 864×Q 全部组合做穷举截图；模拟传输/同步/检索未连接真实后端。

---

## 用户反馈与确认

2026-12-23 接续时用户明确确认采用 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd` 覆盖的体验，放行本计划和全部 24 票。两项 Change 冲突按 A 处理。实际界面仍需按原型对照验收。

### 规划期记录

尚未获得本版本的最终实施放行确认（仅已完成 8+1 项推荐分支方向选定；按用户指示，待全部 Change 文档、计划与票据准备就绪并获用户明确确认后，方可开始代码实施）。

- **用户反馈来源、时间和原话**：本会话用户回复（2026-12-22 16:48 UTC+8），原话：“`/dev-plan 形成相关的task 先不进行代码实施「直到所有文档文件完成 change已经准备好」我确认之后。这些都按你的推荐。`”
- **用户实际选定的分支范围**：全部 8+1 项推荐方向——**Q1-A、Q2-A、Q3-A、Q3-Mono-A、Q4-A、Q5-A、Q6-A、Q7-A、Q8-A**（见 [decisions.md](./decisions.md) B 节）。
- **明确认可的范围**：8+1 项方案方向按推荐锁定，并授权生成 `plan.md` 与 `tasks/` 全量垂直切片票据。
- **尚未最终确认 / 仍暂停代码实施的范围**：整套 Change 文件（含 12 份架构设计文档、离线原型 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd` 的实际交互体验细节、`plan.md` 及 24 张 `tasks/` 票据）的最终核对与代码实施放行授权。

---

## 规划时的修订与交接

- **当前有效授权范围**：已完成全套 12 份文档（4 轮对抗审查 `GO`）、离线交互原型（`prototype/` + `prototype-review.md`）、[plan.md](./plan.md) 与 `tasks/01`–`tasks/24` 全部垂直切片票据；**严格零产品代码修改**。
- **下游交接指引**：待用户审阅全部 Change 文档与原型并明确给出实施放行确认后，可立即沿 [plan.md](./plan.md) 的无阻塞工作前沿启动（Wave 0 `01` 基线采集与 Wave 1 独立无阻塞切片 `02/03/04/06/08/10`），Wave 3–4 UI 切片严格对照固定指纹原型 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd` 落地并在 Linux 真实桌面并排截图终审。
