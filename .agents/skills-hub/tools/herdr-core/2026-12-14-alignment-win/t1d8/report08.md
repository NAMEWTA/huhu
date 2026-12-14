# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d8
- task — task08.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\task08.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\report08.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\12-capabilities.md（预定位置，留给 Lead 维护）
- 执行结果 — done（U12 实施与用例交回，待 Lead 整合、验证和验收）

## 成果与运行指针

Windows 本机 Core，HC_TERMINAL_ID=t1d8。已核对 topic.md、manifest.tsv 的 active 行及 task08.md。在 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui 的 alignment/ui 工作，派发基准 a6e5637939d10cd532b28dc2b4214a55a76c5a8c。共享分支期间有其他票提交，本票提交 1f9f8a14b3a475cedfae90716e5cd2679edfb05a（父提交 f1fe3ed021cdf626004c3350841a0e3e93ff8758）。另有提交 12054126f907efe61f847322fc4004fe614fdd4a。待并行保险箱票提交且 shell.spec.ts 已干净后，仅为本票的两个用例各补一行确认操作。提交后本票 18 个路径无未提交改动。按指定环境变量工作。提交前仅对本票路径执行 git -c core.symlinks=false diff --check 和 diff --cached --check，均通过。用 commit --only 逐路径提交，未合并、推送、清理或编辑业务报告，无附件。

依据主树 tasks/12-capabilities.md、J13、C07–C10、J18–J20、D20、M03/M05、screens.md 与 P7 的 plugin-center.js、gateway.js、shell.css。实现前按 zh-modern-web-guidance 完成 Modern Web Guidance 的 search、retrieve，查阅表单、对话框、键盘焦点与响应式布局。复用现有宿主接口、共享控件、插件列表和策略预览、版本校验及写入流程。

- 插件中心按来源和启停筛选。运行时、权限与依赖和详情分列当前资料库的用户选择、默认值、实际状态与原因。声明的能力按同一插件名和能力名核对当前授权，读取失败保留清单并允许重试。恢复默认先说明作用范围并聚焦取消，原信任与依赖确认继续执行。
- 网关分开显示服务、授权选择、匹配数与当前可调用数。所属插件停用时可查看内置目录和管理插件。服务启停须确认，端口错误保留输入，取消不写入，缺少可确认的入口时禁用配置复制。开发者测试台和本机桌面操作仅在桌面显示。CLI 按所选资料库提示授权范围，读取失败可重试。
- 四类目录保留外部读取失败、重试和来源管理入口。内置能力详情可转到所属插件，同一引擎连接返回时按能力名筛选并归焦。未改会话、凭据、开放策略或内核。当前状态不能代替调用时对访问密钥、资源授权、参数与上游的再次校验。
- 单测覆盖恢复默认的取消和确认、权限归属、服务与宿主状态不一致、失效来源、SSH 主机授权。Playwright 增补新库与显式启用、菜单失效和入口顺序、键盘往返、错误与取消、窄屏目录、无效导入和知识工具名单。现有网关启停、剪贴板和 SSH 设置流程同步处理确认。

### 提交文件

- packages/workbench/src/gateway/CliSection.tsx
- packages/workbench/src/gateway/GatewayModule.tsx
- packages/workbench/src/gateway/McpSourcesPanel.tsx
- packages/workbench/src/gateway/ToolPolicyCatalog.tsx
- packages/workbench/src/gateway/tool-directory.css
- packages/workbench/src/gateway/tool-directory.ts
- packages/workbench/src/plugins/DiscoverPanel.tsx
- packages/workbench/src/plugins/PluginCenterModule.tsx
- packages/workbench/src/plugins/capability-link.ts
- packages/workbench/src/plugins/plugin-center.css
- packages/workbench/test/plugin-center.test.tsx
- packages/workbench/test/tool-directory.test.ts
- tests/e2e/shell.spec.ts
- tests/e2e/ssh/settings.spec.ts
- tests/e2e/workflows/acceptance.spec.ts
- tests/e2e/workflows/gateway-availability.spec.ts
- tests/e2e/workflows/plugin-center-layout.spec.ts
- tests/e2e/workflows/t3-ui-06-modules.spec.ts

## 阻碍与接续

- 派发基线的共享知识契约仍有 knowledge.index.status 与 knowledge.index.rebuild。按分工没有改动知识模块或在客户端隐藏后端注册项。整合撤下两项能力的知识票后，再执行 gateway-availability 的知识用例。对照 tools.md 按名称检查 22 项可开放、24 项桌面专属、默认开放 0 项，核对两项旧名在注册、网关与插件授权均消失。该断言在旧契约上预计不满足。
- 两个 SHA 之间有其他分工的提交。按本票 SHA 追溯改动，末个提交只涉及 shell.spec.ts 中的网关启动和恢复默认。
- Lead 在同一候选上对照 P7 的插件、权限、运行时、网关与配置、phone-plugins 和 phone-gateway。复核真实新库与显式启用、当前页停用后去向、卡片不可用及恢复、M03 快捷操作与 M05 功能栏、断网与只读、宿主切换、CLI/MCP 发现与实际调用。逐项复核同视口主题浅暗、字号、紧凑与触摸、减少动效、焦点归还、读屏名称、触摸命中及遮挡。没有视觉比对或运行验收结论。

## 未运行的验证

遵照 task08 的 Lead 独占约定，未运行单测、E2E、类型检查、lint、安装、构建、打包、视觉截图及其他运行验证。以下均待 Lead 在满足资源门槛后于整合检出逐项串行执行，不计为通过。

~~~powershell
pnpm exec vitest run packages/workbench/test/plugin-center.test.tsx
pnpm exec vitest run packages/workbench/test/tool-directory.test.ts
pnpm exec vitest run packages/workbench/test/system-motion.test.tsx -t '插件中心|卸载扩展|网关|取消 MCP 服务编辑'
pnpm e2e tests/e2e/workflows/plugin-center-layout.spec.ts -g '插件中心页首动作|插件选择同步更新'
pnpm e2e tests/e2e/workflows/gateway-availability.spec.ts -g '新库未启用外部来源|端口错误与取消启动|切换后的知识工具'
pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g 'UX13 能力网关 MCP|能力网关：逐项即时保存'
pnpm e2e tests/e2e/workflows/t3-ui-06-modules.spec.ts -g 'T3 插件中心、网关及健康中心'
pnpm e2e tests/e2e/ssh/settings.spec.ts -g 'SSH settings reflect the shared gateway policy'
pnpm e2e tests/e2e/shell.spec.ts -g '插件中心：停用知识库|网关·命令行|能力网关：开放|P39 插件开关|P42 旧 Vault|P29 确认依赖'
pnpm e2e tests/e2e/workflows/mcp-aggregation.spec.ts -g 'UX14 工具授权|U08 统一目录|U08 网关工具|P3 正式来源页面|桌面与获邀 Web 窄窗|P4 独立 Web'
pnpm e2e tests/e2e/workflows/plugin-cold-start.spec.ts -g '旅程 1'
pnpm e2e tests/e2e/knowledge/unified-recall.spec.ts -g 'M04 CLI'
pnpm typecheck
~~~

候选包验收须由 Lead 使用隔离包装器运行 tests/e2e/workflows/gateway-package-boundaries.spec.ts 的「G8.2 同包批量授权拒绝陈旧策略，Web 缺资源和缺入口返回明确错误」。直接调用 spec 会受 HUHU_GATEWAY_BOUNDARY_ACCEPTANCE 门控，跳过不算通过。Linux 候选环境按实际产物填入以下参数。

~~~bash
bash scripts/accept-linux-candidate.sh gateway "$APPIMAGE" "$SHA256" "$GIT_SHA" "$CODEX"
~~~

## Lead 验收
Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/12-capabilities.md)。
