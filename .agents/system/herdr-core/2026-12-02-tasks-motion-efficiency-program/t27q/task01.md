# Task: Stage 1 Linux 实机与确认原型同状态截图采集脚本

- **工作树**：`/home/wta/projects/huhu-program-work`（分支 `feat/tasks-motion-efficiency`）。另有两名 worker 在同一工作树改产品代码和其他 E2E spec，**不得 commit、stash、reset、checkout，不改可写范围以外的文件**；由 Lead 统一提交。
- **报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/report01.md`
- **可写范围**：新文件 `tests/e2e/visual-stage1.spec.ts`，以及 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/` 下的脚本和清单（该目录被 Git 忽略）。只读参考 `tests/e2e/visual-audit.spec.ts`（已有的 5 份原型实机采集，HUHU_SHOTS_DIR 门控、1280×800、DPR 1、Claude 浅色、每状态全新 Vault）和 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/proto-capture.mjs`（原型 file:// 采集）、`states.md`、`pairs-final-jpg/`（左原型右实机的压缩 JPEG 拼图）。复用这些写法和 helper，不另造框架。

## 目标

为批次阶段一的两个已确认原型 v2 建立「同状态并排截图」采集，供 Lead 在 Linux 上运行并交给视觉审查：

1. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/index.html`（确认见同目录上级 `prototype-review.md`、`spec.md`；原件参考截图见 `source/`）。
2. `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/index.html`（16 项交互，确认见 `prototype-review.md`、`spec.md`）。

## 交付

1. `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/states.md`：状态清单表（状态 ID、原型入口与操作、生产入口与操作、夹具、对应票号/交互编号）。覆盖：
   - Tasks：接下来、链式/依赖、多级分类轨道、关系图（React Flow + ELK）、已完成、月历与提醒、详情、新建（个人/Agent）、批量与复制、派发准入提示、空态；宽屏 1280 和窄屏（原型提供的窄宽度，生产用模块容器限宽触发断点，参照 `limitModuleWidth`）；浅色为主，补 1–2 个深色状态。
   - 动效 01–16：每项至少取终态一张（如 Inbox 分栏/窄屏推入、行左滑操作、居中确认弹窗、首页翻卡与排序、图片共享元素与折叠头图、邮箱三步、抽屉、导览、内联搜索、SSH/HomeCLI/账本/保险箱接入等，以 spec 的 16 项为准）。动效过程不截，只截稳定终态；采集时 `reducedMotion: "reduce"`。
2. `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/proto-capture.mjs`：用仓库内 Playwright Chromium 打开两份原型，按 states.md 进入各状态，输出 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/proto/<id>.proto.png`（隐藏原型的演示控件）。
3. `tests/e2e/visual-stage1.spec.ts`：Electron 实机采集，HUHU_SHOTS_DIR 门控，同一套 ID 输出 `<id>.app.png`，失败时输出 `.app.FAILED.png` 并继续。夹具用 E2E 现有 helper 与 Tasks/Inbox/Mail 等的测试夹具（回环 IMAP、fake ssh、hc 夹具等）造状态，进入方式走真实导航和控件。
4. `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/pair.mjs`：把同 ID 的 proto/app 拼成左右并排、带标题条的 JPEG（质量约 70，单张 < 400KB），输出 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/pairs/<id>.pair.jpg`，并按每批 ≤ 12 张生成批次清单 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/batches/bN.txt`。可用仓库已有依赖（如 sharp 或 Playwright 截图合成），先确认依赖存在。

## 限制

- 根 `AGENTS.md`：实施者不运行 E2E、构建、视觉取证。你只写脚本，可用 `node --check` / `pnpm exec tsc --noEmit -p` 针对单文件做语法检查（如需类型检查，只检查新 spec，用 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 包住）。
- 修改前端相关代码前按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search/retrieve（本任务主要是测试脚本，可简要执行）。
- 报告写明状态数量、各脚本运行命令（Lead 会依次运行：`node /home/wta/projects/huhu-program-work/temp/dev/stage1-visual/proto-capture.mjs`、`HUHU_SHOTS_DIR=/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/app pnpm e2e tests/e2e/visual-stage1.spec.ts`、`node /home/wta/projects/huhu-program-work/temp/dev/stage1-visual/pair.mjs`）、已知无法在生产复现的原型状态及原因。写完报告后在终端输出一行 `DONE t27q`。
