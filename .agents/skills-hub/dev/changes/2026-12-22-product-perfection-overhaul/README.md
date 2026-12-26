# Change：HUHU 全面完美化重构（审美、交互、极限性能与架构边界）

- **Change ID**：`2026-12-22-product-perfection-overhaul`
- **创建日期**：2026-12-22（终稿就绪版：经 Codex `gpt-6.3-astra max` 四轮对抗性审查 [R1](./adversarial-review-codex.md)→[R4 (GO)](./adversarial-review-codex-r4.md) 30/30 缺陷与 60/60 事实全部闭环；用户已选定 Q1–Q8 + Q3-Mono 全部推荐分支）
- **当前状态**　用户确认固定原型与全批实施，进展见[总编排](../2026-12-22-workbench-delivery-program/program.md)与[24 张原票及实测报告](evidence.md)。
- **基线版本**：HUHU `v0.0.23`（产品提交 `81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1`，仓库 HEAD `85b92d71173942c8f0127d5af38023515f997a15`，Electron `44.9.1` / Chromium `152` / Node `24` / Vite `8.3.7` / Vitest `3.2.0`）
- **激活方法论**：`dev-workflow`、`dev-breakthrough`、`dev-ui-design`、`dev-ui-motion`、`dev-prototype`、`dev-plan`、`dev-huhu-mode`、`zh-modern-web-guidance`、`tools-herdr-core`

---

## 一、统一统计口径与全仓基线（口径 S，v0.0.23 源码复核）

本 Change 全套文档统一采用**口径 S**：Git 跟踪的 `apps/`、`packages/`、`plugins/` 下各工作区 `src/**` 中的 `.ts` / `.tsx` / `.css`，排除路径段 `vendor`、`ok-globals.css`、`themes.generated.css`；行数按 LF 计。所有历史/待测运行指标均显式标注“待实测”，绝不以估算或单点字节推算端到端倍数（遵循 `AGENTS.md`）。

| 维度 | 源码与现存产物实证（口径 S） | 关键已证病灶与待测假设 | 目标上限（待 E1–E3 基线核准） |
| --- | --- | --- | --- |
| **源码规模与超大文件** | 口径 S 共 **1,237 文件 / 246,531 LF**（含 **78 份 / 23,799 LF CSS**）；> 950 LF 文件 **28 个**（最大 `HomecliModule.tsx` 3,019 LF、`shell.css` 2,785 LF）；按拟议红线统计：**59 个 TSX > 450L、17 个 CSS > 400L、51 个 TS > 500L** | 多处状态、弹层、业务引擎与样式耦合在单一巨型文件内，重构半径大 | 按状态所有权与领域边界分批拆解；先在首拆前完成 120 列重排并重建全仓行数基线后再锁门禁 |
| **既有构建产物入口体积** | 本机既有构建产物入口引用（各 22 JS + 2 CSS，十进制磁盘字节，不含后续动态块与字体）：Desktop **9,583,088 B（9.58 MB）**（未压缩，`index-ByZ6bpKd.js` 4,027,082 B / 104,090 LF）；Web **5,039,292 B（5.04 MB）**；`electron-builder.yml` 同时打包 `out/renderer` 与 `extraResources/web` | `apps/desktop/electron.vite.config.ts` 未开启 `minify: true`；10 个插件在 `workbench.tsx:6-16` 顶层静态导入（6 个 `defaultEnabled: false`；`LedgerChart` 已 lazy，入口 JS 无 ECharts）；尚未对正式安装包字节做运行期测量 | 入口 JS **≤ 600 KB gzip**、入口 CSS **≤ 120 KB 原始字节**（按宿主与首屏路径分列实取字节与字体）；保留桌面与 Web 独立安全信任边界与独立 CSP |
| **启动与大库瓶颈** | `boot.ts` 含 3 处目录枚举（其中 `VaultWatcher.start()` → `snapshot.ts` 默认对入选单链接可读 ≤1 MiB 文件算 SHA-256 截 16 位）；非委派且门控激活的成功 `notes.read` 中 `KnowledgeAccessGate.guard()` 最多触发 8 次；`SearchIndex` 受限搜索重建临时子库保证可见语料 BM25 隔离；`SemanticRepository` 无缓存每次 `scanKind` | 冷启动与 L3 万级库延迟的真实毫秒占比**待 E1/E2 实测**；任何缓存或索引改造都必须严格守住受限搜索 BM25 等价性、单写者锁所有权与撤权即时生效 | 待验目标：L1(200) ≤ 600ms / L2(2,001) ≤ 850ms / L3(10,000) ≤ 1,200ms；L3 门控检索 p95 ≤ 25ms、单读 ≤ 15ms、输入 ≤ 12ms、RSS ≤ 600 MiB |
| **审美、设计系统与交互** | 字阶集中在 `11–15px`（标题 `13px` 与正文相同，编辑器 `16px` 例外）；`shell.css` 有 71 处 `font-size: <N>px`；`themes/surfaces.ts` 共用暖中性状态色；7 个生成变量无自有 CSS 消费；`ActionMenu` 在 `onClosed` 后派发（默认 140ms / 降动效 80ms）；`SlideDrawer` 顶抽屉走横滑分支且裁切写死 42/30；`WorkbenchTourDialog` 露出 `Mod+Shift+N` 字面量 | 视觉主次、四主题质感分化与 Chrome 屏占比存在显著提升空间；**Q1–Q8 属于待用户拍板的产品取舍，不预设唯一答案** | 建立清晰 7 UI 角色 + 独立 Mono 字阶、4 主题高对比色温分化（严守 `theme.test.ts` 门槛）、零阻塞菜单响应与可打断合成动效，先在交互原型提供 Q1–Q8 现场对照 |
| **已证高危功能/安全缺陷** | Mail 富文本发信丢 marks/href 仅发纯文本、IMAP 过限大信跳过、自发自收会话漏显；Safe 改主密码缺二次输入；Ledger 宽限期卸载清计时器丢删除；Notes 纯文本编码与换行提示混用、阅读模式内置查找受限；Tasks 冲突展示原始 JSON；MCP 吞掉 stdio stderr | 每一项均已由源码直接证实，可直接作为高确定性修复切片推进 | 100% 附带失败用例与回归测试清零，严格区分**已证缺陷修复**与**需授权的范围变更**（如 Git 同步绝不未经同意默认外发账本/MCP） |
| **样式、边界与 CI 治理** | `css-duplicates-baseline.json` 88 项中仅 27 项仍重复（31 仅一次、30 未命中）；55 类名豁免、33 跨包豁免；7 个 `*-etc.css`（1,059 LF）；`@huhu/ui/git-history` 被 `versioning/engine` 反向依赖；`mail` 6 文件与 `ledger` 2 文件逃逸三层 lint；`ci.yml` Windows 超时设 330 分钟（`knip`/`format` 已限 Linux） | 豁免基线老化、插件引擎/UI 边界有漏洞、测试与脚本缺 TS 覆盖 | 逐条核对清零样式基线（动态类须渲染复验）、迁出 `git-history`、收紧 `oxlint`/`tsconfig` 边界，**不削弱外部插件隔离与权限约束** |

---

## 二、文档、原型与实施计划导航

| 序号 | 产物 | 核心内容与职责 |
| --- | --- | --- |
| 01 | [README.md](./README.md)（本文） | 统一统计口径 S、全仓实证基线、导航与工程宪法 |
| 02 | [brief.md](./brief.md) | 顶尖产品设计大师视角的体验诊断、北极星目标、已证缺口与不缩减边界 |
| 03 | [breakthrough.md](./breakthrough.md) | 第一性原理系统上限分析（源码事实、理论界限与待测 E1–E3 假设，无虚构倍数承诺） |
| 04 | [ui-audit.md](./ui-audit.md) | 全站 UI/UX 逐项证据审计（9 张截图实际像素与版本局限 + 源码精准行号 + 复验要点） |
| 05 | [design-system-v2.md](./design-system-v2.md) | Design System v2（7 UI 角色 + 独立 Mono、4 主题高对比分化、Q1–Q7 映射与零债 CSS 方案） |
| 06 | [motion-and-microinteractions.md](./motion-and-microinteractions.md) | 物理动效宪法、6 类交互缺陷根治、`dev-ui-motion` 12 类源码严格裁剪 |
| 07 | [plugin-experience-blueprint.md](./plugin-experience-blueprint.md) | 编辑器 + 十大插件逐项精修蓝图（B1–B10 精准修复、Git 显式预览、Safe 校验保护与 Ledger 跨页撤销） |
| 08 | [performance-engineering.md](./performance-engineering.md) | 极限性能与稳定性工程手册（5 类存储×7 故障验收表、受限检索 BM25 等价、WS 去重、单写者锁与双宿主边界） |
| 09 | [architecture-and-code-audit.md](./architecture-and-code-audit.md) | Monorepo 边界重构、应用层内置插件登记契约、28 个 >950 LF 文件清单与工程门禁 |
| 10 | [spec.md](./spec.md) | 总行为规格、全功能零缩减保留矩阵、零兼容直替边界与统一量化 SLO |
| 11 | [decisions.md](./decisions.md) | 决策台账：D-01–D-05 边界 + 用户已选定推荐方向的 **Q1-A～Q8-A 与 Q3-Mono-A** |
| 12 | [roadmap-and-prototype-plan.md](./roadmap-and-prototype-plan.md) | Wave 0–5 依赖重排路线图与 P1–P7 交互原型蓝图 |
| 13 | [adversarial-review-codex.md](./adversarial-review-codex.md) / [r2](./adversarial-review-codex-r2.md) / [r3](./adversarial-review-codex-r3.md) / [r4 (GO)](./adversarial-review-codex-r4.md) | Codex `gpt-6.3-astra max` 全四轮源码实证对抗性审查记录（最终 `GO`，0 Open / 0 Partial） |
| 14 | [prototype/index.html](./prototype/index.html) & [prototype-review.md](./prototype-review.md) | 离线零依赖全套可交互确认原型（SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`，无头 Chromium 50/50 断言通过）与走查确认记录 |
| 15 | [plan.md](./plan.md) & `tasks/01`–`tasks/24` | 经 `dev-plan` 拆解的 24 张垂直切片实施票据、依赖 DAG、写入边界、规格覆盖表与分波整合验收总计划 |

---

## 三、不可违背的工程宪法

1. **直接替换旧实现，零兼容包袱，绝不损用户文件**：内部代码、样式、契约与过期测试同提交直替并清理，不写兼容别名、双写或过渡开关；凡涉及用户业务数据（笔记、账本、保险箱密文、外部配置），不删用户文件、不静默改变默认外发范围、遇到损坏或不可读旧格式显式拒绝提示而非当空库覆写。
2. **功能绝对零缩减 + 安全不变量优先于性能优化**：受限搜索的隐藏语料 BM25 隔离、撤权到达上游前生效、写入结果未知先查原回执不换键重发、单写者锁持锁清理 PID、桌面/Web 独立信任边界与 CSP、外部插件子进程隔离与权限上限，均为不可妥协红线。
3. **事实与假设严格分离**：未运行基准前不宣称具体加速倍数；截图、静态扫描与离线原型模拟均不冒充真机运行或用户确认。
4. **先原型确认，后按波实施**：所有改变用户可见布局与操作的方案，必须先通过可离线体验的 `prototype/`（含 Q1–Q8 对照切换与异常恢复闭环）由用户针对固定指纹版本明确认可后，方可执行对应 UI 实施，并在 Linux 真机截图并排验收。
