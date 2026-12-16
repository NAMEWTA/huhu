# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl
- terminal_address — t1g5
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g5\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g5\report01.md
- 业务验收报告 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/evidences/18-permissions.md`、`.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/evidences/19-knowledge.md`，由 Lead 维护
- 执行结果 — done（完成派发写入范围，待 Lead 整合与验收）

## 成果与运行指针

工作目录为 `D:\Document\code\huhu`，基线为 `main@93ad02760b728577cff26bc57c62679968165d89`。已按 `hc --skill`、`hc get t1g5`、本机 `HC_TERMINAL_ID`、topic 和 manifest 核对 Windows 全局 Core 上的 `codex-impl-e`，指针为 `task01.md / active`。改动在共享工作树，未提交、未改清单。观察结果随终端回告，无运行附件。

- 票 18 的代码在 `packages/workbench/src/gateway/{GatewayModule,McpSourcesPanel,SshHostGrants}.tsx`、`gateway/tool-directory.css`、`packages/workbench/src/settings/{AboutPage,HostAccessPage,StoragePage}.tsx` 和 `plugins/safe/src/ui/{SafeModule.tsx,safe.css}`。开发者测试台、完整第三方声明与高级选项使用共享 Disclosure。测试台仍限定桌面，保留权限检查与结果，并遮盖常见凭据字段和令牌。主机高级域名有值时展开，校验失败展开并聚焦。密钥核对窗口展示接口提供的公开标识，接口没有独立的密码学指纹字段。撤销、只读和一次性保存密钥流程保留。
- SSH 授权依据 `packages/contracts/src/capability.ts` 的 `sshManagementGrantActive`。保留日历的 UTC 策略日期和原始 expiresOn，显示所选日次日 00:00Z 在本库的失效时分和年份。跨界与页面重新可见时刷新判断。直接展示各主体的主机范围、授权状态及拒绝原因。没有改写后端、权限时长或策略版本校验。StoragePage 只改待处理操作时刻与相应导入、取区，未动 Inbox 统计。
- 票 19 的代码在 `plugins/notes/src/ui/{HomeWidget,KnowledgeAgent,KnowledgeJobs,KnowledgeLifecycle,KnowledgeMemory,KnowledgeSearch,KnowledgeWiki,NoteDocument,archives/ArchivesViews,viewers/FileViewer,viewers/ImageAndUnknown,viewers/TextFileView}.tsx`、`notes.css`、`viewers/viewers.css` 和 `plugins/versioning/src/ui/{VersioningModule.tsx,conflicts/ConflictView.tsx,versioning.css}`。作业、核心记忆及 Wiki 去掉技术面板，保留失败原因与重试、证据、来源和历史。精确修订在打开对应详情后核对。冲突共同祖先使用 Disclosure，选择逻辑独立。未改编辑器正文折叠、阅读字阶、模板或引擎。
- 时间沿用票 01 的 `formatVaultInstant`。TimeQueryField 消费 `useWorkbenchTimeZone().zone`。版本历史直接从相同的 `settings.get` 查询读取有效时区，出错及刷新时不取缓存区，未引入系统时区回退。另覆盖网关审计、关于页构建时间、档案、草稿和检索结果。
- 定向测试文件为新增未跟踪的 `packages/workbench/src/gateway/SshHostGrants.test.tsx`（提交时请纳入）、`plugins/notes/test/{knowledge-detail-pane,file-viewer-routing}.test.tsx`、`plugins/safe/test/personal-workspace.test.tsx`、`plugins/versioning/test/conflicts.test.ts`。覆盖跨区与跨日边界、失败重试和去噪、资料库时间字段、来源与版本、审计拒绝状态和三方内容。
- 已按 Modern Web Guidance 的 search 和 retrieve 流程核对披露、时区与字阶。限定范围的 `git diff --check` 通过。用 TypeScript createSourceFile 只解析 26 个 TS/TSX 文件，用 PostCSS 只解析 5 个样式文件，均无语法错误。静态扫描 9 个业务点为 4 个共享披露、1 个直接权限表、1 个按需核对窗口及 3 处移除技术面板，目标界面无原生 details/summary 或设备本地时间格式化残留。

## 阻碍与接续

派发单的严格写入清单没有包含下列位置，需 Lead 在整合时收口。

- `packages/workbench/test/system-motion.test.tsx:316` 仍断言原生 details.open 为 false。该夹具已有 publicOrigin，改为核对「高级选项」按钮 aria-expanded 为 true，折叠再展开后仍应读到原值。旧选择器 `packages/workbench/src/settings/host-access.css` 的 .shell-host-access-advanced、.shell-host-key-id 和 `packages/workbench/src/shell/shell.css` 的 .shell-about-hero h1 已无对应节点，待清理。
- `tests/e2e/shell.spec.ts:2099` 与 `tests/e2e/workflows/mcp-aggregation.spec.ts:33` 改查共享披露按钮及 aria-expanded。`tests/e2e/ssh/management-grants.spec.ts` 的授权行应核对本库投影而非原始日期，后端 expiresOn 断言保留。`tests/e2e/knowledge/{wiki-first-build,memory-maintenance}.spec.ts`、`tests/e2e/workflows/automations-ux09.spec.ts:369` 仍依赖技术详情、用量或内部记录编号，需改查来源、状态、重试时间与内部编号不出现。
- 两票要求的命名 E2E「授权到期按库时间解释且不延长」和「知识作业与文档折叠互不影响」位于 `tests/e2e/workflows/{gateway-availability,p7-knowledge}.spec.ts`，本次未写。领域说明 mcp-gateway、knowledge-memory、导航和业务验收记录也在写入范围外。

## 未运行的验证

按派发约定未运行 Vitest、类型检查、lint、构建、E2E、截图和实机验证。Lead 可按资源规则逐份运行上列五个测试文件及票据指定的 `packages/workbench/test/resources.test.ts`、`apps/engine/test/public-host.test.ts`、`plugins/notes/test/knowledge-search.test.ts`。仍需复核键盘、主题与窄屏、撤销和失效后的真实调用、文档折叠往返及冲突选择。未将静态结果计为运行验收。

## Lead 验收

- 验收结论：accepted（2026-12-16）
- 定向单测验证：`plugins/versioning/test/conflicts.test.ts`（11/11）、`plugins/safe/test/personal-workspace.test.tsx`（23/23）、`plugins/notes/test/knowledge-detail-pane.test.tsx`（22/22）、`packages/workbench/src/gateway/SshHostGrants.test.tsx`（1/1）全部通过。
- 接续登记：`packages/workbench/test/system-motion.test.tsx:316` 断言、`host-access.css`/`shell.css` 废弃选择器、范围外 E2E 规格与 `mcp-gateway.md`/`knowledge-memory.md` 纳入收口批次处理。
