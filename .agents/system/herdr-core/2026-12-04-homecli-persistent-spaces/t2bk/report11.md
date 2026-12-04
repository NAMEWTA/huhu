# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task11.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task11.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report11.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

`hc/core` 提交 `bbba7f9f431f15cca6ea110d6b63f70d8047f450`（`fix(homecli): 修复本机 Space 菜单误判离线`），工作树干净。

### 根因与修改

`48863e6d` 在 `SpaceActionsMenu.tsx` 把本机判断改为 `space.machineId === "local"`。实际本机 Space 的 `machineId` 来自 `SpaceStore` 构造时传入的 `machineId()`，是本机设备哈希。`local` 是机器管理本机行的界面 ID。菜单把本机 Space 放进远端连接判断，本机没有远端机器记录，因此显示「目标机未连接」并禁用命令。第二批 `cf501e23` 的机器状态文案改动没有变更菜单条件。[设备 ID 实现](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/packages/vault/src/vault.ts:64) · [SpaceStore 投影](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/engine/spaces.ts:173)

Lead 在 `cf501e23` 上记录 29 通过、3 失败，三处实际超时都来自本机 Space。A16 先通过连接中的远端同名 Space 的编辑、收起和机器管理入口，返回本机标题菜单后才在删除项超时。其余两处是侧栏「本机项目」的删除项和本机 Vault Space 的右键收起项。[Lead E2E 日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-10/e2e.log)

`HomecliModule.tsx` 的标题菜单及 `WorkbenchSpaces.tsx` 的侧栏菜单传入现有本机／远端来源。`SpaceActionsMenu.tsx` 用来源识别本机，按匹配的远端机器 ID 读取远端连接状态。Vault 写权限、收起条件和删除确认保护仍由原有规则决定。本机机器管理和检测入口指向本机，远端缺绑定时保留原目标范围。按 v5 保留已连接目标的命令和现有键盘菜单行为。[v5 菜单操作与机器身份](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/space-menu.js#L14-L48)

改动文件为 `plugins/homecli/src/ui/SpaceActionsMenu.tsx`、`plugins/homecli/src/ui/HomecliModule.tsx`、`plugins/homecli/src/ui/WorkbenchSpaces.tsx`、`plugins/homecli/test/workbench-motion.test.tsx`。

### 验证

修复前的运行证据为 Lead 现有的三条 E2E 失败。定向单测的修复前尝试在等待共享锁时中止。修复后 `workbench-motion.test.tsx` 30 项通过，覆盖本机设备哈希与标题菜单、已连接远端、未连接远端的禁用原因，以及缺少远端绑定时的机器入口。本机和已连接远端的收起确认分别命中原 Space。改动文件的 `oxfmt`、`oxlint` 和 `git diff --check` 通过。

命令为 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx`。修复前通过 `-t 'Space 菜单按来源|未连接远端的 Space 菜单'` 缩到三个相关用例。单包类型检查尝试通过以下命令获取共享锁 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter ./plugins/homecli exec tsc --noEmit -p .`。

Modern Web Guidance 核对了原生菜单禁用和键盘行为。本地 Electron 为 44.9.1，捆绑 Chromium 为 152.0.7977.167。[运行附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task11)

### 需 Lead 重跑

- `tests/e2e/agents/homecli-machines.spec.ts` 的 `hc01 A1 A7 A12 同路径按机器保存，重开恢复上次选择与颜色，隐藏恢复和删除只影响配置`（原报告 :620，失败动作 :697）。
- `tests/e2e/agents/homecli-machines.spec.ts` 的 `hc01 A16 同名远端菜单的键盘、右键、标题与取消焦点都指向原 Space`（原报告 :759，失败动作 :821）。
- `tests/e2e/agents/homecli-terminal-canvas.spec.ts` 的 `A16 从非当前 Space 收起全部视图保留两个 Space 的原进程和当前工作位置`（原报告 :263，失败动作 :292）。

### 未运行

包内类型检查因共享验证锁被同机 E2E 占用而未启动。E2E、视觉截图、构建、打包、全量套件、全仓类型检查和 lint、`pnpm knip` 未运行。

## 阻碍与接续

无。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：在 `bbba7f9f` 上重跑 hc01 A1/A14/A16、canvas A6×2/A16 与 acceptance「Space 可以编辑」7 项，全部通过。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-11/summary.txt)。清单标 done。
