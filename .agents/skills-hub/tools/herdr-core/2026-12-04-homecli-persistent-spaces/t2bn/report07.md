# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task07.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task07.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report07.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

分支 `hc/int-fix` 提交 `8c5b24693979e2f203390fd4b698224983f935fd`，父提交 `8c826de5e234ab893ceda887db86d0df645f3941` 与 Lead 采集的 `bb0d1cde346f2a82e98c434bb46cdeda4b923b9a` 的 Git 树一致。工作区干净。已提交文件为 `tests/e2e/visual-stage3.spec.ts`，外部采集工具同时更新了 [proto-capture.mjs](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/proto-capture.mjs) 和 [states.md](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/states.md)。

### 逐项修正

Lead 的 `vis-01` 有 14 个成功、9 个失败。日志中的七个远端失败都在共用的 `addMachine`，当时 `homecli.machines.add` 的 `id` 是裸 UUID。现在创建机器与启动远端工作区都用 `hc-terminal-${randomUUID()}`，远端夹具目录使用已有能力用例使用的 `/srv/app`。 [vis-01 日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/vis-01/e2e.log) · [机器和工作树键盘用例](https://github.com/NAMEWTA/huhu/blob/bb0d1cde346f2a82e98c434bb46cdeda4b923b9a/tests/e2e/agents/homecli-machines.spec.ts#L895-L932)

| 状态 | 修正与依据 |
| --- | --- |
| `stage3-changes` | 该候选的 Changes 用 `space.root` 加载 Git 状态，旧夹具只修改关联检出，主目录中没有这条变更。两侧现在都选择主工作树 Shell 的 `README.md`，应用先用 Git 核对变更，再用 End、焦点断言及 Enter 选中该行，最后核对实际差异文本。 |
| `stage3-graph` | 从上述主工作树变更打开图谱。原型在同一处选择 main 后再打开图谱，保持来源一致。 |
| `stage3-remote-menu` | 修复机器请求与远端启动 ID 后，再打开该远端 Space 的标题菜单并核对实际目录。 |
| `stage3-machines` | 三台模拟机器经过同一 ID 入口创建，在 staging 行打开失败细节并核对重试按钮。 |
| `stage3-sessions` | 调整夹具状态与 hc04 分组规则一致。待命子项随需处理父项计数，另一台机器断线前先核对「需要处理 3」「待命 1」，断线后核对四组。 |
| `stage3-sessions-dark` | 共用同一组会话及计数，使用深色主题。 |
| `stage3-unclassified` | 合法 ID 创建 lab，并在夹具中建立 `/srv/ops`，再核对目录及两个外部会话。 |
| `stage3-offline` | 在 hc07 的远端工作区定位「显示上次布局，终端状态待核对。」，核对原窗格仍在、终端视图已卸载、新建标签禁用、重连可用。 |
| `stage3-reconnected` | 从同一工作区原地点「重新连接」，核对提示消失、终端重新打开、窗格和会话 ID 保持、夹具重新附着到原地址。 |
| `stage3-hc-check` | 这一状态在 vis-01 已成功。仍按实际机器行复核展开状态和精确名称「检测与更新」的可用性，采集只展示入口。 |

取景选择为主工作树的变更和图谱。关联检出仍由文件预览状态覆盖，跨检出变更跟随由 A9 验收。定位沿用 [候选的变更作用域](https://github.com/NAMEWTA/huhu/blob/bb0d1cde346f2a82e98c434bb46cdeda4b923b9a/plugins/homecli/src/ui/WorkbenchChanges.tsx#L16-L21)、[hc07 的离线与原地重连用例](https://github.com/NAMEWTA/huhu/blob/bb0d1cde346f2a82e98c434bb46cdeda4b923b9a/tests/e2e/agents/homecli-machines.spec.ts#L1342-L1378)和[已确认原型 v5](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/review-data.js#L28-L37)。

### 已运行验证

- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec tsc --noEmit --strict --skipLibCheck --target ESNext --module NodeNext --types node --lib ESNext,DOM,DOM.Iterable --jsx react-jsx tests/e2e/visual-stage3.spec.ts apps/desktop/src/renderer/env.d.ts` 通过。
- `oxfmt --check`、定向 `oxlint -c oxlint.json` 和 `git diff --check` 通过。
- 原型及拼图 JS 的 `node --check` 通过。原型脚本 `--list` 只读取清单，与应用脚本的 23 个 ID 完全一致。按 Modern Web Guidance 核对键盘定位，桌面环境确认为 Electron 44.9.1 / Chromium 152.0.7977.167。[运行附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task07)

### Lead 重跑

`tests/e2e/visual-stage3.spec.ts` 中重跑上表十个状态。应用、原型、拼图可共用以下状态过滤式，完整命令见 [states.md](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/states.md#lead-运行)。

```text
^stage3-(changes|graph|remote-menu|machines|sessions(-dark)?|unclassified|offline|reconnected|hc-check)$
```

### 未运行的验证

定向单测、E2E、截图、拼图、构建、打包、全仓类型检查和 lint、`pnpm knip` 均未运行。应用及原型的实际对照由 Lead 复验。

## 阻碍与接续

无。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：收下 `8c5b2469`。截图在合并 hc05 后的整合候选上统一重拍。更正：上一轮记录里的 hc/core 合并提交应为 `8c826de5`；`bb0d1cde` 是修改提交信息前的同树提交，已不在分支上。
