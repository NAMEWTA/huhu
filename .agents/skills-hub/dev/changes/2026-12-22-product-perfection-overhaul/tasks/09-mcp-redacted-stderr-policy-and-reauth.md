# 09 MCP 脱敏 stderr、按源网络策略、配置指纹重授与三页签精修

规格：[spec.md](../spec.md) 第一节远程终端与 MCP、[plugin-experience-blueprint.md](../plugin-experience-blueprint.md) 第一节 B10 与第二节第 10 条（M03/N03）。
共享上下文：[plan.md](../plan.md) 共享上下文（保留用户主动配置的本机回环 MCP 可用，严禁把原始密钥/令牌泄漏进 stderr 诊断或复制文本）。
影响关系：修复 stdio 丢弃 stderr 诊断与缺失统一网络目标/重定向逐跳校验的安全缺口；为 `22`（Versioning 显式 MCP 可移植同步预览）提供严格的脱敏可移植字段输出；通过扩展点解耦对 `@huhu/workbench` `SshHostGrants` 的硬编码。
交付：捕获结构化退出原因与限量脱敏 `stderr` 片段；按来源与传输类型实施回环/私网/远端与重定向逐跳校验（不误拦用户主动配置的本机 MCP）；许可预览与授权严格绑定 `(sourceRevision, configFingerprint)`，配置变更立即失效旧授权强制重授；支持 OAuth 取消重登与预注册 Client；Windows 进程退出清理受控验证仅回收所属子进程树；拆分为清晰 3 子页签（服务与策略 / 工具目录虚拟化 / 外部来源）、统一中文导航、接入 `useEngineEvents`、Web 密钥与工具密钥分离展示、修正硬编码 `"0.0.1"`，并提供仅含可移植字段的脱敏导出接口供 `22` 消费。
直接依赖：[03](03-shared-ui-primitives-and-css-baseline.md) 的 `<KeyValueGrid>` 与 `<ConfirmDialog>` 共享原语。
边界：唯一写入者覆盖 `plugins/mcp/**` 与必要的插件授权面板扩展点声明；严禁放宽默认 MCP 开放权限或将非可移植字段（`cwd`、命令路径、参数秘密、本机授权、密钥、令牌）暴露给同步导出接口。
体验依据（UI 交互参考）：离线原型 SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`（`views-ops.js` `renderMcpView`、`app.js` `mcp-*`）。
当前代码指针：`plugins/mcp/src/engine/stdio.ts:36-55`、`transport.ts:20-40,53-64,80-111`、`runtime.ts:168-181`、`index.ts:51-52,74-97,105-107,119-122,211-216`、`import.ts:301-328`；实施前复核行号。

## 实施要点
- `stderr` 采集必须设置严格字节上限并经集中脱敏器替换 `Authorization`、Bearer、Token、API Key、命令行凭据参数，UI 与一键复制仅拿到脱敏截断片段。
- 供外部同步调用的导出函数（`import.ts:301-328` 基础上进一步过滤）必须显式剔除 `cwd`、绝对命令路径、含秘密参数、本机授权、密钥、令牌和工具开放决定。
- 150+ 工具目录使用虚拟化渲染；委派到期或撤权时在途与新调用立即拒绝。

## 验收
- [x] stdio 子进程异常退出时展示结构化原因与脱敏截断 `stderr`（含模拟密钥与驼峰参数均被替换为脱敏占位，原密钥零泄漏）；Windows `.cmd`/`.bat`/npm 风格脚本与原生 `.exe` 零注入且完整透传字面 argv，退出仅回收所属子进程树；由 `plugins/mcp` 单测（`stdio.test.ts` 12/12、`mcp-sources.test.ts` 52/52）验证。
- [x] 用户主动配置的本机回环 MCP 正常放行，恶意重定向跨向未授权内网/远端与 OAuth 自连在逐跳校验中被拦截；来源配置改动导致 `configFingerprint` 变化后旧许可立即失效并要求重授；OAuth 取消后可干净重登；由单测（`network.test.ts` 6/6、`mcp-routing.test.ts` 18/18、`mcp-sources.test.ts` 52/52）验证。
- [x] 可移植导出单测证明 `exportPortableMcpSources` 绝不含 `cwd`、本机命令路径、参数秘密、密钥与本机授权（为 `22` 交付稳定契约）；3 子页签、虚拟化工具目录与 `useEngineEvents` 联动及 `grantPanels` 扩展点由单测（`mcp-sources-panel.test.ts` 12/12、`settings-pages.test.ts` 9/9、`system-motion.test.tsx` 22/22）验证（对应 Playwright E2E 纳入 Wave 1 组级门禁由 Lead 串行执行）。

## 验证入口
- 实施者逐文件运行 `pnpm exec vitest run plugins/mcp/test/<文件>`；提交 Playwright spec 名单交 Lead 串行执行。
