# 13 首连 WS 订阅先行去重、细粒度订阅与 4 槽安全保活 LRU

规格：[spec.md](../spec.md) 第一、三节、[performance-engineering.md](../performance-engineering.md) 第二节（K05/F06/F49）、[roadmap-and-prototype-plan.md](../roadmap-and-prototype-plan.md) W2-B/P3。
共享上下文：[plan.md](../plan.md) 共享上下文（严守 K05：消除首连 WS 重复全量拉取绝不能引入 HTTP 之后、WS 之前漏变更窗口；4 槽保活含当前页且排除活跃终端；退出、换身份或撤权必须立即清敏卸载）。
影响关系：消除工作台启动期多路重复请求与 `AppShell` 宽泛订阅导致的整壳重渲，并建立带安全边界的模块保活机制；为 `17`（Q1-A/Q5-A/Q6-A 壳层落地）提供细粒度订阅与保活底座。
交付：WS 首次 `hello` 改用“订阅先行 / 带 `epoch + seq` 水印补偿”机制消除无变更时的冗余全量重拉（存在并发写入时精准补齐零漏事件）；合并 `WorkbenchShell` 重复新建的 `EngineClient`（`settings.get`）并优化 `home.summary` 并行依赖读；为 `AppShell` 接入细粒度订阅避免无关字段更新触发整树重渲；落地 **4 个非终端保活槽位 LRU（计入当前页，不含活跃 HomeCLI/SSH 终端）**——4 槽均受保护（未保存草稿）时打开第 5 个非终端页先弹出结算确认（拒绝则留原页并精准还焦），切换退出、更换登录身份或撤权时立即同步卸载清理敏感页面与隐藏定时器。
直接依赖：[11](11-builtin-plugin-registry-and-format-baseline.md) 的 `BuiltinUiModuleEntry` `keepAlive` 策略声明。
边界：唯一写入者覆盖 `packages/workbench/src/engine-client/**`、`packages/workbench/src/shell/AppShell.tsx`（仅订阅、保活槽位与离开结算逻辑，不改顶栏/底栏/Rail 视觉布局，视觉归 `17`）、`apps/engine/src/boot.ts` `home.summary` 并行化（若已由 `11` 拆出则修改对应摘要服务文件）；严禁在保活隐藏态继续运行非必要轮询或保留保险箱明文 DOM。
体验依据（5 页满员结算参考）：离线原型 SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`（`app.js` `navigateModule` / `isModuleProtected` / `lru-settle-5th`、`prototype-review.md` P3）。
当前代码指针：`packages/workbench/src/shell/AppShell.tsx:368-405`、`packages/workbench/src/engine-client/{client,react,query}.ts`、`packages/workbench-app/src/workbench.tsx:227,369-377`、`apps/engine/src/boot.ts:533-550`；实施前复核行号。

## 实施要点
- WS 首连去重必须以服务端单调 `(epoch, seq)` 水印为据：HTTP 初始快照携带水印，WS 订阅建立后仅重放 `> seq` 事件或 `epoch` 变化时全量回拉，绝对杜绝漏事件窗口。
- 4 个非终端保活名额明确包含当前活跃页；活跃终端（`homecli`/`ssh`）独立常驻不占非终端名额且切页不断连；隐藏非活跃面可用 `content-visibility: hidden` + `inert`（Desktop Chromium 152；Web 端按 `zh-modern-web-guidance` 安全降级），并强制挂接停定时器与失权/退出/换身份立即清敏钩子。
- 验证 Home 与 Notes 跨模块联动在保活态下仍准确同步。

## 验收
- [x] 首连 WS 竞态单测覆盖“HTTP 后、WS 前发生并发写入”与“无并发写入”两路：无写入时不触发冗余全量重拉，有写入时 100% 补齐零漏变更；由 `packages/workbench` 与 `apps/engine` 定向单测验证。
- [x] 4 个非终端保活槽（含当前页）全部受保护时点击打开第 5 个非终端模块，弹出受保护结算确认——拒绝后留在原页并还焦，结算释放 1 槽后成功打开第 5 页；期间活跃终端不断连；退出、换身份或撤权时所有旧页与敏感内容立即彻底卸载；由单测及拟新增 Playwright spec 验证。
- [x] Home 与 Notes 在保活状态下新增/编辑文档与完成任务双向联动准确；由定向单测验证。

2026-12-23 暂停时重新打开第二项。分支四槽和真实双终端已通过，整合 A05 后的保险箱快返仍失败。先复验敏感页卸载与重挂，再确认该项。见[试合并证据](../evidences/13-ws-subscribe-first-and-safe-keepalive.md#试合并与暂停)。

2026-12-27 Windows 重新验证。[整合后快返与终端、结算和清敏证据](../evidences/13-ws-subscribe-first-and-safe-keepalive.md)已覆盖第二项。桌面工作集与交互性能在 E3 仍未达标，同版终验留给 A24。

## 验证入口
- 实施者逐文件运行 `pnpm exec vitest run packages/workbench/test/<文件>` 与引擎相关单测；提交 E2E spec 名单交 Lead 串行执行。
