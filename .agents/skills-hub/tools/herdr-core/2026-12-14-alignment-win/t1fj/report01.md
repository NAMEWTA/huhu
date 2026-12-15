# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1fj
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fj\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fj\report01.md
- 业务验收报告 — 无独立业务票。主树 .agents/skills-hub/dev/changes/2026-12-13-program-system-alignment/evidences/01-knowledge.md、02-workbench.md、03-sessions.md 与成员同名报告由 Lead 更新。
- 执行结果 — done（只读 Diff 审查交回。建议暂缓涉及混合权限导出的签收，整体验收仍待 Lead）

## 成果与运行指针

HC_TERMINAL_ID、topic.md、manifest.tsv 的 t1fj / task01.md / active 已核对。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，alignment/e2e-recheck。git -c core.symlinks=false 的 rev-parse、merge-base、diff 确认左端即合并基点 f1f70fe928f76a0603feb6bdfea52b790b6ac051，右端 2a2c62f3e52fe2b79ed6c0a8a159874280c5deda，88 文件含协作记录。右端至 7eaf33526a990f9eca540f57ae3c1d977303ab72 仅 program.md 增 10 行。以下行号指产品右端，未纳入工作区差异。观察随回执交回，无运行附件。

按 huhu-development-gpt 的 Diff 角色对照主树联合 spec §2–5、组合 01–03、工作台 J05–07、J10–11、J15、J17–20 与 P7 确认及原型、Wiki S3–S8、性能 F1/F4 和七项验证 §1–2。审查 Engine、Kernel、Editor、UI、Workbench、HomeCLI、Tasks、SSH、Ledger 与相关单测及 E2E，追踪 Notes 与 Vault 依赖。对读 t1d9/report01–04、t1ff、t1fg、t1fh 的 report01 及组合回执。Windows 原件下文相对主树 temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/。

### 规格轴

**高影响，组合 01 / W，混合范围导出会把正常权限裁剪判成文件变化。** 既有路径，右端仍在。代码可推出下列条件下整包失败，未实机复现。没有证据表明被拒内容已交付。

1. 在临时库登记两个正文简单、无链接、哈希已接纳且来源配置均允许 export 的普通 Markdown 来源 A、B，分属两个范围。使用有数据包管理权、仅获 A 范围 export 的受邀测试主体。保持内容及授权不变，分别走服务器保存和浏览器下载。再给同一主体补齐 B 授权，换新文件名重复，另以仅含 A 的库对照。
2. packages/kernel/src/capabilities/package.ts:127–130,262–268,273–305 先执行 selection.includeFile，再按当前主体 allowPath(...,"export") 排除 B。apps/engine/src/boot.ts:286,295–300 调到 plugins/notes/src/engine/knowledge/package.ts:84–100，来源本身合格即把 B 的哈希写进 included。主体限制见 plugins/notes/src/engine/knowledge/access.ts:141–158、packages/kernel/src/knowledge-access.ts:141–147,210。此时 B 已计入待核清单。
3. packages/vault/src/package/package.ts:62–65,92–94,123–129 仅对最终入包文件生成 entries。经 apps/engine/src/boot.ts:302–313 返回 Notes 的 package.ts:105–110 时，written.get(B) 缺失，必与已记哈希不同而抛 VERSION_CONFLICT，发生在最终发布和回执投影之前。用户看不到成功回执，重复相同选择也无法完成。具体外显错误以 Dispatcher 映射为准。
4. 对照 packages/kernel/test/knowledge-access.test.ts:152–166,178,218–222,284，预期允许项存在、拒绝项缺席，撤权后旧意图拒绝。该例直接注册能力，缺 Engine 的 withSnapshot，且 B 自身无 export。新增 knowledge-supplement.test.ts:12–17 只测回执投影。请由 Lead 用真实 Engine 补上述交集样本，按最终授权集合登记必核文件，保留入包后哈希与撤权复核。验 ZIP 恰含获准内容，未获准项不贡献标题和计数，权限中途变化仍终止。若产品决定整包拒绝，应明确契约、提示和对应测试，不能按文件版本冲突签收。

**中影响，J11 的 820px Escape 证据缺口。** tests/e2e/ssh/prototype-workbench.spec.ts:252,264–278 的标题声称 819 和 820 均可按 Escape 关闭。两次 820 仅断言 aria-expanded=false，打开、从搜索框按 Escape、隐藏及回焦均发生在 819。即便只在 820 无法打开或回焦，该例仍能通过。请在两个宽度分别完成真实打开、搜索框聚焦、Escape、隐藏和触发器回焦，最后到 821 确认可见常驻栏。没有据此判定 820 产品失效。

### 边界与前次发现回查

- 导出回执。freeze-f1f70fe92/11-all-e2e/errors-current.json:429–432,1077–1080 的 P05 和 web-file-transfer 首轮止于存储。dev-f1f70fe92/08-business/run.log:894–908 才到保存时的不可访问提示。Kernel knowledge-access.ts:287–291,310–320 只豁免 save.path 与 restore.targetDir，其他路径仍检查。绑定 :109 对浏览器默认 recall，实际出包 package.ts:119–130 明确用 export，不能据默认值推断正文按 recall 出包。save、restore 为 admin，恢复复核主体目录、版本与目标不存在（:337–350）。下载创建、逐块复核和清理见 :280–331，恢复治理见 boot.ts:322–329 与 Notes knowledge/package.ts:119–155,178–217。旧包重放、二次同名、取消和撤权仍须实测。Engine boot.ts:380 只统一相对路径分隔符，capability-catalog.test.ts 增加同一修订的预览、确认与撤销。
- t1d9 的 W 相关项已有针对性代码。Notes knowledge/forget.ts:421–447 对普通草稿复核哈希、删除并记失败，jobs.ts:524–534 可从已执行业务恢复检查点。Kernel knowledge-access.ts:106–109 和 Notes knowledge/recall.ts:672–685,805–836,846–879,1043–1080 对补读用途、证据、超长候选续页与选择复核有处理。旧报告所指直接缺口在这些分支已有修正。集合失效范围、热查询解析成本、进度一致性及跨日批次未取得本版运行结论，不能整批销项。
- 组合 03。HomecliModule.tsx:442–451,1663–1686,2210–2219 按目标成员定位检出，本机书签省去晚到的 Core ID，组件键仍重建。history/HistoryPanel.tsx:52–57,85–111,243–256 按当前目录重取、重匹配身份并恢复列表位置。workbench-motion.test.tsx:2105–2150 覆盖第二批及修订变化。CommitGraph.tsx:210–221 已处理重开定位。SshModule.tsx:64–71,435–462,763–765 分终端保存视图、关闭带确认集合，SSH engine/index.ts:837 复核代次和集合。t1d9/report03 所列上述缺口在代码上已有对应修正。组合 03 回执第 24、28 行区分 r9 光标错位与 765d1a441 的 r10 两例通过，仅 Windows 本地 Shell，不能外推到受邀 Web 或实包 SSH。
- 触摸布局。dev-f1f70fe92/10-p05/run.log:15,23–28 实测混合指针 1280×800，会话高 499，文件区高 146，列表 56，旧比值约 38.4%。ConnectionWorkspace.tsx:451、workbench.css:469,554–556,658–714 把宽度移至会话，粗指针且容器大于 720 时文件区占会话全高，窄时上下排。按旧固定开销估计 (499−112−90)/(499−112) 约 76.7%，余量小，不能代替实测。prototype-workbench.spec.ts:101–138 保留 75%、滚动、单 Tab 与 44px。Ledger ledger.css:153–157 仅宽表单间距，ledger.spec.ts:1845,1854 加强账本身份核对。
- 组合 02。editor.css:122–126 限属性区半高并独立滚动，SwipeActionRow.tsx:145,180–187,254–264 保留滑动尾击拦截，TaskDetail.tsx:139–153 仅滚动当前编辑字段，观察器卸载断开。ToolPolicyCatalog.tsx:109–123,484–486 等活动层再消费回焦，system-motion.test.tsx:431 起覆盖后续不抢焦点。组合 02 回执第 16 行起的 03-lead 仅证明旧版定向场景。task-journey.spec.ts 批量移动同时轮询两项均为空，仍需重开读回。shell.spec.ts:29–38,630,1380,1498–1507 通过键盘输入计算表达式并核对输出、逐条核对历史正文和回焦。未见将业务结果改成预填成功。

### 规范轴

本差异未见新兼容层、直接替代宿主接口、停动画或削减 UX12 trial。采用本机已缓存 Modern Web Guidance 离线 search、retrieve 查焦点和减少动效。tests/e2e/knowledge/compact-inbox.spec.ts 和 workflows/inbox-long-list.spec.ts:65–76 在测试窗口下调最小尺寸后进入窄布局，证明内容响应的范围有限，不能据此声称原生窗口可缩到 760。UI09 的粗指针尺寸和真实事件断言可与桌面分开验。SSH 820 标题超出断言范围，需补证。未把旧版诊断、模拟存储或定向成功记为整合通过。

## 阻碍与接续

只读工作已完成。建议 Lead 优先核实混合授权与 820 操作，再按本机门槛串行安排以下验证。仅使用隔离数据。

1. 真实 Engine 增加上述混合授权对照。分别执行 pnpm exec vitest run packages/kernel/test/knowledge-access.test.ts 和 pnpm exec vitest run packages/kernel/test/browser-package.test.ts，再执行 pnpm e2e tests/e2e/workflows/web-file-transfer.spec.ts -g "无保存器大文件与数据包"。核对保存后列表、两种恢复的磁盘正文、旧版本拒绝、重复目标和未领取下载清理。另跑 tests/e2e/knowledge/knowledge-combined.spec.ts 的更正后联查、归档与撤权。
2. pnpm e2e tests/e2e/ssh/prototype-workbench.spec.ts -g "P05 抽屉高度|SSH 主机目录"。记录粗细指针、720/721 容器、819/820/821 外壳、拖动前后两栏实际矩形和列表比值。对照 tests/e2e/workflows/ui09-professional-tracks.spec.ts 与 ledger.spec.ts 的 P02 两本账。另以同主机两终端切机返回、确认期间集合变化和断线复核代次。
3. pnpm e2e tests/e2e/shell.spec.ts -g "ACC-AG-08|ACC-AG-04|homecli 历史"。逐文件复测 agents/homecli-workbench-tools.spec.ts、workflows/task-journey.spec.ts、knowledge/compact-inbox.spec.ts 和 workflows/inbox-long-list.spec.ts。保留真实输入、任务 ID、撤销、中文合成与跨端读回，另按 V 的两主题千条数据及每动作 20 次采集，不用单轮代替。

**未运行的验证**　按 task01，未运行任何单测、E2E、类型、构建、打包、性能采集、截图或实机操作。未联网、未另派、未改产品或业务报告。没有本候选的运行通过结论。旧失败留档，主机存储可用性及新版复验由 Lead 判定。

## Lead 验收

Lead 已核实交回范围、提交 2a2c62f3e52fe2b79ed6c0a8a159874280c5deda 和差异检查。定向验证与集中验收由 Lead 在整合时执行，见整体编排 Windows 第三十六轮起的记录及组合 04。
