# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t245
- task — task09.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task09.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report09.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U09-windows-candidate.md
- 执行结果 — done

## 成果与运行指针

- 详细审查确认 2 项 P1、7 项 P2。两项 P1 分别为 Git 提交确认未绑定文件内容，以及遗忘清理完成后受管技能草案正文仍留在 Vault。[详细审查](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/review/t245-review03.md)
- `wave/ux@d10e39402fa4d4a8b939c95d20e11170be217118` 仅提交 U09 验收报告中本轮审查的实施记录。[U09 实施记录](/home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U09-windows-candidate.md)
- #19 08 `29560d09`、`9b561e0b`，#19 09 `cc5fd4bf`。#20 09 `16552abf`、`61a1439e`，#20 10 已提交部分 `b547aa96`、`f062d8c9`。#18 M7b `13d9c158`、`25fed76e`，M8 `b2e932d6`。十个版本逐个执行 `git diff --check <提交>^ <提交>`，均退出 0。验收记录 diff 检查通过。
- Linux 隔离 Git 夹具用实际产品的字面路径模式运行 `git status --porcelain=v1 -z --untracked-files=all --no-renames` 与 `git commit --only -m <消息> -- <文件>`。确认比较输入相同，已提交内容来自确认后的保存。命令同时验证仅选中的文件进入提交。[Git 夹具](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task09-git-fixture.log)
- Linux 信号夹具用 `volta run --node 24.22.1 node -e <脚本>` 写入 21 字节后收到 SIGINT。异步清理未执行，父进程复核残留后回收夹具目录。[SIGINT 夹具](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/task09-cli-signal-fixture.log)
- 未运行项 — 本轮为只读审查，未运行仓库单测、包级类型检查、Playwright 或候选性能采样。Windows/macOS、真实 SSH 主机和密钥、真实远程 HC machine、发布打包未验证（用户自测）。

### Lead 复跑

| Playwright spec | Lead 复核用例 |
| --- | --- |
| `tests/e2e/agents/homecli-terminal-canvas.spec.ts` | #19 08 跨 Tab 中心交换且 Escape 取消保持原终端与布局代次 · #19 08 批量关闭只弹一次，安全焦点和取消返回后可收起视图 |
| `tests/e2e/agents/homecli-machines.spec.ts` | homecli 同路径双机各自预览、探测 CLI、启动和提交，移除 worktree 前确认影响 · #19 09 工作台在同路径双机查看文件，从 Agents 与搜索定位原终端 |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | #19 09 狭窄终端拖入文件和粘贴图片，确认送达后插入路径且不回车 |
| `tests/e2e/ssh/entry-parity.spec.ts` | CLI manages SSH authentication, transfers and versioned route edits · HTTP MCP manages SSH authentication, transfers and versioned route edits |
| `tests/e2e/ssh/owned.spec.ts` | CLI isolates SSH terminals, files, imports and forwarded listeners · HTTP MCP isolates SSH terminals, files, imports and forwarded listeners |
| `tests/e2e/ssh/invited-journey.spec.ts` | B02 F06 F08 获邀 Web 从空配置连接四跳，核对冲突和客户端文件边界 |
| `tests/e2e/ssh/client-files.spec.ts` | D01 D04 D05 Web 从客户端分块上传和下载，保留同名远端原件 |
| `tests/e2e/ssh/lifecycle.spec.ts` | H12.1 Engine 异常退出释放转发并留下唯一传输终态，原工作区可重新连接 |
| `tests/e2e/knowledge/memory-maintenance.spec.ts` | M7b 桌面显示整理预算和运行结果并保留人工锁定核心项 |
| `tests/e2e/knowledge/memory-lifecycle.spec.ts` | M8 Linux 系统回收站还原不会复活已遗忘的记忆，无关笔记仍可还原 |

现有用例复跑入口如上。各缺陷的额外复核条件见详细审查。#20 10 并发探针须在 `scripts/measure-ssh-workbench.mjs` 终端压力窗口内核对实际转发字节。

## 阻碍与接续

无。

## Lead 验收

清单：t245 task09.md → done。发现已分派（t241、t243、t242、t240）。
