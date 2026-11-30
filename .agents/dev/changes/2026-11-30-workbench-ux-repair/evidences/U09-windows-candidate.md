# U09 Windows 同一候选验收验收

**未验证。** 本轮只交付文档。实施后按票中的验收项记录候选版本、环境、操作、实测结果与未覆盖范围。[实施票](../tasks/U09-windows-candidate.md)

## 实施记录

- 状态 — 第三批 Linux 回归实施完成，待 Lead 验收。
- 基线 — Lead 在 `main@ae25366e`（Linux、xvfb）运行第三批 E2E。原始失败见 `e2e-3-{1,2,5,6,7,8,9,10}.log` 与对应的 `results/e2e-3-N/`。[基线证据](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead)
- 工作分支 — `wave/ux`。修复复用了现有共享标签栏、React Aria 单选、任务与邮件界面、Vault 监听和系统回收站入口。[前端指南检索](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/mwg-search.log) · [指南读取日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/mwg-retrieve.log)

- U01 · `b582733771758f6887f7ed9505017dd3b788dd07` · fix(ui): correct shared tab accessibility ownership (U01)
- U02 · `3b3dab774b7290e27daed600850c24f4c4c2ddd7` · fix(e2e): select daylight saving overlap by its label (U02)
- U03 · `d798d548f09dd07f49de233f35c2ce085827f152` · fix(vault): report immediate system trash restoration (U03)
- U04 · `94ea0c90a696563093196a10610b1a9e8e026769` · fix(tasks): keep narrow task rows operable (U04)
- U06 · `759503fdd5bec23d3dff891af99eee7660af6426` · fix(mail): keep compose validation and attachments reachable (U06)

### 本轮 Linux 验证

以下命令在同一个共享锁的保护下串行执行，每次只运行一个测试文件或一个包的类型检查。7 个文件共 45 项通过，4 个包的类型检查均退出 0。

- `volta run --node 24.22.1 pnpm exec vitest run packages/vault/test/watcher.test.ts` · 12 项通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-vault-watcher.log)
- `volta run --node 24.22.1 pnpm exec vitest run packages/vault/test/system-deletion.test.ts` · 3 项通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-vault-system-deletion.log)
- `volta run --node 24.22.1 pnpm exec vitest run packages/ui/test/shared-layout.test.tsx` · 3 项通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-ui-shared-layout.log)
- `volta run --node 24.22.1 pnpm exec vitest run packages/ui/test/date-fields.test.tsx` · 9 项通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-ui-date-fields.log)
- `volta run --node 24.22.1 pnpm exec vitest run plugins/tasks/test/ui-shared.test.ts` · 9 项通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-tasks-ui-shared.log)
- `volta run --node 24.22.1 pnpm exec vitest run plugins/mail/test/draft-attachments-engine.test.ts` · 8 项通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-mail-draft-attachments.log)
- `volta run --node 24.22.1 pnpm exec vitest run plugins/mail/test/web-draft-attachments.engine.test.ts` · 1 项通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-mail-web-draft-attachments.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/vault run typecheck` · 退出码 0。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-vault.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/ui run typecheck` · 退出码 0。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-ui.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/plugin-tasks run typecheck` · 退出码 0。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-tasks.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/plugin-mail run typecheck` · 退出码 0。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-mail.log)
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

- 状态 — 审查完成，待 Lead 签收。按票据规格和项目规范确认 1 项 P1、10 项 P2。P1 为远端 worktree 的删除确认未绑定未提交文件的最新内容。[详细审查、代码位置与复核用例](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/review/t245-review02.md)
- 审查版本 — #20 04–07 用 main 的 `283f71b9`，排除 t245 的 #20 04 测试。#19 04–06 用 `9e3f89bf`、`7c549d92`、`0b4db3d5`、`8b2b5ca2`。#18 M5、M6、M7a 用 `67626a1f`、`c3e271e9`、`825f51e8`。U07 用 `33f5250d`。
- 审查证据 — 固定 Git 对象、验收条款、确认原型和项目复用台账。需合入后复核的 #19 06 与 M5 以分支固定提交为本次证据。原型复用来源仍见项目台账。[复用台账](../../../../../docs/upstream/ledger.md)
- 未验证 — 本轮为只读审查，单测、包级类型检查和 Playwright 未运行。真实 SSH 主机与密钥、真实远程 HC machine、Windows/macOS 及发布打包未验证（用户自测）。

### 第三轮独立审查

- 状态 — 2026-11-30 审查完成，待 Lead 验收。确认 2 项 P1、7 项 P2。两项 P1 分别是 Git 提交确认没有绑定文件内容，以及遗忘清理完成后受管技能草案正文仍在 Vault。[详细审查、固定文件位置与 Lead 复跑用例](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/review/t245-review03.md)
- 审查版本 — #19 08 `29560d09`、`9b561e0b`，#19 09 `cc5fd4bf`。#20 09 `16552abf`、`61a1439e`，#20 10 已提交部分 `b547aa96`、`f062d8c9`。#18 M7b `13d9c158`、`25fed76e`，M8 `b2e932d6`。
- 证据 — 10 个固定提交的 `git diff --check <提交>^ <提交>` 均通过。Linux Git 夹具复核确认输入和提交实际字节。Node 24.22.1 夹具确认 SIGINT 中断时异步清理未执行。其余问题依据固定提交的调用路径。此次仅提交验收记录，复用来源沿用批次台账。[Git 夹具](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task09-git-fixture.log) · [SIGINT 夹具](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task09-cli-signal-fixture.log) · [复用台账](../../../../../docs/upstream/ledger.md)
- 未验证 — 本轮未运行仓库单测、包级类型检查、Playwright 或候选性能采样。Windows/macOS、真实 SSH 主机与密钥、真实远程 HC machine 和发布打包未验证（用户自测）。


### Linux 候选矩阵

- 状态 — 2026-11-30 spec 实施完成，待 Lead 在同一 Linux 桌面开发构建上验收。提交 `9d3b1f376053b330a0eb52d7d957452aca5e94e9`。[Playwright spec](../../../../../tests/e2e/workflows/ux-matrix.spec.ts) · [审计表](../audit.md) · [已确认原型](../prototype-review.md)
- 常规矩阵在 `1280×800`、`1920×1080` 各检查 DPR 1、1.25、1.5 和浅色、深色。另加 `800×600` 默认字号、`1280×800` 与 `800×600` 的 200% 文字测试，这三种均用 DPR 1 并覆盖明暗两色。每组 18 个条件，8 组共 144 个用例，覆盖审计全部 18 个 ID。
- 视口和 DPR 由 Chromium CDP 设定，并读取实际值作断言。200% 文字用 Huhu 共享字号 token 将正文的实测字号从 14px 提到 28px，视口和 DPR 单独保持设定值。环境附件记录实测几何、Electron/Chromium 版本及可用的构建信息。
- 各状态检查页面与所测容器的水平大小，键盘 Tab 到主操作并核对焦点样式变化、视口交集和遮挡。对话框、日期控件和标签菜单核对焦点回归，窄窗从收起列表用键盘打开标签。成功状态和失败分别写入各自的 `testInfo.outputPath`。截图用于 Lead 对齐 U00 原型和参考项目的对应状态。
- 复用仓库的 `openApp`、文件树和日期操作、系统回收站桩、IMAP 与 SSH 回环夹具。homecli 用现有 Core 夹具限定临时套接字并在用例结束后回收。
- 已运行 — `git diff --check` 与单文件 `pnpm exec oxfmt --check tests/e2e/workflows/ux-matrix.spec.ts` 均通过。固定 Node 24.22.1、持共享锁运行定向 `tsc --noEmit`，按邮件夹具配置包含 `ES2024.Promise`，退出 0。静态核对 18 个审计 ID、矩阵组合及截图路径。[定向类型检查日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task10-spec-typecheck.log) · [矩阵静态核对](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task10-matrix-static.log)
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
