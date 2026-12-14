# P04 按机器发现 Space，点击直达原终端 — 验收证据

- **结论**：Linux 整合候选 `main@10e28897` 验证通过；真实远端 `hc` 机器（如 `ubuntu26`）留给用户实机自测。
- **实施提交**：`00986c19`（合并 `e4cde926`）、`1646a500`、`4e6bb47c`（合并 `e1da6fd4`）、`b663c64a`（合并 `fcafa9d2`）、`f4a3b0fc`、`10e28897`。

## 实测结果（`main@10e28897`）

| 验证项 | 命令与范围 | 结果 |
| --- | --- | --- |
| 运行清单、租约与归属单测 | 全量 Vitest `NODE_OPTIONS="--no-webstorage" pnpm test`（覆盖 `plugins/homecli/test/{hc-machines,terminal-bridge,target-workspaces,workbench-tools}.test.ts` 等） | 全部通过；验证同机 cwd 规范化与最长祖先匹配、异Vault 终端剔除与拒绝回落、单输入租约、代次校验、派生 Space 幂等保存回执 |
| homecli E2E（含宿主 `hc 0.1.22`） | `tests/e2e/agents/`（16 通过 / 2 跳过 Linux protected PTY helper 守卫）、`tests/e2e/shell.spec.ts`（含递归分栏/跨标签移动/历史恢复/收起保留，54 通过）、`tests/e2e/workflows/acceptance.spec.ts`（ACC-AG-05 / 历史固定 / Space 编辑删除） | 全部活跃用例 100% 通过；验证隔离本机/远端路由下的派生 Space、保存为常用 Space、最后退出自动消失、外部终端交互与 detach 存活、点击已有分栏的已保存 Space 保持原布局不被后台终端顶掉、分栏更多菜单打开启动菜单无焦点丢失 |
| 旧接口清理 | `pnpm knip` + `pnpm lint` | `AgentPeek`、`pinned`/`read`/`unread` 实时标记、`homecli.sessions.peek` / `agentMark` / `keepObserved` 已彻底删除 |
| 视觉对照（pi） | `h19-changes-confirm`、`h19-goto`、`h19-commands`、`h19-gate`（`pi-reviews-final/final-b2.md` / `final-b3.md`） | `h19-changes-confirm`、`h19-goto` PASS；`h19-commands` P1（无快捷键列提示）；`h19-gate` 实机按 #19 03 规格删除自动下载器，改为顶栏「安装 HC」与官方指引（非缺陷） |

## 未验证（用户自测）

- 真实远端 `hc` 机器（如 `ubuntu26`）跨网发现、原 PTY 回显、detach 存活与最后退出。
- `tests/e2e/agents/linux-environment.spec.ts` 及 `shell.spec.ts` 中依赖外部 `HUHU_AGENT_PTY_HOST` 原生受保护 PTY helper 或 Windows 原生 Pi 的跳过项。

[对应实施票](../tasks/P04-homecli-derived-spaces-live-terminal.md)
