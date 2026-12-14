# v0.0.1 实机反馈修复实施计划

本计划覆盖 9 张反馈图和 R1–R7。两轮访谈已确定 D01–D13。当前进入 P00 的离线走查和原型版本确认。P01–P05 的实施以前述确认记录为前提，P06 由 Lead 在同一 Linux 候选上整合验收。[行为规格](spec.md) · [原始反馈](source/feedback-2026-12-01.md) · [决策记录](decisions.md) · [技术审计](audit.md) · [原型确认记录位置](prototype-review.md)

| 实施票 | 直接前置与所需产物 | 交付物 |
| --- | --- | --- |
| [P00 离线原型与用户确认](tasks/P00-prototype-confirmation.md) | 无前置票，输入为已定行为与反馈图 | 五页离线原型，Lead 的逐页记录、版本指纹及用户确认范围（全体 R） |
| [P01 桌面窗控与全仓选择框](tasks/P01-window-chrome-and-select.md) | P00 窗控/选择框画面确认 | 模态遮罩合成、两排热区验证、82 文件与九处 CSS 的 Select 核对及月/年选择器量测（R1、R2） |
| [P02 工作台单一全局时区](tasks/P02-unified-global-timezone.md) | P00 时区、账本与导入画面确认 | 全局设置贯通表单、Engine、未来调度与所有账本日界，两个来源时区例外（R3） |
| [P03 列表行首仅三态菜单](tasks/P03-tasks-single-status-entry.md) | P00 任务菜单及禁用状态确认 | 删除完成圆圈与只读仿圆，三态菜单、键盘、真实状态写入及其他入口回归（R4） |
| [P04 派生 Space 与实时终端](tasks/P04-homecli-derived-spaces-live-terminal.md) | P00 机器目录、两个打开入口、保存与退出画面确认 | 同机归属与持久化、主区真实 PTY、受控附着/租约/断线，清除只读预览及标记（R5、R6） |
| [P05 SSH 文件与五个相邻面板](tasks/P05-ssh-files-and-panels-redesign.md) | P00 两个文件入口、归档及五面板确认 | 单行地址栏/操作栏、按需菜单及文件操作，五个面板各自的实际动作与回执（R7） |
| [P06 Linux 同一候选验收](tasks/P06-linux-candidate-acceptance.md) | P01、P02、P03、P04、P05 的实现、单测记录和可运行 E2E 全部整合 | 同一候选的 Linux 桌面/独立 Web 结果、原型对照、几何与业务副作用证据，单列用户实机项（全体 R） |

**依赖与接续。** 当前可推进 P00。Lead 将本版本交由用户确认并记录答复后，五张模块票均具备行为前提。可按可用检出、内存与写权分批推进。未来 P06 检查图 2/4 的任务菜单/下拉、图 8/9 的下拉/业务时区移除以及 SSH 重做后裸选择器的组合结果。模块票交接时登记候选提交、已跑单测及待 Lead 执行的 spec/用例名。票内清单和对应的同名报告承载实际进展。[P00 当前接续点](tasks/P00-prototype-confirmation.md) · [各票验收记录](evidences/)

<a id="ownership"></a>

## 并行归属与共享文件互斥

每张票由一个实施者负责纵向交付。同一文件在同一时段只有一个写入者，即使分属不同 worktree 也由 Lead 排队。下表按文件内实际职责确定交接顺序。写入者完成对应差异并交出可恢复提交，下一位从含该差异的基线继续。等待写权时可做本票其他文件。P06 是全体验证的汇合点。

| 文件或模块 | 唯一写入职责及交接 |
| --- | --- |
| 桌面窗控、Dialog、`shell.css`、`view-etc.css` | P01 负责 R1 和共享/局部 Select 校正。`DateFields.tsx:144` 的月/年选择器由 P01 专项核验，P02 只接时间语义与相应测试。共用日期文件确需修改时先 P01 后 P02。 |
| `core.css`、`ui.tsx`、`tasks.css`、`tw.css` | P01 先处理选择框与 25px 原生回退并交出这些文件。P02 在 `tw.css` 删除 `.hu-schedule-zone` 并交出。P03 在自己的提交中连同 TaskRow 删除 CompletionCircle/Props、失用样式和多余行首列。保留仍有其他调用的样式。 |
| 九处 Select 局部覆盖、82 文件调用清单 | P01 负责全表核对且优先修改共享层。模块 CSS 中确需的 Select 调整先由 P01 提交。再交 P02 的账本/自动化、P03 的任务、P04 的 homecli、P05 的 SSH 视图差异。P01 在相关 TSX 优先只读，仅在公共 CSS 无法处理且已取得该文件写权时修正调用。集成后由 P06 对已移除、新增或改名的控件重核清单。 |
| 设置契约、`apps/engine/src/boot.ts`、计划/账本 DTO 与相关调用 | P02 负责动态 getter、通知刷新、时区 API 和下游一次性切换，覆盖夹具与样例。P04 复用 Boot 现有终端 WS 路由，控制授权写在 homecli。任务表单的共享日程部分归 P02，列表状态部分归 P03。 |
| homecli / SSH | P04 独占 homecli 的机器、Space、实时 Agent、终端桥和画布。P05 独占 SSH 文件与五面板及 SSH 样式。各自复用宿主、终端、文件能力与设计系统，公共 Select 按 P01 的契约接入。 |
| Playwright 与产物记录 | P01 负责窗控/Select。P02 负责时区、账本/自动化及全仓旧时区入参。P03 负责列表 checkbox/a11y。P04 负责 homecli。P05 负责 SSH。共享 `shell.spec.ts` 等按具体用例先 P02 后 P03，其他跨模块夹具同样先交接口修改，再交功能票。P00 写原型的执行者只写 `prototype/`，Lead 写 `prototype-review.md`、组织浏览器/E2E 并作最终签收。 |

## 来源与旧 Change 边界

以 `main@a0ffef81` 为调查基线。旧工作台的任务双入口和就地改时区、#19 范围内的旧预览卡、#20 范围内的旧工具区由本 Change 的对应决定接替。旧目录只读，#18 知识记忆及其他模块的合理信息折叠不在本次视觉治理范围。采用本仓已有布局、组件与引擎能力。上游源码固定提交和具体复用位置见 R1、R5、R7。删除旧入口/状态/能力及过时断言，遵守项目未发布不做兼容约定。[旧工作台](../bug-fix_2026-11-30-workbench-ux-repair/spec.md) · [#18](../feature_2026-11-29-issue-18-knowledge-memory/spec.md) · [#19](../feature_2026-11-30-issue-19-homecli/spec.md) · [#20](../feature_2026-11-30-issue-20-ssh-workbench/spec.md) · [上游与审计索引](../../../../../tools/herdr-core/2026-12-01-v001-ux-fixes-change/t24r/report01.md)

## 验证责任与验收终点

- **资源调度。** Lead 先查 `git worktree list --porcelain`、`hc ls` 与进程列表。全机至多 4 个检出（含主检出）、7 个 Agent CLI（含 Lead），worker 不再派发。开检出/Agent/定向单测前系统与各有限父 cgroup 均须剩余 ≥12 GiB，E2E/开发服务器/构建/全仓检查等重负载须 ≥20 GiB。相关各卷 ≥40 GiB 可用，磁盘使用 ≤85%、inode 使用 ≤90%。一次只跑一个验证或重负载。资源不足排队，运行中低于 6 GiB、出现 OOM 或磁盘越线时按项目规则停止本任务重负载。[项目规则](../../../../../../../AGENTS.md) · [资源依据](../../../../context/environment.md)
- **模块实施。** 根目录逐次 `pnpm exec vitest run <一个受影响测试文件>`。实施者只写 E2E，交出路径、用例名、前置条件和未运行项。受影响页面的实际截图、E2E、构建/打包/全仓检查统一由 Lead 串行负责。全仓类型检查按包串行，Vitest 至多 3 worker，Playwright 固定 1。
- **候选验收。** Lead 回收已完成 worker 后，在同一候选、一个验收检出中串行验证。P06 收口九图与 R1–R7，按交付要求将完整套件集中各跑一次。实测证据附候选标识、命令、实际输入输出、截图/日志位置及失败/复验/跳过情况。将结果写入七份同名报告，整合结论写在 P06 报告。过程原件归 `temp/dev/2026-12-01-v001-ux-repair/`。本 Change 根目录不建 `evidence.md`。[验收总票](tasks/P06-linux-candidate-acceptance.md) · [整合报告](evidences/P06-linux-candidate-acceptance.md)
- **用户实机。** Windows DWM/DPI 与原生命中、macOS 交通灯/全屏、真实 SSH 主机与密钥、真实远端 hc 机器分别列为用户自测。用户反馈若触发 R1 二号方案，按 P01 修复并复验。Linux 结果与正式多平台发布分别记录，本阶段交付止于约定的文档与原型确认流程。
