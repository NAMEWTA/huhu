# 07 在真实工作台、外部工具和定时回调中验证启停

**规格与父项**　承担 P39–P42 的整合回归，将 P04、P05、P08、P09、P13、P15、P17–P18、P20–P38 串入实际入口。用户要求检查真实注册、资源与副作用，以及停用期间的零投递。[NAMEWTA/huhu #25 · 【插件管理】功能插件按 manifest 声明默认启停，缺省关闭；按 Vault 保留选择并在各入口生效](../source/issue-25.md#实施顺序与验收) · [验收编号](../spec.md#验收)

**共享上下文**　基线 `b391f0a6`，D01 的旧 Vault 口径、D02 的十一项矩阵、D10 的逐例前置、D11 的跨 Change 顺序。K1 固定验证旧偏好不产生覆盖、包与授权保全。K2 的十一项默认值按实施前确认的矩阵设置夹具。当前 #25 可在现有 Web 分享入口上验收。[D10](../decisions.md#d10-测试前置条件逐个声明不设全开兜底) · [现有测试盘点](../research.md#5-测试前置假设盘点)

**交付**　现有 E2E 显式准备所需插件，新回归从临时 Vault 真正开启、关闭、再开启同一插件，比较真实桌面/Web 的可见入口、CLI/MCP 的调用结果、资源及按时投递数。给 Lead 可逐条运行的 spec、用例名与通过判据。

**直接依赖**

- [02 测试辅助与启动](02-preferences-and-startup-reconcile.md) 的按 Vault 写覆盖辅助、空白 Vault 启动和只读样本。
- [03 管理与执行入口](03-management-projection-and-dependencies.md) 的权威投影、依赖与并发语义、Dispatcher 守卫和停用清理。
- [04 外部安装](04-external-install-and-trust.md) 的安装成功保持关闭、内容重新信任及名称/回滚断言。
- [06 正式插件中心](06-plugin-center-ui.md) 的真实控件、稳定选择器、与确认原型对应的状态和入口。

**边界**　本票唯一维护本 Change 受影响的 `tests/e2e` 前置、spec 和测试用辅助。E2E 夹具通过 02 的 Node 辅助和 `openApp(..., prepareVault)` 明确列出需要的插件。Vitest 旧格式夹具的写者为 02，实际运行验证归 Lead。若在计数或回执中发现实现问题，交回对应业务票修复，然后复验该路径。

**当前代码指针**　`shell.spec.ts` 的插件中心回归会重启 Vault。`web-share.spec.ts` 已有真实浏览器、CLI 进程及 MCP SDK 连接，原用例先取消工具开放再停业务插件，需新增保持授权不动的独立场景。`automation-center.spec.ts` 的 AW6/AU16/AU17 已读取计划 `planId/intent/revision/nextAt/availability`。[启动夹具](../../../../../../../../tests/e2e/helpers/launch.ts) · [桌面路径](../../../../../../../../tests/e2e/shell.spec.ts) · [桌面、Web、CLI、MCP](https://github.com/NAMEWTA/huhu/blob/c38e8c9443a3d79f3da9ec7da5ef9b243beccef8/tests/e2e/workflows/web-share.spec.ts) · [Task 提醒与投递](../../../../../../../../tests/e2e/workflows/automation-center.spec.ts)

## 实施要点

1. 审计 `plugins.list/setEnabled`、旧 `plugins.json`、直接导航到默认关模块和隐含工具可用的 spec。只为需要业务插件的用例准备最小覆盖。一个全新 Vault 专门验证自然默认和扫描三样例。将 `independent-runtime.spec.ts`、`acceptance.spec.ts` 的旧格式及断言换成新契约，同时核对 02 已处置的 `apps/engine/test/web-share.test.ts`。P42 专用旧样本保持原始字节以测拒读。[独立 SSH 夹具](../../../../../../../../tests/e2e/ssh/independent-runtime.spec.ts) · [综合用例](../../../../../../../../tests/e2e/workflows/acceptance.spec.ts) · [Engine Web 夹具](../../../../../../../../apps/engine/test/web-share.test.ts)
2. P39 使用同一个具有命令、页面/卡片和可计数后台回调的插件。可用内置 Tasks 的 `tasks.new`、任务页/Widget 与 `dispatch.startRecovery` 所属作用域。先准备待处理回执，确保每个观察窗口确有可触发的后台工作。在隔离测试接收端记录每个独立输入的执行回执或投递数。对 `apply/dispose`、监听与定时器数量再用 03 的生命周期计数相互核对。三轮在各自的确定触发点读计数增量，关后无执行，再开恰一次。实际的 `tasks` 贡献和监听均已有源码入口。[Tasks 清单](../../../../../../../../plugins/tasks/huhu-plugin.json) · [Tasks 作用域](../../../../../../../../plugins/tasks/src/engine/index.ts)
3. P40 在明确启用 `mcp` 和监听、开放目标能力、签发测试令牌之后，先证明业务调用可成功。保持工具开放与同一令牌不变，只关闭目标业务插件。Desktop/Web 直接访问、CLI `capabilities list/call`、SDK `tools/list` 与原工具名 `tools/call` 都要核对实际结果/副作用。另设全关样本验证宿主可达，避免关闭 MCP 通道掩盖对业务插件的检查。确认两端均从同一个 Engine 获取状态。
4. P36/P37 让 Automations 运行，保留同一 Task 提醒 `planId` 与用户参数。覆盖关闭前、关闭期间一个实际到期时刻、重开后一个符合调度策略的时刻，按发生标识与投递回执计数，不靠固定等待或截屏推断。再核对一条已暂停计划仍为暂停。本票合入 `tests/e2e/workflows/automation-center.spec.ts` 的 `P36 来源停用期间零投递` 与 `tests/e2e/workflows/web-share.spec.ts` 的 `P40 保持工具授权后停用插件` 后，由 Lead 将交接提交分别移交 [#24 09](../../feature_2026-12-05-issue-24-automations-refactor/tasks/09-registration-scale-e2e.md)（改写 `automation-center.spec.ts` 时保留 P36 零投递判据）与 [#21 03](../../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/03-access-keys-and-browser-sessions.md)（改名 `web-share.spec.ts → web-host.spec.ts` 时保全 P40 断言）。
5. 准备真实桌面与浏览器的首屏慢响应样本、关闭页面/固定卡片、依赖确认取消/确认、失败后的重读及重信任。与 05 固定指纹的原型同屏宽、主题、密度逐页对照。Lead 负责运行与 Linux 视觉取证。

## 验收

- [ ] P39 用同一插件先记录命令/页面/Widget、已成功调用和后台计数，再执行开→关→开。关闭期间无新处理、回调或派遣，恢复后不重复。现有 CLI/MCP 授权未改，真实旧引用失效。
- [ ] P36–P38 计划停用期间记录 `blocked / plugin-disabled`、`nextAt: null` 与投递零增量，恢复后保持原有参数与计划数量。另一个可写 Vault 十一个可选插件全关后仍可从宿主管理页开启一项。
- [ ] P04、P05、P08、P09、P20、P27–P31 桌面与 Web 首屏、切换两库、重复操作和重启均显示权威意图与运行状态。状态未就绪无业务入口闪现。
- [ ] P41、P42 覆盖所有三处旧夹具（含 02 的 Vitest 文件）、新格式、无覆盖、两 Vault 与旧格式拒读样本。只读与重复打开时比较安装包、业务哨兵、授权和偏好字节，验证无兼容直接替换与重新配置生效。
- [ ] 把实际 spec 路径、用例名、夹具前提和未运行项交 Lead。Lead 在整合候选上记录真实结果，组件断言与文档检查不作 E2E、计数或视觉验收。

## 验证入口

以下为拟新增或扩展的用例名，实施者编写 Playwright spec，按项目分工只写不跑。Lead 在仓库根按路径和 `-g` 串行使用一个 Playwright worker。

| spec 与筛选 | Lead 核对的结果 |
| --- | --- |
| `pnpm e2e tests/e2e/shell.spec.ts -g 'P04 三个清单的首次扫描'` | 三者在中心可见，重复扫描无运行副作用，启动后只运行满足条件的默认开样例 |
| `pnpm e2e tests/e2e/shell.spec.ts -g 'P38 全关后重新开启'` | 核心管理、待加载/停用占位、全关恢复 |
| `pnpm e2e tests/e2e/shell.spec.ts -g 'P39 插件开关与后台计数'` | 同插件命令、页面/卡片、作用域回收与三轮计数 |
| `pnpm e2e tests/e2e/workflows/web-share.spec.ts -g 'P40 保持工具授权后停用插件'` | Desktop/Web 刷新、CLI 真进程、MCP SDK 旧引用拒绝及重启选择 |
| `pnpm e2e tests/e2e/workflows/automation-center.spec.ts -g 'P36 来源停用期间零投递'` | 保留同一计划、到点回执零、恢复及暂停策略 |
| `pnpm e2e tests/e2e/shell.spec.ts -g 'P42 旧 Vault 重开与恢复默认'` | K1 当前口径、重复/只读打开、包和业务数据哨兵 |
| `pnpm e2e tests/e2e/shell.spec.ts -g 'P29 确认依赖与外部内容'` | 真实详情和发现页走通确认、取消、重读与重试 |

开发期只运行受影响文件，实施者如需验证既有单测辅助，在资源门槛满足时仅单文件运行 `pnpm exec vitest run apps/engine/test/web-share.test.ts`。Lead 独占 E2E、Linux 截图与最终整套验证。结果需要标出未运行项。[仓库资源与测试规则](../../../../../../../../AGENTS.md)
