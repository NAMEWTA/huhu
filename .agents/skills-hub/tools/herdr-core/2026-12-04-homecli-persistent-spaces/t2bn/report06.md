# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task06.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task06.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report06.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

两项分别提交到 `hc/int-fix`，工作树干净。

- `e3f5f46b3e9bc6c55729ca752ff6145614c506be` · 收尾修复 · `tests/e2e/shell.spec.ts`。
- `d9895b1192aeddda24927825d60f8a855095f1e7` · 视觉采集 · `tests/e2e/visual-stage3.spec.ts` 与 `tests/e2e/helpers/launch.ts`。共享 helper 将 Electron 环境中的未定义值剔除。

### 临时 Core 收尾

旧日志在 `b8782080` 上记录 22 通过、1 跳过，单元数从 2 增至 5。旧日志没有逐用例的 Vault 路径与 Core 单元对照，三个残留的具体归属待 Lead 定向测量。

按 E2E 日志顺序，进入 Home CLI、使用裸 `launch(vault)` 且在收尾跳过 `stopVaultCore` 的路径有三处。工作台读取已保存布局时可以拉起相应 Core，干净 Vault 的空布局读取可以直接返回。所以这三处是确定的收尾缺口，单靠进入工作区无法证明各自都启动了 Core。[整合日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-03b/e2e.log) · [单元数汇总](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-03b/summary.txt)

| 旧执行顺序 | 用例 | 旧收尾及修改 |
| --- | --- | --- |
| 1 | homecli：新建 Space 指向 Vault 外目录，只写 .huhu/homecli/spaces/，不启动任何进程（ACC-AG-01） | 原先只退出 Electron 和删除目录。将启动移入 `try`，复用 `closeHomecliFixture(vault, app)` 后清理外部目录。 |
| 4 | homecli 历史：列出 Space 目录下 Claude 与 Codex 的原生历史会话（只读扫描），其他目录的会话不出现 | 原先只退出 Electron、删除 Vault 与历史目录。启动加入 `try`，先走 Vault/Core 收尾，再清理历史目录。 |
| 5 | homecli 历史：Codex 和 Pi 在大量其他 Space 记录中分页并预览旧会话 | 原先顺序关闭浏览器和 Electron 后立即删除目录。浏览器关闭抛错时仍执行 Vault/Core 收尾，再清理历史夹具。 |

复用的 `closeHomecliFixture` 在关闭窗口异常时也会调用 `stopVaultCore`，保留 Core 停止失败时的 Vault 目录。已查过合并日志里的重开用例和 `UX10`，这些路径分别已有 `stopVaultCore` 或 `openApp().close()`；产品退出保留会话的行为沿用原实现。

Lead 在同一候选中逐条运行上表三个 `tests/e2e/shell.spec.ts` 用例，用独立 `-g` 过滤，每次用同一口径记录 `hc-serve-*`、`hc-hold-*` 的单元和对应 Vault，比较运行前后，并核对默认 Core PID。用例过滤词可依次用 `ACC-AG-01`、`列出 Space 目录下 Claude 与 Codex`、`Codex 和 Pi 在大量其他 Space`。单用例修前、修后数量均未实测，本轮只执行更正版允许的代码定位。

### 阶段三视觉采集

应用脚本用 `HUHU_SHOTS_DIR` 启用，输出 1280×800、DPR 1 的 `<id>.app.png`。采集使用隔离 Vault、既有 HC 夹具，以及真实 Git 工作树和图谱。原型脚本从 v5 的指定 view 进入相同状态，输出 `<id>.proto.png`。拼图生成低于 400 KB 的左右对照 JPEG，并显式记录缺图与尺寸错误。[原型 v5 固定来源](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/index.html) · [阶段一采集参考](https://github.com/NAMEWTA/huhu/blob/b8782080cc21b6db503ea76ded737a3d651ab5ff/tests/e2e/visual-stage1.spec.ts)

- 共 23 个状态。工作台、空 Space、已收起、启动表单、终止与全部收起确认，覆盖文件、变更、两处图谱、Vault 同步、笔记、两地 Space 菜单、机器管理、全部会话、未归类、离线、重连和 HC 检测入口。工作台、文件和全部会话各有一个深色变体。
- `sessions`（含深色）和 `unclassified` 的定位按 `hc/core` 的 hc04 组件与用例编写。离线、重连和检测入口列入 hc07 复核，菜单和机器行的检测入口也随 hc07。编写时 `hc/core` 为 `b7f5d96a`，尚无 hc07 的「检测与更新」实现可读，检测入口先按 v5 的可访问文案定位。该截图仅打开入口，不触发安装或更新。
- [状态清单和 Lead 命令](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/states.md) · [原型采集](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/proto-capture.mjs) · [压缩拼图](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pair.mjs)。三个工具产物均留在指定的 `temp/dev` 目录。

### 已运行验证

- 对 `tests/e2e/visual-stage3.spec.ts` 与 desktop 环境类型声明执行加锁的定向 `tsc --noEmit --strict --skipLibCheck --target ESNext --module NodeNext --types node --lib ESNext,DOM,DOM.Iterable --jsx react-jsx`，通过。
- 两个 `.mjs` 的 `node --check` 通过。用 `proto-capture.mjs --list` 验证文档的 IDs 和 view 与原型脚本一致，再与应用脚本逐项比对，23 个 ID 一致。改动 TS 文件的格式与 lint 检查、`git diff --check` 通过。
- 参考 Modern Web Guidance 核对菜单和视口，确认安装的 Electron 44.9.1 捆绑 Chromium 152.0.7977.167。[运行附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task06)

### 未运行的验证

定向单测、E2E、应用和原型截图、实际拼图、构建、打包、全仓类型检查和 lint、`pnpm knip` 均未运行。E2E、单用例 Core 单元数以及视觉对照由 Lead 在最终候选确认。本轮没有启动 E2E 或临时 HC Core。

## 阻碍与接续

无。待 Lead 运行上表三条收尾用例及状态清单中的视觉采集命令。

## Lead 验收
