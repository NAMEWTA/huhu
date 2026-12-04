# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report05.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/09-shared-file-tree.md
- 执行结果 — done

## 成果与运行指针

提交 `5e1338d9a5fc7e40e40bfa50aa874f657b068a66`，`test(ssh): 隔离设备偏好并按树项验证目录`。`hc/views` 工作区干净。

- **P05 隐藏文件勾选。** Lead 的 trace 在打开「更多」后直接检查默认勾选。此前的 A10 SFTP 已保存 `showDotFiles=false` 和 `showFileTree=true`。同一 Playwright worker 里的 `openApp` 共用 Electron 的 `userData`，因此新的临时 Vault 仍加载本机设备偏好。菜单、目录树和文件表读取同一份 `showDotFiles`。新增的组件用例直接操作菜单，验证勾选、隐藏文件与隐藏目录同步变化，且可恢复。修复点在 `tests/e2e/agents/hc09-shared-file-tree.spec.ts`，分别保存和恢复测试前的设备偏好，沿用 SSH 设置测试已有的清理方式。P05 继续检查默认值。
- **H10.2 根目录。** 严格模式报告的是两段同名 `span`。真实组件测试验证，展开前后均只有一行可交互的「根目录」，展开后只请求一次 `/`。Pierre 1.0.0-beta.4 在同一文件树按钮中渲染可见正文和带 `aria-hidden` 的截断测量正文，`getByText` 可匹配两份。H10.2 在命名为「远端目录」的树内，按完整可访问名称定位「根目录」「home」「test」，保留原有导航与列宽验收，增加根行唯一性及展开状态断言。修复点在 `tests/e2e/ssh/settings.spec.ts`。
- **定向覆盖。** `plugins/ssh/test/workbench-motion.test.tsx` 新增同一个文件面板中的根目录唯一性、目录惰性读取以及隐藏开关双向同步。该用例在修改 E2E 前已通过，独立确认两项现象属于共享测试资料和文本定位。产品行为满足确认原型 v5 和阶段二的要求，实施范围为测试。

按 Modern Web Guidance 核对了菜单勾选语义和树项完整可访问名称。桌面 Electron 44.9.1 对应 Chromium 152.0.7977.167。[阶段二 SSH 文件面板](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/plugins/ssh/src/ui/FilesPanel.tsx) · [共享树固定提交](https://github.com/NAMEWTA/huhu/blob/eba032dc3817621fc2ec318267fdfe0f14acf943/packages/ui/src/components/FileTree.tsx)

### 已运行的验证

分别执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。

| 文件 | 通过 |
| --- | ---: |
| `plugins/ssh/test/workbench-motion.test.tsx` | 10 |
| `packages/ui/test/file-tree.test.tsx` | 5 |

`@huhu/plugin-ssh` 单包类型检查通过，三个改动文件的格式、lint 与 `git diff --check` 通过。SSH 文件内原有主机排序与快捷命令用例仍输出 React 测试环境警告。日志位于 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task05/`。

### 需 Lead 重跑的 E2E

同一命令串行执行 A10、P05 和 H10.2，并保持 A10 先于 P05，覆盖设备偏好的跨用例隔离。

| Spec | 用例 |
| --- | --- |
| `tests/e2e/agents/hc09-shared-file-tree.spec.ts` | A10 SFTP 逐目录读取，保留权限提示、空目录和原文件表图标 |
| `tests/e2e/ssh/prototype-workbench.spec.ts` | P05 抽屉高度、菜单回焦与独立文件页签 |
| `tests/e2e/ssh/settings.spec.ts` | H10.2 文件表列宽可拖动、键盘调整、重载并恢复，SSH 设置应用到运行视图 |

在 `tests/e2e/ssh/` 中复查了共享目录树、隐藏菜单与文件面板导航的定位。H10.2 是唯一用纯文本锁定远端目录树节点的用例，P05 是唯一直接断言隐藏开关默认值的用例。独立 Web 与附属文件会话的相关用例按路径导航、面板和文件表定位。建议在相同候选补跑 `tests/e2e/ssh/file-properties.spec.ts` 的「A07 独立 Web 文件会话按路径前进和返回，保留桌面来源与原连接」，以及 `tests/e2e/ssh/invited-journey.spec.ts` 的「B02 F06 F08 获邀 Web 从空配置连接四跳，核对冲突和客户端文件边界」。这两项在 Lead 的 `a23a53cf` 运行中通过。

### 未运行的验证

E2E、视觉截图、全量单测、全仓类型检查、全仓 lint、构建、打包、`pnpm knip`。

## 阻碍与接续

无。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：分支验收通过。在 `5e1338d9` 上运行 hc09 A10 三项、P05、H10.2 三项、A07、B02，9 通过；此前 `a23a53cf` 上 hc10 与 shell 选定用例已全部通过。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bm-05/summary.txt)。业务结论写入 evidences/09、10。下一项 hc05 在三分支整合后派发。
