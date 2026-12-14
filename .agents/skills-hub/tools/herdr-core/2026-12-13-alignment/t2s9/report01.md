# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2s9
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2s9/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2s9/report01.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-13-seven-integrated-verification/evidences/02-traces.md
- 执行结果 — done

## 成果与运行指针

仅交本回执，观察经本终端交回。工作目录 /home/wta/projects/huhu。通过 hostname、HC_TERMINAL_ID、hc --version、hc server status、hc get t2s9 和 topic、manifest 核对 wta-ubuntu 默认 Core 0.1.22，ID bf341a064d4a7cf3ad684180ce76bddb，t2s9 当前 task01.md 为 active。

以 git rev-parse、git merge-base、git log、git show、git diff --merge-base、git ls-files --others --exclude-standard、rg、带行号源码及 sha256sum 固定范围。主干基点 429675fd3cbb01436078e01055377609d304f8d3 到 c7c9813e7f0bef78c4ffaa98d560f607449a9ef9 仅一提交，共六文件。另查指定工作区新增文件，审查期间重读了变化的万篇驱动。关键文件 SHA-256 前 12 位如下。

- V01 spec cd3da5190474，probe 3c7555e33d43。
- 万篇 run 82c9e427d93a，协议 7a40b2bcb111，单测 c695c2e457fd，spec 4c7f902f73e0，diagnostics e9beffc4df8f。
- 混合协议 d5733ee5eed0，单测 d191d922087a，spec da6bd20990f4，actions b2cee099f21e，vault 1720ede52291。
- watch-receipts 的 fixture 6a3781bbd1c0，perf.test 17d040074410。独立 process-tree 工具未被所列入口引用，未对其签收。

按 dev-review 由本审查者依次核对两轴。依据 AGENTS.md、整体 plan、七项 spec 和 V01/V02 票、整机性能 spec、P01 原票及 validation.md 第 9、43–50、62 行。已在 /tmp 用 pnpx modern-web-guidance@latest search "measure interaction latency" --skill-version 2026_12_03-43a3eefc 和 retrieve interaction-paint-timing,performance 查阅测量指南。以下均为源码路径与可复查反例，未运行故障注入。

### SSH 与 V01 · 规格轴

未发现本次产品差异导致的阻断性错误。plugins/ssh/src/engine/index.ts:159,185 发布的实体种类与 packages/workbench/src/engine-client/react.tsx:55–82、query.ts:71–102,173–175 的分支一致。按 Vault 和能力匹配，在途首次读取完成后合并补读，检查订阅存活与缓存对象身份。SshModule.tsx:112,287–293 和 WorkspaceLibrary.tsx:102,149–153 共用查询，保留连接及主机密钥提示。未见额外权限或首页刷新。engine-client.test.ts:404 起覆盖冷读，ssh-workspaces.spec.ts:81–107 延迟真实空响应，核对创建 ID、代次、ready 和单连接，packaged.spec.ts:264–277 核对可见库与回执，未延长超时。E2E 未强制实体事件先于放行到达，精确先后由单测覆盖。Lead 的 evidences/02-traces.md 有红绿记录，无法据此确定历史包唯一成因或签收新包。

V01 的 workflows/inbox-selection-resize.spec.ts:28–58,67–105,126–155,174–199 与 helpers/ux-motion-journeys.ts:467–507 对照，保留先点 0 验标题再点 1 的路径，另有逆向、焦点、路由、正文、恢复宽屏和版本回读。helpers/inbox-selection-probe.ts:41–107 捕获命中、滚动、取消与层变化。未发现足以否定选择诊断的缺陷。限制是 100 ms 为目标延迟，断言检查缩窄前的动画，实际 resize 时刻需结合 resize 检查点回读。第 192 行交替方向时部分预选已处于目标行，不能把所有轮次算作从 1 切到 0 的独立复现。该诊断不能签收 UX12 帧预算。

### SSH 与 V01 · 规范轴

1. **中，SSH 夹具异常退出漏关监听。** tests/e2e/workflows/ssh-workspaces.spec.ts:74–77,108–112 先启动回环服务，随后在 try 外 await openApp。让启动抛错会跳过 server.close，另一路是 fixture.close 抛错后跳过下一行。plugins/ssh/test/fake-server.ts:283–303 显示监听与连接依赖显式关闭。可能在 worker 存活时遗留端口或连接。建议从服务创建后即进入保护范围，嵌套 finally 确保两项清理都尝试，并覆盖启动和关闭失败。
2. **中，直接运行 SSH 用例有条件地写入宿主密钥环。** 同文件:57–68,75–80 提交随机密码，helpers/launch.ts:70–71,93–95 继承会话总线。plugins/ssh/src/engine/index.ts:699、packages/kernel/src/credentials/versions.ts:159、apps/engine/src/module-credential-host.ts:15–18,35–44 使用系统 Secret Service。普通桌面会话直接运行且服务可写时，临时 Vault 不隔离系统密钥。建议沿用私有总线和临时密钥环，在写凭据前核验隔离环境。属于既有夹具在新增路径的风险，Lead 已记载的隔离运行无污染证据。V01 未见额外宿主越界。

### P01 专项 · 规格轴

1. **高，混合正式入口可将短窗口计为合格。** tests/perf/mixed-protocol.ts:21–31,107–142 和 tests/e2e/perf-mixed.spec.ts:159–164,185–188 仅以 calibration 区分。令 g=4、WARMUP_SECONDS=0、MEASURE_SECONDS=15，即一个完整组。按 mixed-protocol.test.ts:4 的每项 10 ms 成功样本，得到 ratio=1、G=4、timingEligible=true。只要其他核验成功，正式入口可绿灯，缺少冻结的 60 秒预热和 300 秒测量。建议正式档固定上述时长，持续档明确使用 1800 秒，其他窗口仅诊断，禁止输出正式资格。verdict 的 sustained 仍为空，未见已对外签收容量。
2. **高，混合查询漏验 MCP 文本结果。** tests/e2e/helpers/mixed-vault.ts:79–90 只校验 structuredContent.data。packages/kernel/src/mcp.ts:157–159 同时返回客户端可见的文本。保持结构化命中正确，令 withheld 查询的 content[0].text 额外含 Restricted/doc0000.md，现有 verifySearch 仍通过。建议两种表示分别对照独立预期，拒绝额外块、不可解析文本和不一致，补该反例。此为验真漏洞，未观察到产品实际泄漏。
3. **中，审计窗口溢出后无法证明全部写入。** tests/e2e/perf-mixed.spec.ts:147–155、helpers/mixed-actions.ts:195–202 仅核对最终 500 条和磁盘一致性。g=4 默认 6 分钟共 1440 次搜索，漏写首条而后 1439 条成功，最终快照不变。packages/kernel/src/gateway-audit.ts:30,50–60 只保留末 500 条，dispatcher.ts:163–177 写失败可仅记警告并返回成功。建议单列审计覆盖范围，另取完整写入计数、错误日志和有序对照，证据不足时标未核实。不能用 verified 推断整轮无漏审计。
4. **中，固定前序的终端早退会被当成已完成超预算。** tests/perf/scale-baseline.ts:16–27 对首项之外的 atMost 失败均允许继续。tests/e2e/perf.spec.ts:782–785 在 atMost 后才核对会话退出码。模拟 prefixFailures 单测的 withFailure(4)，此时没有正常退出证据仍启动 after。scale-baseline-run.mjs:114–120,137–139 最终会判失败，风险限于不完整前序被继续采样与归因。建议先核对正常退出再判预算，或将该失败视为不完整并加反例。

万篇另核对首次真实文件行、独立目录、精确命中、整篇保存散列及回执、种子和副本校验、诊断与 A/A 分离。未发现这几处直接放宽原 6000 ms 门槛。watch-receipts-perf.test.ts:66–125,221–263 和 fixture:42–61,136–208 核对临时目录回收、轮询、过期与错版、消费次数、计数正对照和 mock 回收。未发现实质误判。原生批次由模拟订阅和虚拟时钟驱动，不能外推真实系统通知耗时。

### P01 专项 · 规范轴

**中，混合样本可能使用与记录制品不同的渲染器。** tests/e2e/perf-mixed.spec.ts:42–56 记录 out/build-info.json 后调用 openApp({})。tests/e2e/helpers/launch.ts:70–71,93–95 继承 ELECTRON_RENDERER_URL，apps/desktop/src/main/index.ts:183 优先使用该地址。若终端已有开发地址且可用，能以另一版界面完成采样。对照 scale-baseline-run.mjs:69–74 已清除此变量。建议入口拒绝覆盖值，核对实际页面来源，并冻结桌面与 Web 制品散列。未确认 Lead 环境存在该变量。

### 未运行与 Lead 接续

本轮未运行任何测试、构建、安装、服务器、项目检查、截图、实包或性能采样。未修改源码、业务文档、P7、清单或其他回执。以下为 Lead 复验建议，先核对资源、唯一验证名额和对应版本制品，按项目隔离方式使用临时 HOME、独立 D-Bus、Secret Service、显示和输出目录，逐条串行。先补上述反例，既有有效结果按受影响范围复用。

~~~sh
pnpm exec vitest run packages/workbench/test/engine-client.test.ts
pnpm e2e tests/e2e/workflows/ssh-workspaces.spec.ts -g 'SSH 首次列表' --workers=1 --retries=0
pnpm e2e tests/e2e/workflows/inbox-selection-resize.spec.ts -g 'V01 Web 1280' --workers=1 --retries=0
HUHU_UX12_MOTION=1 HUHU_UX12_OUTPUT="$run/metrics" pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 Web 1280' --workers=1 --retries=0 --output="$run/results"
bash scripts/accept-linux-candidate.sh package "$appimage" "$sha256" "$commit" "$codex"
pnpm exec vitest run tests/perf/scale-baseline.test.ts
pnpm exec vitest run tests/perf/mixed-protocol.test.ts
HUHU_WATCH_RECEIPTS_PERF=1 HUHU_WATCH_PAIR=AA-01-1 pnpm exec vitest run packages/vault/test/watch-receipts-perf.test.ts
HUHU_PERF_STRICT=1 pnpm e2e tests/e2e/perf.spec.ts -g scale-vault --workers=1 --retries=0
HUHU_HOMECLI_HC_BIN="$(command -v hc)" HUHU_SCALE_SEED=run-QJzysW node tests/perf/scale-baseline-run.mjs aa copied
HUHU_MIXED=calibrate HUHU_MIXED_OUT="$run/cal" pnpm e2e tests/e2e/perf-mixed.spec.ts -g 'mixed calibration' --workers=1 --retries=0
HUHU_MIXED=measure HUHU_MIXED_G=1 HUHU_MIXED_WARMUP_SECONDS=60 HUHU_MIXED_MEASURE_SECONDS=300 HUHU_MIXED_OUT="$run/g1" pnpm e2e tests/e2e/perf-mixed.spec.ts -g 'mixed workload' --workers=1 --retries=0
~~~

其中 run 为新建本轮目录，实包四个变量按 V02 原票固定，种子引用 P01 记录的本机开工版目录。后续改动须按对应摘要重新核对。

## 阻碍与接续

无执行阻碍。以上问题交 Lead 分派与复验，done 仅表示完成只读审查。

## Lead 验收


已收 SSH、V01 及 P01 两轴审查。终端前序早退、受限结果双表示、测量窗口、审计覆盖、渲染器身份及密钥隔离由 Lead 跟进。见 [V02](../../../../dev/changes/2026-12-13-seven-integrated-verification/evidences/02-traces.md) 和 [P01](../../../../dev/changes/2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md)。
