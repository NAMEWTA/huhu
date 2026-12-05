# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs
- terminal_address — t2cf
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cf/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cf/report01.md
- 业务验收报告 — 无
- 执行结果 — done（三份产物已落盘；部分上游核对受阻，见下）

## 成果与运行指针

- 身份核对：主机 wta-ubuntu，HC_TERMINAL_ID=t2cf，manifest 中 t2cf/task01.md 为 active，回执文件原先不存在。
- 观察基线：Issue 基线 ab05a941；本次核实的 HEAD b391f0a6993dc616db1ba985c9532411cac8a6f2；漂移 189 个提交。
- 交付文件（仅写入允许的三个文件，未改动源码、测试、配置、依赖、topic、manifest、task 或其他 Change）：
  - /home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/research.md
  - /home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/reuse.md
  - /home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/brief.md
- 关键发现：
  - T3（#22）已落地窄屏 SlideDrawer、data-control-toolbar（21 个文件）、appearance.density、DataTable（30 个文件），#21 应复用。
  - 服务端公开入口仍是基线形态：无公开 Host 配置、无 /readyz、Web 会话无过期、GatewayTokens 无 purpose 字段、凭据宿主仅桌面 Secret Service。
  - Web 入口仍在 apps/desktop/src/web（引用 renderer/workbench.js），无 apps/web。
  - Issue §8.4 基本准确但遗漏：WebSharePanel、CliSection、VaultPage、ReviewDiff、homecli WorkspaceDirectory 与 ScopedTerminal 的剪贴板调用；多处 !!endpoint.token 推断桌面（Web 中全部为假）。
  - Web 深链只覆盖 /tasks、/notes；CSP frame-src 仅允许 huhu-preview:，Web HTML 预览无可用来源。
  - #21 与 #25 共用 boot.ts 与 web-share.spec.ts；#21 与 #24 共用 task-scan-occurrences.ts；#24、#25 快照引用的 apps/web、packages/boot/plugin-manager 与 ThreadAutomationsPanel.tsx 在 HEAD 不存在。

## 阻碍与接续

- 受阻项：Magpie 固定提交 a8371c0b 不在本地 temp/sources/magpie（浅克隆，对象缺失）。7 个 M 系列路径无法按固定提交核对；仅以 700f4127 作旁证，已在 reuse.md 标注。恢复条件：Lead 拉取 a8371c0b 或修订 Issue 引用后，重新核对 M 系列路径与符号。
- 未运行的验证：按任务约定未运行任何构建、测试、类型检查、E2E 或截图；研究结论均来自只读 git 与 grep，已在 research.md §5 列为待核实项（含 HTTP 非安全上下文的真实浏览器行为、H5 布局、静态资源打包与依赖环检测）。
- 待 Lead 决定的问题（完整列表见 brief.md「待决问题」）：访问链接参数名（#key= 与现有 #invite=）、深链范围、Web 中 Mail OAuth 与 HTML 预览方案、服务宿主根密钥、跨 Change 的先后顺序。

## Lead 验收

- 清单决定：`done`（2026-12-05 12:28 +08:00，Lead `t2c8` 验收通过）
- 核验产物：`.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/{research.md,reuse.md,brief.md}` 全部落盘、链接有效、无源码改动；189 提交漂移对账与全仓 HTTP 非安全上下文扫描完整。
- 备注：`research.md` §4 所列 `packages/boot/plugin-manager/...`、`apps/web/tests/preview-boot.e2e.ts`、`ThreadAutomationsPanel.tsx` 为 #25/#24 引用的上游 `deepseek-harness`/`t3code` URL 路径，非 Huhu 仓内路径，Lead 将在跨 Change 契约中澄清。
- 后续安排：回收临时 worker `t2cf`，完成跨 Change 契约对齐后进入 Wave 2。
