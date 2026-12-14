# t298 阶段二效率票回执

阶段一基线按 Lead 更新改为候选 5 `d9b3eb9a7551c2053fb0cbd8175a3572578951b6`。已核对与候选 4 `dd60c31b29e9d275a887703e76d57061d099ea6b` 的提交差异，只有 Tasks 快速新增组件、其单测和一份 Tasks Web E2E。本票五个插件、依赖及探针在这两个提交间的相关文件相同。采样脚本中的候选 4 标签指向同字节的基线源码。B 版使用 `/home/wta/projects/huhu-program-work` 的票内改动，未提交。对照使用相同输入和相同依赖，探针从 A 版 Git blob 载入被测模块，从当前工作目录载入 B 版。原件和脚本位于 `/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t298/`。同名五票验收记录均标为草稿，待 Lead 在同一候选复测。

三处优化完成局部验证。HomeCLI 点查耗时下降，Ledger 与 Safe 分别减少重复流水访问和密文散列。SSH 与 Mail 保留生产路径并补充回归测试。最终选定版本的定向验证共 117 项通过、1 跳过。Ledger 和 Safe 的完整请求样本未显示稳定的端到端加速。收尾时，本票的定向测试和探针均已退出。

本轮改动均在各插件的 Engine 和定向测试内。整批 D12 对照由 Lead 串行执行。B5 的转场启动点与首次反馈预算照批次原协议复测，B7 的阶段一库存和证明差集归对应票。

阶段一候选 4 的全量单测日志有 5 个失败，其中包含 Ledger 的两项动效导入用例和 SSH 的分栏信任提示超时。它们发生在本轮补丁之前。候选 5 的全量单测有 2 项失败，E2E 有 6 项失败，成品验收也有失败项，详见 `stage1-candidate5-summary.txt`。这不影响两提交之间本票源码相等的核对。候选 4 日志为 `/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/attempt5/unit.log`。

## ef12 HomeCLI

已验证优化。2,500 个会话记录的进程内点查及对应定向回归均完成。不会把点查倍数计为桌面首帧改善。

| 同批点查数 | A/A 中位数 ms | A/B 中位数 ms | A 范围 ms | B 范围 ms |
| --- | ---: | ---: | ---: | ---: |
| 1 | 22.517 / 22.377 | 23.344 / 1.081 | 22.022–26.814 | 0.914–1.500 |
| 4 | 89.789 / 89.761 | 94.756 / 4.065 | 89.634–101.729 | 3.654–5.739 |
| 8 | 176.250 / 177.218 | 185.110 / 8.071 | 179.065–201.825 | 7.192–9.018 |

每侧 3 轮预热、15 轮采样，记录原件 `homecli-aa.json`、`homecli-ab.json`。会话输入 SHA-256 为 `31f4fe531874af9788ff67bc48ba536a8dd7f38b645cd83a6f4781bfedaa7cb1`。每轮按序比较所有返回记录。定向会话用例 61 通过、1 跳过，终端桥 4 通过。

隔离的 HC 0.1.22 小夹具正确生成首批 24 行和压力 90 行。冷启动含 Core 状态查询与暖状态查询 20.179 / 2.924 ms，6 次 CLI 输入回显中位数 1026.496 ms，P95 1953.773 ms。Core RSS 两点为 5,664,768 / 6,082,560 B，套接字 FD 均为 6，收尾确认套接字路径和子进程消失。原件为 `homecli-hc-smoke.json`。点查对照单进程的 FD 固定为 31，PSS 从 204811 KiB 到末点 219659 KiB，采样进程同时加载 A/B 两套实现。

原受管终端打开从 `plugins/homecli/src/engine/terminal-bridge.ts:142` 读取会话。现在 `plugins/homecli/src/engine/sessions.ts:389` 共用文件身份及本地回执筛选，`sessions.ts:422` 先在列表原始文件名中精确匹配，再读取目标。成功点查处理的 JSON 由 N 个变为 1 个，缺失为 0 个，目录枚举一次。带评论输入租约的受管打开依原时点再次查看在途状态。未受管的 HC 终端继续走机器端口。

当同一目录与文件内容稳定时，能通过文件名和内部 ID 双重检查的记录至多一份，列表排序不会改变点查选择。错名、损坏、跨 Vault/机器回执及目录读取错误按原边界处理。实际终端绑定仍在 Core 代次与终端进程查验通过后获得。参见 `plugins/homecli/src/engine/sessions.ts:280`、`sessions.ts:1374`。

- 改动 `plugins/homecli/src/engine/{sessions,terminal-bridge}.ts`、`plugins/homecli/test/{sessions,terminal-bridge}.test.ts`、`evidences/12-homecli.md`。
- 定向命令 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/homecli/test/sessions.test.ts`。另单独运行同命令的 `plugins/homecli/test/terminal-bridge.test.ts`。
- A/A、A/B 命令为 `flock /home/wta/projects/huhu/temp/dev/verify.lock node <原件目录>/probe.mjs homecli [--aa]`，同一组 2,500 个文件并校验按点查顺序返回的结构。Core 隔离探针为 `flock /home/wta/projects/huhu/temp/dev/verify.lock node scripts/measure-homecli-workbench.mjs --smoke --out <原件目录>/homecli-hc-smoke.json`。
- Lead E2E `pnpm e2e tests/e2e/agents/homecli-terminal-canvas.spec.ts -g 'mo10 HomeCLI 四个终端标签切回时保持原实例与会话|#19 08 跨 Tab 中心交换且 Escape 取消保持原终端与布局代次'`。在 1440×900 的桌面工作台用同一 HC 版本与种子打开四个标签，切分栏、关闭一个观察者、切回并重附着，对照终端尾内容、焦点、连续帧与终态。另用 `xvfb-run -a node scripts/measure-homecli-workbench.mjs --out <结果> --desktop <阶段一成品> --revision d9b3eb9a7551c2053fb0cbd8175a3572578951b6 --desktop <阶段二成品> --revision <阶段二提交> [--relay]` 采 1/4/8 面板的冷/暖读、慢消费者 10 MiB、关后 0/5/30 秒 PSS/FD，并按拥有者分列 Huhu 与共享 Core。
- 建议 measurement 登记本地记录准备段与 HC 流段的两个计时起止。H1 可登记点查等价的前提和坏记录用例。完整附着租约及整树回收仍按原证明义务收口。

## ef13 SSH

有证据的保留。复用阶段一相同的生产实现。四跳回环夹具打开 4 个终端，控制端收到 98,345 B，慢观察端收到 36,882 B，两者记录均无 gap。两次暖连接中位数 173.479 ms，范围 169.531–177.427 ms。3 次输入回显中位数为 11.229 ms，范围 11.122–17.001 ms。目录 8 项耗时 23.687 ms，768 KiB 下载 438.304 ms，上传 773.969 ms，同一文件 SHA-256 为 `a7595a218d55c88d32019c8a891ab8597d9a45119055201b8bf16789752b37d7`。这是单次小夹具，生产源码没有候选差异。

原件为 `ssh-smoke.json`。断连、取消、停用 300 ms 后记录的进程套接字 FD 分别为 20/26/18，含同一进程内的测试服务。测试还断言夹具创建的 SSH 连接、SFTP 通道及 Shell 全部关闭。组件 RSS 采样不是正式 PSS 或生产网络数据。`candidate-perf.engine.test.ts` 1 通过，`monitor.engine.test.ts` 修正夹具关闭观测点后 9 通过，跑过同一连接上的持久及临时观察者。本轮首次监控运行既有 sudo 用例超时，新增测试也因监听未消费的 server stream 未收到关闭事件，日志为 `ssh-monitor.log`。复跑监听 SSH session 的关闭，记录在 `ssh-monitor-retry.log`。`web-journey.engine.test.ts` 1 通过，覆盖获邀 Web 的四跳信任提示、分页文件字节/总散列、取消和回收。

`plugins/ssh/src/engine/sftp.ts:229` 的分段读与 EOF 独立全文件读共同校验同一份 `dataBase64` 组装。N 字节完整下载在这一入口合计读取 N 字节的页数据与 N 字节的整文件校验数据。删去独立校验会失去相同属性下原地改写的检测。单 Shell 的回放预算为 64 KiB，控制端高/低水位分别为 512/128 KiB，观察者独立回收。监控计划与临时观察给出不同的排期资格，关闭后信号与计时器沿所属连接释放。见 `plugins/ssh/src/engine/manager.ts:159`、`manager.ts:1321`、`terminal-bridge.ts:14`、`monitors.ts:498`。

- 改动 `plugins/ssh/test/monitor.engine.test.ts`、`evidences/13-ssh.md`。新增同一 SSH 连接上暂停持久计划、临时视图继续、观察者关闭取消在途采样的定向测试。局部替换的触发条件为正式端到端采样中本地分片复制或监控遍历达到可区分的关键路径成本，且能保持信任、授权、取消、重连、最终整文件校验和观察者隔离。
- 定向命令 `flock /home/wta/projects/huhu/temp/dev/verify.lock env HUHU_SSH_PERF_TEST_LOG=<原件目录>/ssh-smoke.json pnpm exec vitest run plugins/ssh/test/candidate-perf.engine.test.ts`，另单独运行 `plugins/ssh/test/monitor.engine.test.ts` 和 `plugins/ssh/test/web-journey.engine.test.ts`。小夹具的生产入口调用走既有 `measure-ssh-workbench.mjs --smoke`。
- Lead E2E `pnpm e2e tests/e2e/ssh/lifecycle.spec.ts -g 'H12.1 Engine 异常退出释放转发并留下唯一传输终态，原工作区可重新连接|H12.1 (停用插件|切换 Vault)回收活跃 SSH 对象并拒绝旧代答复|mo10 SSH 窄窗目录返回恢复焦点'`。整批对照使用同视口，1440×900 对照分栏与传输收尾，窄窗按 spec 视口对照目录返回焦点与原终端。另需正式直连、跳板、慢读及大文件夹具，记录同连接的持久计划暂停、原发生日志、临时采样和最后观察者关闭取消。
- 建议 measurement 将传输字节、独立校验流量、本地复制和网络等待分列。H2 记录末页独立校验和混合监控的来源假设。静态模型未覆盖真实跳板及平台 FD 生命周期。

## ef14 Mail

有证据的保留。试验版本减少一次全缓存序列化，已恢复阶段一生产实现。候选在 8,402,088 B、24 条邮件的已读更新中少序列化同一快照一次，IMAP 每轮仅做一次 FLAGS 查询，缓存 bytes、内容修订、事件、正文及摘要全部相等。样本显示同步中位改善与 A/A 的自然波动同量级，且试验在队列等待期间会额外持有完整 JSON。

| 本地 IMAP 操作 | A/A 中位数 ms | A/B 中位数 ms | A 范围 ms | B 范围 ms |
| --- | ---: | ---: | ---: | ---: |
| 写入已读更新 | 129.857 / 125.098 | 121.017 / 116.064 | 109.355–154.354 | 108.153–209.454 |
| 暖读正文 | 71.708 / 71.002 | 69.630 / 67.934 | 58.812–83.225 | 60.138–83.938 |

每侧预热 2、采样 9。同步的配对中位差 A/A 为 −7.815 ms，A/B 为 −4.954 ms。源夹具 SHA-256 为 `542050dc15f0df40ca64f1bc129913928f80fe8c19a700cd0ba3dcbe3fcabd72`。首轮探针遗漏创建凭据容器目录，修正后以 `mail-aa-retry.json` 和 `mail-ab.json` 的成功样本结算。候选原件为 `mail-candidate.ts` 与 `mail-trial.patch`。 `messages-engine.test.ts` 在试验版本和恢复后的版本上各通过 5 项。

候选曾在 `plugins/mail/src/engine/message-cache.ts:605` 复用同一快照的 JSON。当前写入继续在 writer 队列内，`message-cache.ts:556` 执行原账户和取消检查、预期版本写入、原始换行字节及投影生成。待发通知清单改变后按变更后的快照重新编码。正文从同一 `accountId/folder/localMessageId` 加载，经 MIME 解析后再次检查配置、撤权与原文字节。两个账号同名的夹具同时覆盖原 UID 复用与换代。见 `message-cache.ts:1158`、`plugins/mail/test/messages-engine.test.ts:17`。

- 改动 `plugins/mail/test/messages-engine.test.ts`、`evidences/14-mail.md`。
- 定向命令 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/mail/test/messages-engine.test.ts`。
- A/A、A/B 命令为 `flock /home/wta/projects/huhu/temp/dev/verify.lock node <原件目录>/probe.mjs mail [--aa]`。B 会从原件目录重放已否决的试验源码。夹具为本地 IMAP，每轮还原同一缓存并重放已读标记更新。比较源缓存版本、字节、条数、事件、正文和 SHA-256。
- Lead E2E `pnpm e2e tests/e2e/workflows/mail.spec.ts -g '邮件无账户时显示单一空态|邮箱账号行独立刷新与管理两个账号|邮件阅读按单封放行图片'`。在 1440×900 和该 spec 的窄屏视口观察账号切换、首次打开正文、复读、返回焦点、图片放行与恢复默认屏蔽的连续帧和终态。完整旅程还需文件夹移动、附件、来源停用及换账号。
- 建议 measurement 登记写入缓存的大小、写入次数和暖读负对照，分别统计 IMAP 外部等待。提交排队时 B 会额外持有生成的 JSON，需在长时间写队列下另测峰值。可在真实大缓存同步中用 CPU 轨迹确认序列化进入关键路径，并且写队列峰值得到量化后再查。M1 保留正文读后重新核实配置和原始字节的证明义务。

## ef15 Ledger

已验证减少索引工作。两种贷款状态的完整报表逐项相同，整段耗时未识别出稳定提速。

| 贷款夹具 | A/A 中位数 ms | A 中位数及范围 ms | B 中位数及范围 ms | B−A 配对中位差 ms |
| --- | ---: | ---: | ---: | ---: |
| 未还款 | 1192.768 / 1153.682 | 1340.877（1177.758–1845.977） | 1310.445（1182.328–1713.492） | −18.780 |
| 已还款 | 1200.678 / 1190.011 | 1655.985（1256.023–2241.922） | 1665.652（1265.166–2134.252） | −34.996 |

每种夹具每侧预热 3 轮、采样 15 轮。A/A 配对中位差分别为 −22.234 和 +13.581 ms，范围覆盖正负方向。报表样本和输出核对保存在 `ledger-aa.json`、`ledger-ab.json`。未还款夹具 SHA-256 为 `c41ca59df890ed114dddde49f98121459404447ae0cbbd124d085d9c9f65b89f`，已还款为 `f85be17f100c9cf20812ff8cdd7c2a76195a6c462dbf0a9d5a43e80143f63a31`。

生产报表入口的诊断读取 `ledger-work.json`，未还款和已还款夹具的流水日期索引访问分别为 36,000→0、36,000→12,000。诊断包装了实际数组回调并再次核对完整 DTO，未在时间样本内。复跑 `flock /home/wta/projects/huhu/temp/dev/verify.lock node <原件目录>/probe.mjs ledger --work`。

定向 `reports-engine.test.ts` 4 通过，`import-engine.test.ts` 4 通过，`recurring-engine.test.ts` 3 通过。导入与固定收支计入行为回归，大库首次打开和整树内存仍留 Lead 验收。

`plugins/ledger/src/engine/reports.ts:41` 先按币种与报表结束日取得候选贷款。没有匹配贷款即返回空，整个账簿没有还款则无需按流水 ID 建日期索引。其余沿用原来包含全量流水的 Map 和匹配付款日期逻辑。保持每个日期点的本金、资产负债、账期和精确金额。校对账户对账与图表的现有用例及尚未到期的贷款。见 `plugins/ledger/src/engine/accounts.ts:94`、`plugins/ledger/test/reports-engine.test.ts:111`。

- 改动 `plugins/ledger/src/engine/reports.ts`、`plugins/ledger/test/reports-engine.test.ts`、`evidences/15-ledger.md`。
- 定向命令 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/ledger/test/reports-engine.test.ts`。另以同命令单独运行 `plugins/ledger/test/import-engine.test.ts`、`plugins/ledger/test/recurring-engine.test.ts`。
- A/A、A/B 命令为 `flock /home/wta/projects/huhu/temp/dev/verify.lock node <原件目录>/probe.mjs ledger [--aa]`。夹具 12,000 条账簿流水，三个币种，台北业务日、跨月、含平账，分别有无已入账还款。通过生产 schema 核对整个报表 DTO。
- Lead E2E `pnpm e2e tests/e2e/workflows/ledger.spec.ts -g 'L5 (桌面|独立 Web)图表随主题重绘|L3 独立 Web 导入四种账单|L7 账本启用和中心暂停'`。在 1440×900 桌面和独立 Web 的同视口对照打开报表、按币种切换、主题重绘、画布与键盘下钻的连续帧和终态。正式大库首次打开、重复导入和固定收支仍需集成验收。
- 建议 measurement 将流水索引扫描数与整个 `ledger.reports.query` 耗时分列。L1 可登记贷款筛选后为空时返回空集合，以及无还款时按定义映射空的等价命题。导入/固定收支的守恒与幂等仍单独证明。

## ef17 Safe

已验证减少备份散列工作。64 个合成条目形成 66 个快照成员，共 788,066 B。一次备份登记少计算 66 个相同 SHA-256，逐项比对归档成员和实际散列均相同。局部及完整导出的范围重叠，未判定稳定的端到端加速。

| 计时段 | 每侧样本 | A 中位数及范围 ms | B 中位数及范围 ms | 配对中位差 ms |
| --- | ---: | ---: | ---: | ---: |
| 备份登记 | 15 | 15.989（12.694–24.955） | 15.490（13.748–23.378） | −0.774 |
| 锁定时导出 ZIP | 7 | 77.551（58.703–82.531） | 60.555（52.978–117.534） | −5.725 |

A/B 原件为 `safe-probe.json`，合成输入 SHA-256 为 `10a9fd21c247934f8f5cb47c241abe702e56c337809ba006223a0e41233c2c28`。ef19 共用依赖在采样时的 SHA-256 为 `63c9de64421a9129f231fdbedcbd8c86802cdef3013e123da4b0fc4bfa8336c3`。A/A 原件为 `safe-aa.json`。登记中位数 11.480 / 11.786 ms、配对中位差 −0.192 ms。ZIP 中位数 69.093 / 61.324 ms、配对中位差 +1.546 ms，配对范围 −20.858 至 +19.689 ms。

生产 scrypt 参数下，7 次解锁中位为 410.600 ms，范围 395.351–421.982 ms。揭示中位 5.295 ms，锁定中位 0.186 ms。锁后 7 个旧代请求均被拒，定时器归零，进程 FD 从 31 降至 30 并保持，锁后 PSS 范围 208,385–208,757 KiB。备份清单逐项比较，审计中无夹具口令。定向 `safe.test.ts` 22 通过，`safe.engine.test.ts` 3 通过。

`plugins/safe/src/engine/store.ts:330` 将备份成员的 SHA-256 取自原 `VaultFiles.read` 的同一次读取。此处依赖 ef19（t297）在 `packages/vault/src/write.ts:64` 提供的 `read(file, "sha256")`，两侧局部测量共享该接口的实现。普通读取在阶段一也用完整 SHA-256 派生版本，重用后每个成员省一次对同字节的散列。Git 使用原始的字节选择。密文信封、读取后的版本核实、加入归档的数据和打包后的独立清单验证保持原合同。见 `packages/vault/src/write.ts:64`、`apps/engine/src/boot.ts:279`。

- 合入要求为 ef19 的读取重载与本票同批落地。本票的补丁仅修改 Safe 领域文件。
- 改动 `plugins/safe/src/engine/store.ts`、`plugins/safe/test/safe.test.ts`、`evidences/17-safe.md`。
- 定向命令 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/safe/test/safe.test.ts`，另单独运行 `plugins/safe/test/safe.engine.test.ts`。
- A/B 命令为 `flock /home/wta/projects/huhu/temp/dev/verify.lock node <原件目录>/probe.mjs safe [--aa]`。合成条目的同一份密文反复登记、打包，核对每个成员名称及实际散列。生产 scrypt 参数下另采锁定/解锁/揭示时间、定时器及进程资源。明确记录锁定后旧代被拒绝。进程资源读数只描述可观察的分配，密钥清零以现有 `safe.ts:309` 的代码为依据。
- Lead E2E `pnpm e2e tests/e2e/workflows/safe-tags.spec.ts -g '保险箱离场当帧清除明文|保险箱只复制所选第三个账号'`。在固定 1440×900 视口对照揭示与复制、离场、立即回返、锁定终态。已有成品旅程 `pnpm e2e:packaged tests/e2e/packaged/packaged.spec.ts -g 'Safe 锁定期间读取邮件并恢复新格式备份'` 可覆盖恢复。系统 Secret Service、跨主体重放及实机 Vault 切换资源需单列复测。
- 建议 measurement 将备份登记的密文字节和 SHA 次数、正式 ZIP 成本以及生产参数的解锁三项分开。C1、V4 登记复用同一次实际读取的散列和用实际归档重新校验的边界。系统钥匙串、外部并发改写和明文生命周期证明仍分项留存。

## 工具与未运行验证

未运行单包类型检查。候选文件已执行定向 `pnpm exec oxfmt <文件>` 与 `git diff --check`。按 task 约定，E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip` 与视觉取证由 Lead 承接。

本票工作树补丁为 `candidate.patch`，SHA-256 为 `2c820050725559bd368a680ba47b74391be4dd55f4b54525440be819b2d27fb4`。本票已释放共享验证锁。
