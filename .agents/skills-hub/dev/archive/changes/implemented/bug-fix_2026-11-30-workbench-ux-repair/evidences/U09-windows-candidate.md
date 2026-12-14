# U09 Windows 同一候选验收验收

**未验证。** 本轮只交付文档。实施后按票中的验收项记录候选版本、环境、操作、实测结果与未覆盖范围。[实施票](../tasks/U09-windows-candidate.md)

## 实施记录

- 状态 — 第三批 Linux 回归实施完成，待 Lead 验收。
- 基线 — Lead 在 `main@ae25366e`（Linux、xvfb）运行第三批 E2E。原始失败见 `e2e-3-{1,2,5,6,7,8,9,10}.log` 与对应的 `results/e2e-3-N/`。[基线证据](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead)
- 工作分支 — `wave/ux`。修复复用了现有共享标签栏、React Aria 单选、任务与邮件界面、Vault 监听和系统回收站入口。[前端指南检索](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/mwg-search.log) · [指南读取日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/mwg-retrieve.log)

- U01 · `b582733771758f6887f7ed9505017dd3b788dd07` · fix(ui): correct shared tab accessibility ownership (U01)
- U02 · `3b3dab774b7290e27daed600850c24f4c4c2ddd7` · fix(e2e): select daylight saving overlap by its label (U02)
- U03 · `d798d548f09dd07f49de233f35c2ce085827f152` · fix(vault): report immediate system trash restoration (U03)
- U04 · `94ea0c90a696563093196a10610b1a9e8e026769` · fix(tasks): keep narrow task rows operable (U04)
- U06 · `759503fdd5bec23d3dff891af99eee7660af6426` · fix(mail): keep compose validation and attachments reachable (U06)

### 本轮 Linux 验证

以下命令在同一个共享锁的保护下串行执行，每次只运行一个测试文件或一个包的类型检查。7 个文件共 45 项通过，4 个包的类型检查均退出 0。

- `volta run --node 24.22.1 pnpm exec vitest run packages/vault/test/watcher.test.ts` · 12 项通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-vault-watcher.log)
- `volta run --node 24.22.1 pnpm exec vitest run packages/vault/test/system-deletion.test.ts` · 3 项通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-vault-system-deletion.log)
- `volta run --node 24.22.1 pnpm exec vitest run packages/ui/test/shared-layout.test.tsx` · 3 项通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-ui-shared-layout.log)
- `volta run --node 24.22.1 pnpm exec vitest run packages/ui/test/date-fields.test.tsx` · 9 项通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-ui-date-fields.log)
- `volta run --node 24.22.1 pnpm exec vitest run plugins/tasks/test/ui-shared.test.ts` · 9 项通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-tasks-ui-shared.log)
- `volta run --node 24.22.1 pnpm exec vitest run plugins/mail/test/draft-attachments-engine.test.ts` · 8 项通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-mail-draft-attachments.log)
- `volta run --node 24.22.1 pnpm exec vitest run plugins/mail/test/web-draft-attachments.engine.test.ts` · 1 项通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-mail-web-draft-attachments.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/vault run typecheck` · 退出码 0。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-vault.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/ui run typecheck` · 退出码 0。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-ui.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/plugin-tasks run typecheck` · 退出码 0。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-tasks.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/plugin-mail run typecheck` · 退出码 0。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-mail.log)
- `git diff --check` · 通过。

### Lead 复跑

| Lead 批次 | 票据 | 性质 | Playwright spec 与用例 | 处理 |
| --- | --- | --- | --- | --- |
| 3-1 | U02 | 测试操作 | `tests/e2e/workflows/task-journey.spec.ts` · T4.1 与 T5.5 在工作台处理 DST 回拨与缺口、保留启用状态并预览三次新触发 | 按用户操作点击较晚时刻的标签并核对 radio 已选中，继续断言时区、缺口、启用和预览。 |
| 3-2 | U02 | 测试操作 | `tests/e2e/workflows/acceptance.spec.ts` · 任务详情的一次性跟进可辨别时钟回拨、改期和取消 | 按同一路径选择较晚时刻，保留一次性跟进的保存、改期和取消断言。 |
| 3-5 | U03 | 产品缺陷 | `tests/e2e/knowledge/explorer-keyboard.spec.ts` · A07：非 Markdown 副本送入系统回收站，外部还原保留字节 | 系统删除成功后清理写入回执并通知监听器重查该路径，原生监听和轮询均可报告立即还原；原用例仍检查树和字节。 |
| 3-6 | U04 | 测试断言 | `tests/e2e/shell.spec.ts` · 任务界面：分类计数、搜索、新建对话框（截止日 / 项目 / Agent 执行）、列表 / 看板 / 月历、详情面板、编辑与删除 | 断言必填字段可见、校验描述和首个无效字段焦点；不启动 Agent 的行为由 3-7 保存后的任务状态直接核对。 |
| 3-7 | U04 | 测试操作 | `tests/e2e/workflows/tasks-layout.spec.ts` · U04 1280×800 100% 个人待办和 Agent 双栏键盘创建 | 通过键盘打开选择器并提交所选值，保留字段和按钮视口、双栏及焦点断言，检查任务保存后仍未启动。 |
| 3-7 | U04 | 测试操作 | `tests/e2e/workflows/tasks-layout.spec.ts` · U04 1280×800 125% 个人待办和 Agent 双栏键盘创建 | 同一键盘路径覆盖 125% 缩放。 |
| 3-8 | U04 | 产品缺陷 | `tests/e2e/workflows/workbench-pages.spec.ts` · UX05：窄窗口可填写长中文、多个标签与 Agent 日期字段，保存后可重新打开 | 窄列表把元数据换到第二行并为标题保留点击宽度；原用例仍重开表单检查全文、标签和日期。 |
| 3-8 | U06 | 测试定位 | `tests/e2e/workflows/workbench-pages.spec.ts` · UX07：邮件设置按需打开，三栏到窄窗继续阅读、回复草稿与逐收件人结果 | 用投递记录列表范围和完整状态名称选择记录，保留原消息 ID 与逐地址结果。 |
| 3-9 | U01 | 产品缺陷 | `tests/e2e/a11y.spec.ts` · axe：每个模块主页面没有 serious / critical 违规 | 有名称的 tablist 只关联 tab ID，关闭按钮独立暴露，保留完整 axe 扫描。 |
| 3-9 | U01 | 产品缺陷 | `tests/e2e/a11y.spec.ts` · axe：知识库打开两篇笔记后（文档标签条 + 编辑器 + 详情面板） | 模块标签和文档标签沿同一个共享组件修复，保留完整 axe 扫描。 |
| 3-10 | U06 | 键盘处理与测试前提 | `tests/e2e/workflows/mail.spec.ts` · 工作台手动同步触发 Graph 降权后继续读取并停用该邮箱的发信入口 | 夹具明确选择可发信账号；正文发送快捷键在编辑器前进入表单校验，保留无障碍错误、焦点和降权后的读写断言。 |
| 3-10 | U06 | 产品缺陷 | `tests/e2e/workflows/mail.spec.ts` · 桌面邮件用原生选择结果导入受管附件，重开草稿后可移除 | 表单内容独立滚动，移除按钮可以滚至固定底栏上方；原用例继续检查受管文件清理。 |
| 3-10 | U06 | 测试断言 | `tests/e2e/workflows/mail.spec.ts` · 窄屏 Web 工作台流式上传 9 MiB 邮件附件，重开草稿验证哈希并可取消 | 核对自动保存后直接关闭，重开断言主题、附件、长度和 SHA-256，保留取消路径。 |

### 未验证

本轮未运行 Playwright、候选构建、安装包检查或视觉截图。Windows/macOS、真实 SSH 主机与密钥、真实远程 HC machine 和发布打包未验证（用户自测）。Linux 安装包与生产制品检查由 Lead 负责。

### 第二轮独立审查

- 状态 — 审查完成，待 Lead 签收。按票据规格和项目规范确认 1 项 P1、10 项 P2。P1 为远端 worktree 的删除确认未绑定未提交文件的最新内容。[详细审查、代码位置与复核用例](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/review/t245-review02.md)
- 审查版本 — #20 04–07 用 main 的 `283f71b9`，排除 t245 的 #20 04 测试。#19 04–06 用 `9e3f89bf`、`7c549d92`、`0b4db3d5`、`8b2b5ca2`。#18 M5、M6、M7a 用 `67626a1f`、`c3e271e9`、`825f51e8`。U07 用 `33f5250d`。
- 审查证据 — 固定 Git 对象、验收条款、确认原型和项目复用台账。需合入后复核的 #19 06 与 M5 以分支固定提交为本次证据。原型复用来源仍见项目台账。[复用台账](../../../../../../../../docs/upstream/ledger.md)
- 未验证 — 本轮为只读审查，单测、包级类型检查和 Playwright 未运行。真实 SSH 主机与密钥、真实远程 HC machine、Windows/macOS 及发布打包未验证（用户自测）。

### 第三轮独立审查

- 状态 — 2026-11-30 审查完成，待 Lead 验收。确认 2 项 P1、7 项 P2。两项 P1 分别是 Git 提交确认没有绑定文件内容，以及遗忘清理完成后受管技能草案正文仍在 Vault。[详细审查、固定文件位置与 Lead 复跑用例](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/review/t245-review03.md)
- 审查版本 — #19 08 `29560d09`、`9b561e0b`，#19 09 `cc5fd4bf`。#20 09 `16552abf`、`61a1439e`，#20 10 已提交部分 `b547aa96`、`f062d8c9`。#18 M7b `13d9c158`、`25fed76e`，M8 `b2e932d6`。
- 证据 — 10 个固定提交的 `git diff --check <提交>^ <提交>` 均通过。Linux Git 夹具复核确认输入和提交实际字节。Node 24.22.1 夹具确认 SIGINT 中断时异步清理未执行。其余问题依据固定提交的调用路径。此次仅提交验收记录，复用来源沿用批次台账。[Git 夹具](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task09-git-fixture.log) · [SIGINT 夹具](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task09-cli-signal-fixture.log) · [复用台账](../../../../../../../../docs/upstream/ledger.md)
- 未验证 — 本轮未运行仓库单测、包级类型检查、Playwright 或候选性能采样。Windows/macOS、真实 SSH 主机与密钥、真实远程 HC machine 和发布打包未验证（用户自测）。


### Linux 候选矩阵

- 状态 — 2026-11-30 spec 实施完成，待 Lead 在同一 Linux 桌面开发构建上验收。提交 `9d3b1f376053b330a0eb52d7d957452aca5e94e9`。[Playwright spec](../../../../../../../../tests/e2e/workflows/ux-matrix.spec.ts) · [审计表](../audit.md) · [已确认原型](../prototype-review.md)
- 常规矩阵在 `1280×800`、`1920×1080` 各检查 DPR 1、1.25、1.5 和浅色、深色。另加 `800×600` 默认字号、`1280×800` 与 `800×600` 的 200% 文字测试，这三种均用 DPR 1 并覆盖明暗两色。每组 18 个条件，8 组共 144 个用例，覆盖审计全部 18 个 ID。
- 视口和 DPR 由 Chromium CDP 设定，并读取实际值作断言。200% 文字用 Huhu 共享字号 token 将正文的实测字号从 14px 提到 28px，视口和 DPR 单独保持设定值。环境附件记录实测几何、Electron/Chromium 版本及可用的构建信息。
- 各状态检查页面与所测容器的水平大小，键盘 Tab 到主操作并核对焦点样式变化、视口交集和遮挡。对话框、日期控件和标签菜单核对焦点回归，窄窗从收起列表用键盘打开标签。成功状态和失败分别写入各自的 `testInfo.outputPath`。截图用于 Lead 对齐 U00 原型和参考项目的对应状态。
- 复用仓库的 `openApp`、文件树和日期操作、系统回收站桩、IMAP 与 SSH 回环夹具。homecli 用现有 Core 夹具限定临时套接字并在用例结束后回收。
- 已运行 — `git diff --check` 与单文件 `pnpm exec oxfmt --check tests/e2e/workflows/ux-matrix.spec.ts` 均通过。固定 Node 24.22.1、持共享锁运行定向 `tsc --noEmit`，按邮件夹具配置包含 `ES2024.Promise`，退出 0。静态核对 18 个审计 ID、矩阵组合及截图路径。[定向类型检查日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task10-spec-typecheck.log) · [矩阵静态核对](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task10-matrix-static.log)
- 未运行 — 仓库单测、包级类型检查、Playwright、截图对照、安装包及制品检查。Windows/macOS、真实 SSH 主机与密钥、真实远程 HC machine、发布打包及原生系统缩放未验证（用户自测）。

#### Lead 分组运行

在整合检出中将 `HUHU_U09_DESKTOP_APP` 指向同一个已构建的桌面目录。homecli 使用该目录中的 Linux Core，或用 `HUHU_HOMECLI_HC_BIN` 指定任务用的可执行文件。以下取知识库组为例，每次改用独立的 `--output` 路径保存截图。

```sh
export HUHU_U09_DESKTOP_APP="$PWD/apps/desktop"
out=/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task10-linux
flock /home/wta/projects/huhu/temp/dev/verify.lock \
  xvfb-run -a -s "-screen 0 2880x1620x24" \
  volta run --node 24.22.1 pnpm e2e tests/e2e/workflows/ux-matrix.spec.ts \
  --workers=1 --output "$out/knowledge" -g 'U09 K1–K4 W1 知识库'
```

| 组 | `-g` 可用的用例名前缀 |
| --- | --- |
| 1 | U09 K1–K4 W1 知识库 |
| 2 | U09 T1–T2 F1 D1–D3 S1 任务与共享日期 |
| 3 | U09 L1–L2 D1 D3 S1 账本总览与报表 |
| 4 | U09 M1 S1 邮件 |
| 5 | U09 F2 D3 S1 自动化表单 |
| 6 | U09 X1 G1 W1 S1 扩展、网关与模块标签栏 |
| 7 | U09 W1 homecli 工作台 |
| 8 | U09 W1 S1 SSH 工作台 |

完整用例名以 `<宽>×<高> DPR <倍率> <light 或 dark> text <100 或 200>%` 收尾。单跑窄窗深色大字时可在组名前缀后加正则 `.*800×600 DPR 1 dark text 200%`。

### Linux 矩阵失败修复（task17）

- 状态 — 实施完成，待 Lead 验收。工作分支 `wave/ux`，同步到 `main@1d35470f` 后实施，代码提交 `76a32e6c83abeaf6a837d434627561dba0fbf851`。
- 基线 — Lead 的 `main@ee2be0d7` 桌面开发构建以 `xvfb 2880×1620` 运行 8 组共 144 格。第 1–4、7、8 组各失败 18 格，第 5、6 组各失败 4 格。第 5 组控制台的总超时在 trace 中定位到与其他组一致的 `#root` 横向边界失败。[第 1–6 组首错](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/u09-fails-1-6.txt) · [第 7–8 组首错](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/u09-fails-7-8.txt) · [trace 摘录](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task17-lead-root-errors.log)

| 范围 | 根因与修复 |
| --- | --- |
| 全组窄窗 | Electron 的窗口下限为 960px，矩阵只用 CDP 把渲染器压到 800px。原生标题栏仍提供大窗口的可用区，造成 `#root` 多出 367px。桌面窗口现允许 800px，矩阵先调整并断言实际内容区，再设置 DPR 和字号。保留所有原有横向边界断言。Windows 原生标题栏 smoke 用例从 `getMinimumSize()` 读取候选的实际下限。 |
| 1 知识库 | 排列菜单选中“多行”后焦点回到工具按钮。旧测试向后续内容区继续按 Tab，未到达工具按钮上一个区段中的选中标签。现在先断言菜单焦点回归，再用 Shift+Tab 验证选中标签可达、可见、可操作。 |
| 2 任务与日期 | 旧走法在日历返回后把焦点移回名称域，再从名称穿越整个表单找保存，trace 到达 80 步上限。现在在初始聚焦时输入名称，用 Tab 打开日历，关日历后从已断言聚焦的日期按钮继续到保存。切换 Agent 类型会修改草稿，补验放弃确认及关闭后焦点。 |
| 3 账本 | `CalendarDateField` 已复用 React Aria。必填字段生成隐藏的 autofill 日期输入，带 `aria-hidden` 容器、`tabindex=-1` 和空 `form`，旧选择器将它计入业务控件。仅豁免该组件生成的节点并保留日历交互和其余原生日期元素检查。 |
| 4 邮件 | 双倍字号时固定联系人栏中的添加按钮内容超出可用空间。空态使用安全居中，按钮按栏宽收缩换行。窄布局通过“切换邮箱”打开账号栏。引用回复预填草稿，补验“丢弃草稿？”确认、表单关闭和焦点回到引用回复。 |
| 5 自动化、6 扩展与网关 | 本轮首错均落在公共窄窗边界。现有时刻、表单、权限、目录与标签断言继续覆盖原场景。 |
| 7 homecli | 第一次启动后的焦点交给终端，xterm 在目标处消耗 Tab 和 F6 事件。工作台在捕获阶段处理现有 F6/Shift+F6 区域切换，终端继续接收 Tab。矩阵验证终端拿到焦点，再通过 F6 回到功能栏并开启第二个终端。 |
| 8 SSH | 选择“工作区”会卸载 `ssh-module`，旧 locator 仍在主机页内找运行。矩阵先建回环运行，再从“工作区”列表打开并核对运行 ID，接续主机指纹确认、就绪和共享标签行为。 |

- 复用 — 沿用 `WindowTitleBar` 原生覆盖区、工作台 F6 区域循环、共享标签栏/表单、React Aria 分段日期、邮件与 SSH 回环夹具。无新增依赖或复刻来源。[前端指南检索](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task17-mwg-search.log) · [指南原文](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task17-mwg-retrieve.log)
- 定向单测 — `pnpm exec vitest run packages/workbench/test/region-cycle.test.ts`，4 项通过，包含目标控件会截断事件时的 F6 路径。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task17-region-cycle-vitest.log)
- 类型与样式 — `pnpm --filter @huhu/desktop run typecheck`、`pnpm --filter @huhu/workbench run typecheck`、`pnpm --filter @huhu/plugin-mail run typecheck`，均退出 0。Linux 矩阵与 Windows 标题栏 spec 分别复用桌面 `env.d.ts` 做定向 `tsc --noEmit`，均退出 0。Windows 检查的临时配置记录了 `@huhu/contracts` 的路径解析。改动文件的 Oxfmt、Oxlint、Stylelint 和 `git diff --check` 通过。[验证目录](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate)
- 几何夹具 — 在共享锁下，用 Chromium 153 加载候选 CSS 和隔离 DOM。800px 下模拟旧标题栏 1167px、实际 800px 窗对应标题栏 687px，`#root` 溢出由 367px 变为 0。邮件 208px 空态栏在双倍字号下按钮可见比例由 79.5% 变为 100%，`scrollWidth` 由 287px 降至 `clientWidth` 206px，仍能用 Tab 聚焦。此处测 DOM 几何和焦点，原生 Electron 窗口复跑由 Lead 进行。[探针日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task17-layout-probe.log)
- 源码走查 — 相关模块未命中直接写入的原生日期输入类型，知识库和 Vault 生产源码未命中旧回收站与正文标签解析标识。制品内容与安装包入口待 Lead 核查。[源码检查](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task17-source-audit.log)
- Lead 验收 — 用含本提交的同一 Linux 桌面开发构建，按上面的 8 组用例名前缀串行复跑 `tests/e2e/workflows/ux-matrix.spec.ts`。窄窗先抽跑 `800×600 DPR 1 dark text 200%` 检查公共边界和各组后续交互，再完成矩阵与截图对照。本轮未执行 Electron E2E、截图对照、Linux 安装包与生产制品检查。Windows/macOS、真实 SSH 主机与密钥、真实远程 HC machine、发布打包及原生系统缩放未验证（用户自测）。Windows 标题栏回归入口为 `tests/e2e/window-chrome.spec.ts` 的 `launch and workbench share one native caption at minimum size with a long Vault name`。

### Linux 矩阵第二轮残余失败（task18）

- 状态 — 实施完成，待 Lead 验收。`wave/ux` 同步到 `main@950b1374` 后实施，代码提交 `5a5d539d06ab28a3fb3607a1babe30413a62249e`。
- 基线 — `950b137486393e29946b35b3dd725e9c2ac0d28c` 的 Electron 44.9.1 / Chromium 152.0.7977.167 桌面构建。Lead 第二轮 144 格中 96 格通过，48 格首错分布如下。[失败清单](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/u09b-fails.txt) · [轨迹与截图](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/results)

| 组与首错数 | 判定 | 处理 |
| --- | --- | --- |
| 2 任务与共享日期（18） | 产品键盘缺陷 | 紧凑编辑器从文档模式继承 `TabFocusTrap`，Tab 和 Shift+Tab 到达富文本后被吞掉。按现有 `compact` 作用域跳过该兜底扩展。矩阵显式从任务名称 Tab 到正文，再从正文走到执行方式。 |
| 3 账本（2） | 矩阵表格边界假设 | `DataTable` 的资金账户表在 800×600 双倍字号下进入有名称的局部滚动区。验证模块无横向溢出、滚动区位于窗口内、账户表头保留和 ArrowRight 确实移动表格。 |
| 4 邮件（4） | 产品布局缺陷 | 联系人筛选区在窄窗占用滚动区之外的高度，联系人行落到筛选区和底部状态栏之后。筛选内容和联系人列表共用原有滚动区，顶行工具留在滚动区上方。原矩阵继续实际点击联系人。 |
| 5 自动化（4） | 矩阵保存结果假设 | 保存会选中已建计划，窄窗按原设计切换到详情。先验证详情标题，通过键盘返回计划目录后验证新行。 |
| 7 homecli（2） | 产品布局缺陷 | 窄栏双倍字号下，Files、Changes 文案占用了活动标签需要的宽度。按标签栏容器宽度和字号切换图标工具，保留名称及悬浮提示。 |
| 8 SSH（18） | 矩阵键盘路径假设 | 信任动作之后还在终端工作区内容，顺向 Tab 进入终端输入。改用已存在的工作台 F6 返回功能栏，再按 Tab 到活动标签并复验共享标签操作。 |

- 复用 — 沿用已有 `compact` 扩展作用域、`DataTable` 命名滚动区、邮件联系人滚动器、homecli 现有工具与工作台 F6。Open Knowledge 固定来源沿用 `44a2e0a6acce5952da0764746e3693fded5025b4`，更新现有 `PATCHES.md` 和重放登记。[Open Knowledge 固定源码](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/editor/extensions/shared.ts) · [前端指南原文](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task18-mwg-retrieve.log)
- 定向验证 — `pnpm --filter @huhu/editor exec vitest run -c vitest.vendor.config.ts --project ok-app src/vendor/open-knowledge/app/src/editor/extensions/shared.dom.test.tsx` 9 项通过，1 项原有跳过。`pnpm --filter @huhu/editor run typecheck`、`pnpm --filter @huhu/plugin-mail run typecheck`、`pnpm --filter @huhu/plugin-homecli run typecheck`、矩阵 spec 定向 `tsc --noEmit` 均退出 0。改动文件的 Oxfmt、Oxlint、Stylelint 和 `git diff --check` 通过。[验证日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate)
- 几何验证 — Chromium 153 隔离夹具以候选 CSS 验证两种字号的邮件联系人滚动区由 0px 增至 126px，滚动后能实际点击联系人。homecli 502px 标签栏夹具在双倍字号下活动标签可见比例由 39.1% 提高到 100%，工具按钮可按名称定位。标准字号仍显示工具文案。[夹具与日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task18-layout-probe.log)
- Vendor 门禁 — `node scripts/ok-patches.mjs --check-vendor-directories`、`--check`、`--check-catalog`、`--replay` 通过，1544 个文件集合与字节一致。[重放日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task18-ok-patches.log)
- Lead 复验 — 在同一整合后的 Linux 开发构建上串行复跑 `tests/e2e/workflows/ux-matrix.spec.ts` 第 2、3、4、5、7、8 组。第 2、8 组覆盖全部矩阵格。第 4、5 组先跑 800×600 的两种字号和主题，第 3、7 组先跑 800×600 和双倍字号。第 1、6 组在基线各通过 18 格，整合后供 Lead 一起验收。Electron E2E、候选截图、Linux 安装包与制品检查待 Lead。Windows/macOS、真实 SSH 主机与密钥、真实远程 HC machine 和发布打包未验证（用户自测）。

### Linux 账本列头断言修复（task19）

- 状态 — 实施完成，待 Lead 验收。`wave/ux` 已包含 `main@9425a9d1`，用例提交 `906f3b362085bf9778a22ea81df02bc5d7d4d40a`。
- 基线 — Lead 第三轮账本组 0/18，首错都是查找精确名称为“账户”的 `columnheader` 得到零个元素。1280×800 默认字号和 800×600 双倍字号的失败截图均显示第一列头完整。原列宽手柄的 `aria-label` 参与列头名称计算，Chromium 报告的名称为 `账户 调整“账户”列宽`。[运行日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/u09c-3.log) · [常规窗口截图](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/results/u09c-3/workflows-ux-matrix-U09-L1-f94c7-0×800-DPR-1-light-text-100-/failure.png) · [窄窗截图](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/results/u09c-3/workflows-ux-matrix-U09-L1-1e32c-00×600-DPR-1-dark-text-200-/failure.png)
- 修复 — 仅更新矩阵 spec，以 `columnheader` 角色和精确可见文字“账户”定位，并检查 `scope="col"` 及至少 95% 的视口交集。继续检查资金账户记录、命名滚动区边界、键盘 ArrowRight 和整个账本模块的横向边界。复用现有 `DataTable` 的可见文字与表头结构。
- 自证 — Chromium 153 DOM 夹具复现旧 locator 在两种视口均命中 0 个，新 locator 均命中唯一列头，列头与滚动区的交集比例均为 100%。窄窗夹具产生 120px 的局部溢出，ArrowRight 移动局部滚动条，`#root` 横向溢出仍为 0。矩阵 spec 与桌面 `env.d.ts` 的定向 `tsc --noEmit`，以及单文件 Oxfmt、Oxlint、`git diff --check` 均退出 0。[夹具日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task19-ledger-header-probe.log) · [验证目录](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate)
- Lead 复验 — 在同一 Linux 整合候选上执行 `tests/e2e/workflows/ux-matrix.spec.ts -g 'U09 L1–L2 D1 D3 S1 账本总览与报表'`，覆盖 18 格，重点看 `S1-ledger-data-table`、其后两项报表检查点及 800×600 双倍字号。未运行仓库单测、包级类型检查、Electron E2E、构建、候选截图及安装包与制品检查。本票改动仅在用例。Windows/macOS、真实 SSH 主机与密钥、真实远程 HC machine 和发布打包未验证（用户自测）。

## Lead 验收

**Linux 144/144 矩阵与静态检查通过；Windows/macOS 与三平台安装包待用户自测**（2026-12-01，Lead）`main@544b6629` 统一候选：U09 全部 8 组共 144 格 Linux Electron 矩阵全通过（知识库 `c12-e2e-u09-1.log` 18/18、任务 `u09c-2.log` 18/18、账本 `u09d-3.log` 18/18、邮件 `u09c-4.log` 18/18、自动化 `u09c-5.log` 18/18、扩展与网关 `u09b-6.log` 18/18、homecli `u09c-7.log` 18/18、SSH `u09c-8.log` 18/18）；静态与源码门禁（`c12-static.log`、`task17-source-audit.log`）确认无模块内原生日期输入、无 Huhu 自建回收站、无正文 `#tag` 解析。未验证（用户自测）：Windows x64 / macOS arm64 / Linux x64 release 安装包、原生系统 100/125/150% 缩放及 Windows 实机截图对照。
