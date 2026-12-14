# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task09.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task09.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report09.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

分支 `hc/frame` 在 `d2e9c01b` 上提交 `b4ca822f`，并按 Lead 补充以 `4b0d8fa28f66f379489f40e14387808ac0c541a8` 撤回第 4 项的测试改动。最终差异仅包含第 1–3 项涉及的三个 E2E spec，工作区干净。[改动文件清单](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task09/files.txt)

| 项目 | 根因与处理 |
| --- | --- |
| 1 · hc01 隐藏后恢复同名远端项目 | 断言还在找页头旧拼接文本「box · 路径」。v5 将机器名放入面包屑、目录放入元数据。恢复后分别断言面包屑的 `box` 与元数据中的精确路径可见。[修改](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/agents/homecli-machines.spec.ts:691) · [原型页头](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L132-L146) · [Lead 失败日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/frame-01/e2e.log:56) |
| 2 · hc02 分离 HEAD | 分支正则同时匹配检出按钮和「收起…的会话」折叠按钮。以 `homecli-checkout` 和该检出绝对路径定位，仍核对短提交文案和选中态。[修改](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/agents/homecli-machines.spec.ts:1037) · [原型检出行及折叠按钮](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L51-L61) · [Lead 失败日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/frame-01/e2e.log:140) |
| 3 · A6 接回原 Shell 与 hc05 跨检出切换 | 两个夹具直接进入当前 Space，各自跳过了项目展开动作。v5 将会话放在展开的项目与检出下面，项目关闭时不会渲染这些行。测试先在相应 Space ID 的项目中点展开，再以原会话 ID 点击行。检出的会话默认展开，现有 `space-session` 仍是会话行标识。[A6 修改](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/agents/homecli-terminal-canvas.spec.ts:204) · [hc05 修改](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/agents/homecli-workbench-tools.spec.ts:126) · [实现](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/WorkbenchSpaces.tsx:121) · [原型展开项目后渲染检出与会话](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L65-L78) |
| 4 · shell Claude／Codex 恢复后定位 | Lead 在 `hc/views` 同样复现了 :1699 的 `history-locate` 超时，已交 t2bm。本分支以 `4b0d8fa2` 撤回该用例的改动，`shell.spec.ts` 与 `d2e9c01b` 一致。[hc/views 复验日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bm-10b/e2e.log:33) |
| 5 · hc05 Pi 历史首行超时 | `d2e9c01b` 使用旧夹具，t2bm 的 `ccb20fd0` 改为通过 Pi 设置固定历史目录并核对列表响应。两个入口都将辅助栏设置为 `history`，沿用同一挂载目标和检出查询。Lead 在含 `2810e9f7` 的 `hc/views` 候选确认用例通过，本票跳过。[旧夹具失败日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/frame-01/e2e.log:263) · [hc/views 通过日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bm-10/e2e.log:43) |

### 已运行验证

- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx` 通过，28 个用例。该文件覆盖 Space 页头、页签保活和从展开项目接回终端。[运行日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task09/unit.txt)
- 最终三个改动文件通过 `oxfmt --check`、`oxlint -c oxlint.json` 与 `git diff --check`。按 Modern Web Guidance 核对了项目展开与视图页签的可访问语义。[验证附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task09/)

### Lead 复跑的 E2E

| E2E spec | 用例 |
| --- | --- |
| `tests/e2e/agents/homecli-machines.spec.ts` | hc01 A1 A7 A12 同路径按机器保存，重开恢复上次选择与颜色，隐藏恢复和删除只影响配置<br>hc02 本机关联工作树添加后只保存主 Space，分离 HEAD 可直接打开文件 |
| `tests/e2e/agents/homecli-terminal-canvas.spec.ts` | A6 收起接回原 Shell，中断前台后单独确认终止 |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | hc05 同标签跨检出切换时文件、变更、图谱和下一次启动跟随原窗格 |

### 未运行的验证

E2E 和截图由 Lead 执行。未运行构建、打包、单包或全仓类型检查、全仓 lint、全量单测和 `pnpm knip`。三项 Space 菜单连接判断失败由 hc/core 的 `bbba7f9f` 承接。

## 阻碍与接续

本票无阻碍。第 4 项由 t2bm 接续，第 5 项已有 Lead 在 `hc/views` 上的通过记录。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：收到 `b4ca822f`（四个 spec 的定位调整）。在 hc/core 与 hc/views 合入后的整合候选上统一复跑，转 task10 整合。

2026-12-04 Lead：已由 task10 整合后通过。done。
