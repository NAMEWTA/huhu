# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t25k
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25k/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25k/report01.md
- 业务验收报告 — `.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P05-ssh-files-and-panels-redesign.md`，由 Lead 写入
- 执行结果 — done

## 成果与运行指针

提交 `fce209694e3b16d04e6c5e03f6b7a14c87e159c2` 位于 `v001/final-ssh`，检出 `/home/wta/projects/huhu/.agents/dev/worktree/final-ssh` 干净。改动均在 SSH 插件与指定的 SSH E2E 路径。

### 原任务 1–15 核对

1. 工作区 Esc 将关闭优先权交给原生 Popover、回退菜单、原生模态对话框和输入框。测试覆盖窄窗抽屉、输入框、最大化分栏，并新增窄窗原生菜单 E2E 断言。
2. 附属文件会话随连接代次存活，切换只串行改绑目录观察目标，保留文件表和在途操作。Engine 拒绝跨连接或独立会话改绑，撤销旧目录导航许可。新能力的描述符、清单与注册保持一致，限桌面且不可公开暴露。组件和 Engine 单测分别覆盖快速切换与边界约束。
3. Web 抽屉显示文件页签内的上传与下载入口说明。传输队列和底栏传输中心入口由桌面宿主提供。
4. 回退菜单在 Tab、Shift+Tab 或焦点离开时收起。焦点进入菜单时保持展开。
5. 默认状态下缺少目录集成的说明留在更多菜单。抽屉文件表加入原生三态全选框，行高约 28px。P05 E2E 保留无提示与列表高度占比断言，并增加全选检查。
6. 地址输入的焦点描边向内收 2px，保持完整轮廓。
7. 选中的行使用 `--accent-soft`。全选和单行选择共用选择状态。
8. 独立双栏的远端表将名称列分配到剩余空间，收紧大小与修改时间，时间保留年份与分钟并接受用户调整列宽。权限可从文件属性查看。
9. 移窗和回滚搜索按钮布置到连接分栏标题栏，保留可访问名称。P05 E2E 断言两按钮位于输出区上方。
10. 主动取消显示「已取消」标题与当前跳点，使用中性提示和状态点。实际连接失败保留故障显示。
11. 隧道规则编辑复用共享原生对话框，正文独立滚动，页脚固定于弹窗内。
12. 已记录与新收到的指纹分开呈现，新指纹突出边框。SSH 密钥设置明确区分读取中与空列表，空态解释导入与生成入口。
13. H4.3 单终端与整工作区窗口使用 `attachWhenHidden` 先附着，完成控制权交接后显示、重测并聚焦原活动分栏。静态路径显示窗口须等交接回执才显示，共享终端默认等待有效尺寸才连接。此前日志记录了空 `.xterm-rows`，其中缺少失败时的 WebSocket 和窗口尺寸。两条 E2E 保留回放、焦点、真实输入和失败回退断言，并先等待交接完成。
14. 草稿测试断言检查「测试结果已过期」，允许状态旁保留本次可达详情。
15. H4.2 改用 `sshTool` 打开工作区模板。H6.3 精确限定目标文件行菜单。H7.1–2 拖放夹具定位到实际滚动容器。H7.3 在无 SFTP 时仍可打开 ZIP 弹层，显示检测原因并禁用归档动作。H6.4 等待终端打开与「Shell 已确认空闲」，保留真实输入、回显、目录、忙碌和全屏断言。旧 Zsh 日志已有目录集成就绪帧。独立执行同一启动命令确认 stdout 协议帧与 stderr 提示符各自输出。

对照原型 `782f1908` 与 `a7800215`、既有 9 张并排图和 Lead 的 E2E 日志。提交附有固定原型源码链接。

### 已验证

持有 `/home/wta/projects/huhu/temp/dev/verify.lock`，逐一运行 `pnpm exec vitest run plugins/ssh/test/<文件>`，18 个文件、193 个用例通过。

| 文件 | 通过 |
| --- | ---: |
| `attached-files.test.tsx` | 3 |
| `connection-drawer.test.tsx` | 10 |
| `floating-menu.test.tsx` | 14 |
| `files-panel.test.tsx` | 5 |
| `file-batch-pointer.test.tsx` | 3 |
| `ssh-panels.test.tsx` | 6 |
| `file-address.test.ts` | 3 |
| `manager.test.ts` | 37 |
| `workbench-baseline.test.ts` | 6 |
| `terminal-runtime.test.ts` | 5 |
| `shell-directory.test.ts` | 3 |
| `sftp.test.ts` | 14 |
| `archives.test.ts` | 1 |
| `transfer-publication.test.ts` | 13 |
| `file-properties.engine.test.ts` | 1 |
| `web-journey.engine.test.ts` | 1 |
| `domain-exposure.engine.test.ts` | 3 |
| `public-resources.engine.test.ts` | 65 |

`oxfmt --check` 对 29 个改动文件、`oxlint -c oxlint.json` 对改动 TS/TSX、`stylelint` 对 3 个改动 CSS 均通过。`check-ui-colors`、`check-css-layers`、`check-css-classes`、`check-css-ownership`、`check-css-duplicates` 和 `git diff --check` 均通过。

额外运行 `pnpm --filter @huhu/plugin-ssh exec tsc --noEmit -p .`。最终运行只报告未改动的 `vendor/cordis` 与 `vendor/cosmokit` 诊断，退出 126。SSH `src/` 与 `test/` 没有诊断。

### Modern Web Guidance

- `context-menu` — 我保留原生右键和显式菜单触发器，采用原生 Popover，脚本回退补齐退出行为。依据为 “Right-click + Visible Menu Button (Recommended)”。
- `dialog` — 我保留原生模态对话框默认的 Esc，由工作区让出关闭优先权。依据为 “`closerequest` (`Esc` only, the modal default)”。
- `accessibility` — 我沿用 “Prefer HTML elements and attributes to ARIA”，以原生复选框和 `indeterminate` 表达三态。
- `css-layout` — 我采用指南的 “Set `min-inline-size: 0` … on flex items that contain long unbreakable content”，保持文件双栏可收缩。

## 阻碍与接续

待 Lead 在 Linux 整合候选执行。

- `tests/e2e/ssh/prototype-workbench.spec.ts -g 'P05 抽屉高度、菜单回焦与独立文件页签'`。核对 380/420px 默认抽屉占比、三态全选、窄窗 Esc 顺序、标题栏按钮几何。
- `tests/e2e/ssh/remaining.spec.ts -g 'H4.3|草稿测试'`。核对原生窗口回放、控制权、焦点和失败回退，以及草稿过期状态。
- `tests/e2e/workflows/ssh-workspaces.spec.ts -g 'H4.2 临时运行|H6.3|H6.4|H7.1–2|H7.3'`。核对模板入口、文件行菜单、Bash/Zsh 目录跟随、拖放和 ZIP 原因。
- 复拍 `v001-ssh-files-drawer`、`v001-ssh-address`、`v001-ssh-batch`、`v001-ssh-standalone`、`s20-drawer-closed`、`s20-connect-cancel`、`s20-tunnels`、`s20-changed-key`、`s20-settings-keys`。检查 800px 高弹窗页脚、地址焦点、双栏修改时间、标题栏按钮和指纹对比。

本次未运行 Playwright E2E、全量单测、构建、打包、全仓类型检查或新截图。H4.3 原生窗口表现和修复后的视觉效果待运行验收。

## Lead 验收

- 清单决定：done（2026-12-02，Lead 核对提交 fce20969 并双亲合并 5eaadefc 回 main，进入终轮复核与全量 Linux 验收）。
