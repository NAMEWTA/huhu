# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t245
- task — task15.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task15.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report15.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U08-extensions-gateway.md
- 执行结果 — done

## 成果与运行指针

在 `wave/ux@0babd8fe` 执行 `git merge --no-edit main`，Git 返回已是最新。四个全量 Vitest 失败均按文件复现。用户补充的 lint、CSS、Knip 配置和 OK 复刻门禁已处理。

| 提交 | 改动 |
| --- | --- |
| `c1e71cb4ab545b0dd7f31fda0aff0bcc043716ed` | MCP 来源夹具提供内置目录，分别验证来源、目录的加载与空态。 |
| `0faeab049fd8404028669ec46e416fbd48c5b2ee` | 桌面事件日志随监听器存续，单个凭据撤销只关闭其 socket。补发测试实际握手、收第 1 帧、断开，再用原 epoch 和 lastSeq 补收第 2、3 帧。无效续传检查精确 resync。 |
| `2b7a9810a22b55bc3e7b138622630f6989f2f95f` | AR-15 通过 Engine 的系统回收站端口移动档案夹具，断言新回执和文件去向。 |
| `e0c7798b4e4762d550e638992f796e2b8befc340` | 修正两份 E2E 的空解构和未用导入。账本复用 PageLayout，保留筛选地标和折行样式，合并预算 CSS 重复选择器。清掉过期 Knip 忽略项。 |
| `7711e53cdeda461ec00d615e5bddcd7c8ad4ba9a` | U03 vendor 测试按 YAML 标签和新增按钮合同更新，修复工作台空文档无法新增属性。刷新固定 Open Knowledge 的 PATCHES、重放清单、压缩补丁和逐文件来源目录。 |
| `0394006b10ace92e1be009c83f77b558c015759b` | U08 业务验收报告追加 task15 实施记录。 |

### 已运行

使用 Node 24.22.1，经 `/home/wta/projects/huhu/temp/dev/verify.lock` 串行验证。

| 命令 | 单文件结果 |
| --- | --- |
| `pnpm exec vitest run apps/desktop/test/mcp-sources-panel.test.ts` | 1 失败、4 通过 → 5 通过。仍有 React `act` 提示。 |
| `pnpm exec vitest run packages/kernel/test/server.test.ts` | 2 失败、18 通过 → 20 通过。 |
| `pnpm exec vitest run apps/engine/test/engine.test.ts` | 1 失败、48 通过、4 跳过 → 49 通过、4 跳过。 |
| `pnpm --filter @huhu/editor exec vitest run -c vitest.vendor.config.ts --maxWorkers=1 --project ok-app src/vendor/open-knowledge/app/src/components/PropertyPanel.test.tsx` | 空态回归先失败，修实现后 40 通过。 |

- `pnpm --filter <包> run typecheck` 对 `@huhu/desktop`、`@huhu/kernel`、`@huhu/engine`、`@huhu/plugin-ledger` 和 `@huhu/editor` 各退出 0。
- `pnpm exec oxlint -c oxlint.json` 定向检查相关文件，退出 0。`pnpm exec stylelint plugins/ledger/src/ui/ledger.css`、`node scripts/check-css-duplicates.mjs`、`git diff --check` 均通过。无新增 lint disable。
- `node scripts/ok-patches.mjs --check` 零漏登、零多登。`--check-vendor-directories`、`--check-catalog`、`--replay` 退出 0。Open Knowledge 从固定提交重放 1,544 个文件，集合和字节零差异，ORCA 来源记录未变。

[原始日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U08-extensions-gateway/) · [目录门禁输出](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U08-extensions-gateway/task15-vendor-directories.log)

### Lead 复跑

- 同一整合候选上的 `pnpm test`、`pnpm test:vendor`、`pnpm lint`、`pnpm knip`。
- `tests/e2e/knowledge/editor-s3-properties.spec.ts` · 「U03 标签仅来自 YAML，受管属性在富文本中只读」。
- `tests/e2e/workflows/ledger.spec.ts` · 「U05 记账后总览、流水、日历和报表对应业务日，筛选无结果保留卡片与表头」及「L6 预算进度和明细同源，复制冲突在独立 Web 中可核对」。
- `tests/e2e/workflows/ux-matrix.spec.ts` · 「U09 K1–K4 W1 知识库」及「U09 L1–L2 D1 D3 S1 账本总览与报表」里各一例 `1280×800 DPR 1 light text 100%`。
- `tests/e2e/workflows/vault-commit.spec.ts` · 「F04 获邀 Web 在系统拒收后可取消，按同一修订确认才永久删除」。

本轮未运行 Playwright、全量套件、全仓 lint 或 Knip。Windows/macOS、真实 SSH 主机和密钥、真实远程 HC machine、release 打包未验证（用户自测）。

## 阻碍与接续

无。

## Lead 验收

done。最终候选 main@90936598：全量 Vitest 270 文件/2778 例通过、test:vendor 526 文件/9146 例通过、typecheck 全部通过（/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/final-*.log）。ok-patches、format、开发证据门禁通过。保留待全量 E2E。
