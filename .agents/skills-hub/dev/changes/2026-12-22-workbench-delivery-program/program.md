# 双 Change 实施编排

## 当前接续点 · 本机开发进行中

[最新交接](handoff.md)和[整合结果](source/delivery-20261226.md)优先。接手时保留的 99 条远端头已进入本地整合分支，见[本次合并表](source/delivery-branches-20261226.tsv)。按最新范围，本机 Windows 开发和复验期间不新建远端测试分支或触发额外流水线。Linux、macOS 仅在最终提交、推送和正式发行阶段核验，三端桌面包及 Linux 服务端仍须核对。

### 2026-12-26 Windows 开发前的状态

从本机 `main` 接续。[整合检查点](https://github.com/NAMEWTA/huhu/commit/0238d31951f223b21c91fb80fa4d60989ca54ef1)已回读，已合入的 384 条远端分支和 17 条本地非主分支已回收。后续先核对[最新交接和 CI 首败](handoff.md)，依[本次合并与试验记录](evidence.md)和[逐分支表](source/branches-20261226.tsv)复查 99 条未合远端头。旧表按 SHA 追溯，不按已删除分支名恢复。

以[本机目标](README.md)及[验收条件](spec.md)为准。本次整理推送只用于跨机器接续。后续完成 39 票、统一终验和开发成果推送，完成复盘、长期知识与临时资料清理后再次推送。两次正式推送与 CI 通过后按第 7 步从当时稳定基线只升一次补丁并正式发行。已合分支可经两端证明后分批回收，最终只留 `main`。三份 Change 在原目录待审核，不归档、不部署。

## 历史接续记录 · 云端和 Mac

以下旧记录按当时的工作树和提交保留。最新状态以本页顶部为准。

Windows #456 和 Linux #463–465 的[正式原件与范围](source/windows-456-linux-463-465/README.md)：Windows 五套定向全过；A05 旧首败行未证；A15 禁用色即时恢复；A22 首次包装测试未开始。这些不是主线或发行验收。


[Linux #480–482 原件](source/linux-480-482/README.md)：B13 已出2/6张图，原默认2k监听最大超额172.094ms且无丢失，另一物理探针在产生任何样本前停止。不是最终验收。


[Linux #478–479：真实入口预算与历史仪器](source/linux-478-479/README.md)。四种入口均实测而 CSS 未达标；两种200笔记仪器真实保存，但都无合格基线。另有两组 Mac Node 24 局部证据，非同 SHA 最终验收。


[Linux #476–477、原件和三十九票审计快照](source/linux-476-477/README.md)：10k A/B 五档均未达标；整合候选已有 6/7 个普通旅程通过，仍保留逐名缺口和一项真实图谱失败。没有最终 A24、主线或发行签收。


新收据 [Linux #471、472、473、475](source/linux-471-475/README.md)：A15 旧版 0/24 实际目标字形，新版 24/24；B13 晨间 07:15 已更正但 1/6 图且两项真实旅程仍失败；#472 未起任何 job。分开看每个产品 SHA，不能替代 A24。


先读 [#467–470 正式证据、失败与未测范围](source/linux-467-470/README.md)。这些均不是统一提交 A24 或正式发行。

最新 Linux 证据先读 [#455–462 精确原件](source/linux-455-462/README.md)。以下各历史开发基线不作为完成门槛；三端 CSS、完整平台及 39 票仍需最终实证。

当前 Mac 分支和逐提交在[交接首表](handoff.md)。A14 原 d788 的 Linux 真实三投影已绿但 CSS 仍超额，见[精确产物回执](source/linux-renderer-448/README.md)；A04/A13 的新原生候选及 A12 真实比较三提交分别登记，尚不能签整批。

**2026-12-25 09:40 UTC+8 · 已在用户指定 Mac 恢复开发。** 原产品、Windows [#447](https://github.com/NAMEWTA/huhu/actions/runs/51702913488) 三条原用例 0/3 通过，首次定位实际断言 Mail 1867、session 237/322；[正式报告和两份原生回执](source/windows-native-original-447/README.md)。先独立修复并在新 SHA 完整复验，不以诊断代替同 SHA 全量。主线暂不合入，先保全未验叶；A12/A14、A01 基线、其余39票以及A24仍待验证。

2026-12-25 09:18 UTC+8 跨电脑接续：从[最新 handoff](handoff.md)及[恢复包说明](reproduction/cross-computer-2026-12-25/README.md)开始。原A14叶 d7889f244 已正常推送对应真实ref并回读SHA/tree（未验收）；29/29个原分支的原SHA/有序父/13个真实远端ref见[branch-map](reproduction/cross-computer-2026-12-25/branch-map.tsv)，原A14增量bundle独立真恢复通过，100份待验候选原字节保全。最新#446两原见证2/2、完整Mail Vitest24文件181/181，完整native Mail23/24、session-flush33/35，三原case实际失败见handoff与[官方脱敏验收原件](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/reproduction/cross-computer-2026-12-25/windows-native-v2-51570193849-artifact17762591325.zip)。先复现并修这三条，且A12性能、A14完整构建、39票及同源A24三安装器/Linux server仍未完成。本次交接分支不合main。保留原双main推送、反馈/复盘/清理门槛；不发行、升版、标签、部署、归档或提前删 reproduction。


**2026-12-24 16:39 · A12 实际 E2、真实三平台资源资格及 A14 双宿主投影。** 见 [最新交接首节](handoff.md)。A12 尚有 M2 检索/外改性能红线，A14 仅宿主构建子片实际通过，10 插件/系统页懒分包、A15–A24/B 及全部跨 Change 门禁仍待验证。两次 admission-only QA 远端资格均失败，未运行产品 CI；用户许可隔离 Mac 原685编译已通过，真桌面受目录及资源边界阻止。不以局部构建代替 A24。正式 main 两次推送和收尾均未开始。

**2026-12-24 15:43 · 实际同机试合并进展与性能首败。** [最新 handoff](handoff.md)记录 QA `ffaf7c751` 五双亲试合并、全原始lint/format/knip/typecheck/vendor/build实证及154组合回归；E2新侧数字、两早期探针口径首败与真实M2性能未达标均保留。A14、A15、A16独立可做子切片未签整票；目标宿主/权限恢复条件仍开，正式两次main推送均未发生。

**2026-12-24 15:16 · 真实本机红绿、构建、性能旧侧推进。** 以[最新 handoff 首节](handoff.md)的逐分支真实状态为准。A12/A13本地相应定向门禁已广泛复验，原 native/IPv6/浏览器平台缺口仍须实证；A01旧端基线与普通构建已真实取证；A15独立主题部分未合入。任何早期“已完成”不得代表整批通过。

**2026-12-24 14:39 · Dot 云端重新接续。** 最新实际状态、唯一临时资源预算、首败与复验见 [云端交接首节](handoff.md#2026-12-24-1439-utc8--dot-云端继续用户授权本批临时资源预算)。A12/S6/S7 和 S5 已实际红绿，S1 仍超时；A12 原分支不合入直到余项验证；W1、A01、A13及后续仍开。首败修正已双亲合回本地整合线（非 main）；两次主线推送均未开始。旧暂停记录只供历史追溯。

该阶段的暂停发行决定已由第 7 步更新，三份 Change 继续保留在原目录。

**2026-12-24 · 云端交接，开发仍暂停。** 从最新 `origin/main` 的[交接文件](handoff.md)恢复。已有 10 条子分支和整合线通过双亲合并 `ae7394dfe` 进入主线。两条未合分支都已远端回读，A12 为 `7004475a1`，A13 为 `c698df8ca`。先核实是否已有更新。两份计划及 39 票均已放行，收到恢复指令再继续，无需原电脑或原会话。

- A01 2/4，W1 有工作区图、邮件和跨平台缺口。A12 待查删除恢复、远端确认等问题，A13 与 A05 试合并后锁页快返两次失败。上次三条 CI 均失败，见[具体步骤和恢复条件](handoff.md)。A14 及后续未启动。尚未升版、发版或归档。
- [分支台账](#本批分支与工作树台账)中的槽位只记录历史位置。按 Git 提交图核实，旧槽位和本地临时目录均非云端前提。[复现材料](reproduction/README.md)随本次交接提交。以下旧记录中关于派发、主机和“下一步”的描述仅适用于当时。

### 2026-12-23 暂停记录
**2026-12-23 14:41 UTC+8 · 已按用户要求暂停开发。** [交接与恢复步骤](handoff.md)优先于下面的早期状态。主检出 `main` 已通过双亲合并 `ae7394dfe7c4cb29b522cbe0c2bb17a5258c9c42` 收入整合线和 A02–A11，含 120 列后的来源恢复、档案引用、MCP、保险箱等修正。共 11 条分支已合，2 条未合。以下台账保留各直接父子关系。

- A01 2/4，W1 仍有工作区图与 Windows 邮件缺口。A12 0/4，先查删除恢复误写。A13 分支三组定向验收通过，试合并后保险箱快返场景两次失败，已撤回试合并，保活组合项重新打开。两条未完成分支均在原槽位保留。
- 本次只保存和推送 `main` 与 A12、A13 原分支。未冻结候选、升版、打标签、发布或归档。原计划及原型已获确认，恢复时按 [spec](spec.md) 与原票继续。A14 及后续均未启动，须先补齐前序门禁。本批本机 worker 和 Core 终端均已回收。
- 以下历史中的“下一步”、远端、派发及分支状态仅适用于对应时刻。重新接手先看主检出，不用旧整合目录覆盖主检出的新交接。

### 暂停前的历史进度

**2026-12-23 14:02 UTC+8 · 继续执行。** 权威实施记录在主检出的 `temp/skills-hub/worktree/wt-integration`。本次 Codex 主会话为唯一 Lead，沿用同一 Herdr Core 共享根。四个检出和本机所有 Huhu 会话已核对。主检出 `b2897753d`，上次核对远端 `a00bde66f`，两者相对正式版 `81ed9dc1d` 只有 .agents 差异。最新正式版 `v0.0.23`，本批未升版、未推送产品、未发版。无须重复索取授权。

- **14:02 进度**。A02–11 已入整合线，均未入 main。A03 后续 `9f94b3924` 图谱 4/5，工作区 U01 有遮挡，`11ca771c4` 自动化 3/3，t1hd/task11 复审。A05 未知写叠加锁事件交 t1hk/task04。A12 原目录恢复正文漏读由 t1hr/report02 核实，已收回顾问。t1gw/task06 先做任务侧，首个提交 `580de533b` 仍待核实原远端回执，后续由同一写者接 task07 补原目录恢复。A13 `0e0c38558` t1hd/report10 通过，登录退出相关 10/10，首页等 8/9，补 `eed244da0` 的 ACC-WB-06 已过，真实终端场景交 t1gx/task07。A01 校准索引已更新到 catalog-old-1348。以下保留按时间交接的历史，冲突时以新记录和同名报告为准。

- **13:47 新进展**。A12 第五轮 `f8ded41af` 交回，t1hp/task04 复审只读库改动，t1gw/task06 接手任务侧。A13 同页恢复由 t1gx/task05 继续。A05 四修 `3c2a178c8` 独立桌面 12/12，t1hd/report09 另见未知写加他端事件的组合，t1hr/task01 核实。A03 追加组合组 7/10，图谱 1、自动化 2 失败，另有一次收尾超时。整合树交 t1hk/task03 核实测试。A01 Web Notes 窗后模块源码匹配，D7 未补取响应体，原失败保留。下列接续项以新进展为准。

- **当前交接**。A02–A11 的十条分支已双亲合入整合线，均未进入 main。A12 第五轮 S8 提交 `926c6af11`，t1hp/report03 通过。S4 在 t1gw/task05。同 ID 冲突、分类恢复、单任务确认和原生回答由 t1hn/report03 查证，待 S4 写者交回后接 t1gw/task06。A13 第四轮 `dc39c7592` 的 13 个单测文件末轮 417 过，Lead 在该提交构建并执行 keepalive 两份 spec，11/11。t1hd/report08 另见登录枚举失败会卡住同页退出，已通过 a13-r5-write-ready.txt 放行 t1gx/task05 修复。两槽交回写权、实跑及独立复审通过后，逐级合入。A14 两个薄入口有 t1hj/report01 的预研，未开工。A14–24、B01–15 未验收。主检出承载旧版测量与协作回执，原无关 stash 保留。
- **W1**。整合线 `57dc4d911`、`4dbcffb49`、`7c5ec87fc` 分别处理 MCP、保险箱及档案。A05 二修 `a9b99ddd4`。补齐整合树 react-aria 后，单测 A05 58/58、档案 4/4，pnpm build 含样式检查、全仓 typecheck 两阶段、check-css-classes 均过。Windows 独立桌面单 worker 的 w1-f123-e2e-01 共 11/11（档案 2、保险箱 5、MCP 4）。A05 三修 `ac3a40bbc`，77 项单测、构建、10 项桌面实跑通过。四修 `3c2a178c8` 关闭前读与跨卸载两项，87/87 单测，构建通过，交 t1hd/task09 审查。Windows 邮件首轮 7 过 17 失败，浏览器 7 项复验通过，另 10 项桌面实跑仍失败。本机隔离单条凭据写入报错码 8，配额说法未证实。保留用户凭据，待干净 Windows 复验。Linux 实机仍缺。
- **A01**。原件不覆盖，[报告](../2026-12-22-product-perfection-overhaul/evidences/01-perf-baselines-e1-e3.md)列出旧侧 E1 三档编辑回读、E2 五档和热操作结果。长文原窗口超时且未获保存回执，不作输入提速分母。E3 双端六态共 12 次合格，另有一次 Chromium 退出超时。Windows 策略拒绝删除留存的 270817 B 模拟目录，见报告。交互每端 20/20，INP p95 桌面 112 ms，Web 64 ms。目录 catalog-old-1336。t1hq/report01 确认 D6 Web Notes 的专用 Worker 窗内完成，但缺逐体证据。下列较早记录保留历史判断，以上新证据优先。

- **12:15 本地补测**。旧端 E2 长文在真实直达路径定位超时。先前树入口也超时，暂停修改并交 t1hf/task01 只读诊断。其余独立场景继续。五档访问组 200/200。已验收并回收测量脚本协作者 t1h3、t1hc。主检出曾有 11:01 残留的空索引锁，核实无 Git 操作、无占用后移存本批临时目录 `stale-index-lock-110117`，索引原样保留。

- **12:20 实跑**。旧端 E2 调度组 255、索引组 51 项均通过。整合树档案候选无隔离 4/4，待重建 E05。A12 新增 S1–8 以 t1hd/report01 为核对清单，未复现项不作实测结论。

- **12:38 补采**。主检出 `5f5fa7f6c` 仅提交接续说明和协作回执，私人会话路径只留在本机。A01 旧端单读组 75/75、2,000 项外改组 11/11、64 MiB 原同步导入 1/1（中途取消不适用），SFTP 原两批各 5 轮首屏失败，核对真实行组间隙后 5 轮通过。t1hd/report03 允许分项保留，已更正表格口径和导入进程树采样边界，单次扫描不能代表峰值。长文两轮打开失败经 t1hf/report01 诊断后，t1h1/task05 修订临时驱动。E1 仍需 L2/L3 与各入口，E3 两端交互及六态仍待。未得出提速结论。

- **13:06 接续**。整合线资料到 `5f879b47e`。A05 经 t1hh 诊断由 t1hk 独占修复，定向单测初步 76/76，需提交、独立审查、重建和实跑新增交错。A12 已提交四个修复，前三个独立复审中，未交回全部写权。A13 仍在修。A14 的入口和打包调用方核对见 t1hj/report01，尚未开工。A04 邮件适配器合成测试可复现 Windows code 8，未更动已有凭据，10 条仍失败。
- **A01**。见原票报告各阶段原件。旧端冷恢复 L1/L2/L3 单轮均到达并回读，双端 16 项交互各 1 轮，无操作、脏稿状态各采满 60 s，余下状态顺次实跑。长文第三轮已到可编，原窗与保存超时，未取得合格输入 p95。old09-package 补采 8 次完整扫描。桌面入口改按协议实取逐字节复核，Web Notes 计量 1 条未归属，交 t1hm 只读复核。A01 未整票签收。

### 先前交接记录

**状态为正式执行中（Wave 1 补验与整合修复、A01 重新采样、Wave 2 A12 + A13 并行返修）。** 2026-12-22 20:01 UTC+8 已收到用户完整 Goal 授权（确认采用 A `32a9bf4d` 与 B2 `60eba7ee` 两个原型覆盖体验，放行两份计划及全部 39 张票、全分支合回 `main`、补丁升版 `v0.0.24` 正式发版、联合复盘/知识/归档回推与资源回收；冲突一律以 A 为准）。当前进度：**A02–A11 已合整合线，A01 已采样但补证中，A12、A13 返修中，B 0/15**。不以实施或回执代替验收。

- **2026-12-23 整合复核（Windows）**。首跑 `w1-alignment-01` 9 过、2 失败。`e4ea3132a` 修正 H03 语言切换空态和 T2 会话失效前的聚焦编辑前提，`w1-alignment-02` 两项复跑均过。`t1gz/report03.md` 发现 A11 格式化破坏 ORCA PDF 来源摘要，已复现。`cfcd785d1` 恢复 8 个文件，来源和格式复验均过，两项整合修正均获 `t1gz/report04.md` 独立复审 `APPROVE`。`t1gy/report03.md` 的 F1–3 是 A05、A09 和 A06/A10 跨票整合问题：重复锁定清敏、stdio 停用撤销和模板误入候选。整合树代码和暂存区仅 `t1h1/task03.md` 写入，Lead 只更新未暂存文档；等其交回后再审查、整合。W1 仍未闭环。Linux 取证主机 `ubuntu26` 连接关闭，本机未装 WSL，需恢复主机或使用 Linux CI。
- **2026-12-23 接续核对（Windows）**。主检出及远端 `main` 均为 `a00bde66f`，产品与 `81ed9dc1d` 无差异。正式版仍为 `v0.0.23`，未见 `v0.0.24` 标签。重验两个原型指纹均匹配。四个检出已满，保留集成树和两实施槽。双亲历史已核对至 A11。主检出有持续更新的协作回执及另行编辑的批次 README，分开核实归属，不覆盖外部编辑。
- **修复与验收**。A12、A13 第二轮差异分别为 35、40 文件，无交集，独立复审均要求修改。两名只读顾问已交回，现由原实施者在同一分支按 `t1gw/task03.md`、`t1gx/task03.md` 返修。先看 [A12 证据](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md) 和 [A13 证据](../2026-12-22-product-perfection-overhaul/evidences/13-ws-subscribe-first-and-safe-keepalive.md)，待收新 SHA、定向实跑和独立复审。未合并前不放行 A14。
- **基线复核**。[A01 结论更正](../2026-12-22-product-perfection-overhaul/evidences/01-perf-baselines-e1-e3.md)：原 E1 保存入口错误，E2 单读、可见语料、长文、SFTP 与外改探针不足，E3 部分仅为代理状态，Web 未覆盖六态。保留原样本，在主检出原产品上用校准驱动补采，后续同驱动比较。`t1h1/task02.md` 已交回 E2 探针，Lead 独占实跑。旧侧 `old01` 已通过 L3 热读和固定导入，旧同步 API 无中途取消，明确跳过；`old02` 受限能力与微基准分别通过 250 和 51 项；`old03` 外改与表格实跑，长文打开超时。已核对两端原构建的 24/24 入口文件和目录总字节。E1 桌面空白操作完成但清理失败。`t1gy/report04.md`、`t1gz/report05.md` 要求校准，E2 由 `t1h3/task02.md`、E1/E3 由 `t1hc/task01.md` 返修。接续时先核对 `manifest.tsv` 及真实终端。

- **双亲核对（11:50）**。主检出 `temp/skills-hub/dev/2026-12-22-workbench-delivery-program/branch-proof.py` 按本表检查所有本地分支、基线、直接父首亲链、合并前后和第二父提交。`branches-a11.txt`：A02–A11 均通过整合线核对；A12、A13 和整合线仍待合入直接父分支；当前 10 个已合入的子分支均尚未进入 `main` 或 `origin/main`。最终用 `--final` 核实远端与全表。

- **已核事实与启动基线**。启动时工作区 4 份编排与全 GPT 团队配置差异已提交至 `main`（`f5f3dffdc50ebf0f5f20c0ab55171cbfc08716b5`，产品源码与 `v0.0.23` / `81ed9dc1d` 零差异）。双原型指纹校验通过（A `32a9bf4d`、B2 `60eba7ee`）。已建立 Herdr Core 共享主题 `.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/`，目标补丁版本基线确认 `0.0.23` → `v0.0.24`（远端无 `v0.0.24` 标签或草稿）。
- **上一项证据**。A11 经只读顾问 `t1gv/report01.md` 与独立终审 `t1gm/report17.md` `APPROVE`，零冲突双亲合入整合线 `48f5a830c`；随后由 Lead 串行执行独立 120 列纯格式提交 `66549c7b0`（1,891 文件）与 1 处类型测试注释对齐 `2da8afae3`，产出口径 S 精确 LF 基线（1,273 文件 / 311,356 LF / `boot.ts` 439 LF / `>950 LF` 47 文件），并通过全仓 `format:check`、`check-plugin-manifests`（10 builtins / 659 caps / 0 drift）、`check-css-classes`、`pnpm typecheck`（27 包 0 错误）、`pnpm knip`、`pnpm build` + `check:ok-css`（A0/B0/C0）及 3 项隔离桌面 E2E（7/7 通过），报告见 [A11 报告](../2026-12-22-product-perfection-overhaul/evidences/11-builtin-plugin-registry-and-format-baseline.md)。**当时记录的本机宿主缺口**：本机 Windows 凭据管理器配额上限（470 条）阻塞 `mail.spec.ts` 10 条桌面存凭据用例（留待干净 Windows CI 核验）。
- **已解除依赖与下一步**。基于 120 列整合基线并行派发无写交集的 `A12`（`wt-slot-1`，受限检索可见语料 BM25 等价索引、读模型与安全边界缓存 + 5×7 存储故障矩阵）与 `A13`（`wt-slot-2`，WS 订阅先行去重、`home.summary` 并行化、细粒度订阅与 4 槽安全保活 LRU）；两票独立审查并双亲合入后，立即推进 `A14`（单构建图双薄入口、10 插件懒分包、ASAR/CSP 核验）并执行 Wave 2 门禁与 E1/E2 双侧复测。
## 本批分支与工作树台账

| 分支 | 直接父分支 | 基线 SHA | 工作树槽位 | 状态 / 最终 SHA / 合并 SHA |
| --- | --- | --- | --- | --- |
| `feat/workbench-delivery-integration` | `main` | `f5f3dffdc50ebf0f5f20c0ab55171cbfc08716b5` | `temp/skills-hub/worktree/wt-integration` | 本阶段已合回 main · 终提交 `6d068a5d125496d9f825d94c701a92403e228724` · 合并 `ae7394dfe7c4cb29b522cbe0c2bb17a5258c9c42` · 保留为 A12、A13 的直接父分支 |
| `feat/a02-desktop-minify` | `feat/workbench-delivery-integration` | `05cd30b9ebdb4fd11aa644b546be158f81107c6f` | `temp/skills-hub/worktree/wt-slot-2`（已复用） | 已合入整合线 · 终提交 `30b6605f8e32e21945a81fddf59cc79556b1cfe7` · 合并 `4c4800fe99c692d84eb3a25a090021156e1dc6cb` |
| `feat/a03-shared-ui-primitives` | `feat/workbench-delivery-integration` | `05cd30b9ebdb4fd11aa644b546be158f81107c6f` | `temp/skills-hub/worktree/wt-slot-1`（已复用） | 已合入整合线 · 终提交 `49ddd7f7f3af22f555f505014f20da2c78e89ad8` · 合并 `0169d534dabb672d5949a4e146a07b5797c412f2` |
| `feat/a04-mail-richtext` | `feat/workbench-delivery-integration` | `4c4800fe99c692d84eb3a25a090021156e1dc6cb` | `temp/skills-hub/worktree/wt-slot-2`（已复用） | 已合入整合线 · 终提交 `db49a893fa582a051fdae28d416afa2f0f7ef360` · 合并 `2c4dc2cedd47b2c9cb6d9ca82797b68fe67fd74e` |
| `feat/a05-safe-master-pw-gc` | `feat/workbench-delivery-integration` | `0169d534dabb672d5949a4e146a07b5797c412f2` | `temp/skills-hub/worktree/wt-slot-1`（已复用） | 已合入整合线 · 终提交 `75524269460ca10585619eef45ae0996de00375f` · 合并 `1a4595a7ee4f149191b4a7150842cbf30c3ec8e2` |
| `feat/a06-notes-inline-find` | `feat/workbench-delivery-integration` | `ad6545586804da4573b07026d15b124c1a3150c2` | `temp/skills-hub/worktree/wt-slot-2`（已复用） | 已合入整合线 · 终提交 `aaecedcc5496e06d3443f347777de06e5bb4e2ab` · 合并 `c4f3040f76515a12c131f716e2ea93d6b859e9b7` |
| `feat/a07-tasks-conflict-drafts` | `feat/workbench-delivery-integration` | `de53933bdad7d6d2394f44dac42ee35c5ba1a96a` | `temp/skills-hub/worktree/wt-slot-1`（已复用） | 已合入整合线 · 终提交 `72f390f90c3a1347f1be2d8adcc8219ee18a8320` · 合并 `3c7e6e2ea7ac5c87c78fac087924073331384324` |
| `feat/a08-ledger-undo-derived-index` | `feat/workbench-delivery-integration` | `14b4effb6eb8172990b0b0a5b056f762b8e8caa7` | `temp/skills-hub/worktree/wt-slot-2`（已复用） | 已合入整合线 · 终提交 `764c47ca002508e2fb77cd7f4718bbe8fe0e6fd0` · 合并 `57606868070778fb367bc4966820d7dfdff296f6` |
| `feat/a09-mcp-stderr-policy-reauth` | `feat/workbench-delivery-integration` | `045345f799c83da3c02671b7eaccbef58eac4e27` | `temp/skills-hub/worktree/wt-slot-1`（已复用） | 已合入整合线 · 终提交 `5c19896133c8aa3d34354a56b18e75524aaf9f0f` · 合并 `9edc7f0db19388e0c207ae8baf46c55a360d65d6` |
| `feat/a10-engine-vault-hardening` | `feat/workbench-delivery-integration` | `83c8832e432aff0ca6c101c7c446ea95808c3f34` | `temp/skills-hub/worktree/wt-slot-2`（已复用） | 已合入整合线 · 终提交 `2ec11a8ec503e1f73f8552a8fa30cd2806476585` · 合并 `93f1da5fa9f119e61cad325baa9b2ee67411c31a` |
| `feat/a11-builtin-registry-and-boot-split` | `feat/workbench-delivery-integration` | `8087068201d5e5eab9fe4d6e467f7732ccc20293` | `temp/skills-hub/worktree/wt-slot-1`（已复用） | 已合入整合线 · 终提交 `064676183e4079acd23d28c24144c683cad50163` · 合并 `48f5a830c75279547f6d5261c0cb5d25e14bb65d` |
| `feat/a12-restricted-search-and-read-models` | `feat/workbench-delivery-integration` | `a4a190e3ea43e696263e3464df6e663187f1db19` | `temp/skills-hub/worktree/wt-slot-1` | 暂停 `7004475a1321d7a0e2d7995918c49f365c9dc916`，删除恢复等问题待修，未合入 |
| `feat/a13-ws-subscribe-first-and-keepalive` | `feat/workbench-delivery-integration` | `a4a190e3ea43e696263e3464df6e663187f1db19` | `temp/skills-hub/worktree/wt-slot-2` | 暂停 `c698df8ca646542d6def1300505802f6c1b8316b`，组合复验失败，试合并已撤回 |


| `qa/workbench-delivery-w12` | `feat/workbench-delivery-integration`（组合取证，不推进正式父线） | `7eb0d39973a33c21c51992a94bc55fb08242ca95` | Dot 单槽共享检出，顺序切换 | 最新叶双亲 `1fe4e9612fc877a682a97d0c2cc29681260f1a21`；未合正式父线/主线 |
| `fix/a13-navigation-settlement-exception` | `qa/workbench-delivery-w12` | `7eb0d39973a33c21c51992a94bc55fb08242ca95` | 同单槽顺序使用，交回时干净 | 终提交 `d5a482744eba9a9b4831c9d4a56fd7a1d309bbff`，双亲合并 `1fe4e9612fc877a682a97d0c2cc29681260f1a21`，66/66 定向通过 |
| `fix/a04-mail-lifecycle-guards` | `qa/workbench-delivery-w12` | 原 QA `b15b52830`（后吸收 7eb0d3997） | 同单槽顺序使用 | 当前 `29c9892498176474e1a00fffa1cb0e8c003a437c`；8 新例待真实 fixture 复现及 V4，未合 |


| `fix/a04-global-exit-current` | `fix/a04-mail-lifecycle-guards` | `775f1f0bf9b5cc8754b9483ebe514ba39bcfac9e` | 单槽开发，独立积分树收回 | 叶终 `b86983cd3a4995afb356e19c84ccde1690c8c8b9`（双亲吸收 d51487d6+d6b8142e），直接父双亲 `684dd41d947ceefb0c5e5488801960f2898c2878`，A04远端保全 `c5a28890949248b1041a5c0bfd44ad3568b2f12f` |
| `fix/a12-rank-statement-reuse` | `feat/a12-restricted-search-and-read-models` | `a7d226c35068e6f9f65b9b18ac5ce2432f98cd53` | 单槽顺序切换 | 叶终 `bb2b6f0864135a52aea1b7f03c184283ace0787c`，双亲 `7e0c74259ab947be26c8f9ec0767d68527358727`，原远端 `c9ffe5f1b356aa12f2217faf3f8af6a9d6026e96`（E2未过） |
| `qa/workbench-delivery-w12` 当前产品 | `feat/workbench-delivery-integration`（组合取证） | 旧 QA `d6b8142e0d0f8b7f9609aa29f25235ac99886705` | `temp/skills-hub/worktree/a04-final-integration` 独立实际组合 | 双亲 `523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c`=d6b8142e+c5a28890；同树237/237+build/strict/quality，native待验，未合正式父/main |

| 成员 | 权威记录 | 进入实施前的核对 |
| --- | --- | --- |
| A 产品重构 · 24 票 | [入口](../2026-12-22-product-perfection-overhaul/README.md) · [决定](../2026-12-22-product-perfection-overhaul/decisions.md) · [规格](../2026-12-22-product-perfection-overhaul/spec.md) · [计划](../2026-12-22-product-perfection-overhaul/plan.md) · [原型](../2026-12-22-product-perfection-overhaul/prototype/index.html) | SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`，8 文件，原有方向 Q1–8 含 Q3-Mono，以 A 为准 |
| B 版本历史与文件 · 15 票 | [入口](../2026-12-22-git-graph-and-vault-files/README.md) · [决定](../2026-12-22-git-graph-and-vault-files/decisions.md) · [规格](../2026-12-22-git-graph-and-vault-files/spec.md) · [计划](../2026-12-22-git-graph-and-vault-files/plan.md) · [原型](../2026-12-22-git-graph-and-vault-files/prototype/index.html) | SHA-256 `60eba7ee23bf905c95878a49f0a54a5000430a8b75bd9c0b4905ae5a4767ab30`，14 文件，B2 仅精修提醒时间图与关联控件。对照[四时段](../2026-12-22-git-graph-and-vault-files/source/time-arc-B2.png) |
| 本批次 | [优先级、交接与组合验收](spec.md) · [可复制的 Goal](README.md) | 统筹实施、组合验收、全分支合回主线、推送、复盘、知识提升、清理和再次推送。各票结果仍归原票 |

## 启动和恢复

1. 先用 `git status --short --branch`、`git worktree list --porcelain` 和分支历史核实仓库、主检出、远端、各工作树与正在进行的 Git 操作。检查各树的已暂存、未暂存、未跟踪文件和必要的忽略项。核对远端主线、当前版本和 CI。记录本批负责的路径和既有修改，后续逐一结清。
2. 对 A、B 分别运行 `node .agents/skills/dev-prototype/scripts/fingerprint.mjs <成员路径>/prototype --expect <上表完整值>`。若有差异，按实际资源和确认记录核实受影响部分。读成员规格、计划、原票、实测提交与同名报告，已有有效结果直接复用，缺证只补缺口。
3. 依下表找最早就绪的原票。使用 `$dev-build` 按原契约实施，`$dev-review` 独立审查，`$dev-verify` 验收真实结果。每次交付、合并、验证或阻塞变化都刷新顶部接续点。详细进度维护在原票，有实际结果才写同名报告。受阻时继续其余已获准且输入就绪的工作。

## 实施与审查

按执行环境选择协作方式。记录原票、基线、写入范围、实际提交、验收结果及未解决问题。已有回执用于追溯，不要求恢复旧会话。并行时按 [dev-parallel](../../../../skills/dev-parallel/SKILL.md) 划分互不重叠的写入范围，逐次检查资源，同一文件只有一个写入者，不递归派发。

实施阶段只跑受影响的单测，每次一个文件。审查独立于实施，核对实际差异、原票和行为证据。相同问题两次修复未果，第三次动手前先带复现和两次尝试做独立只读诊断。整合、E2E、截图、全仓验证和验证用打包统一安排，遵守根指令的串行限制。
## 推荐的串行路径

箭头是单人可执行顺序。真正的阻塞由 A/B 原票直接依赖和本批交接条件决定，不把串行先后都解释成技术依赖。单独满足接口定义只允许编写消费者，真实联调等到提供方可运行。

| 阶段 | 唯一原票入口 | 离开条件 |
| --- | --- | --- |
| A 首轮采样 | [A01](../2026-12-22-product-perfection-overhaul/tasks/01-perf-baselines-e1-e3.md) | E1–3 在产品改动前采样，固定输入、平台与计时口径 |
| A 共享底座和高风险修正 | [A03](../2026-12-22-product-perfection-overhaul/tasks/03-shared-ui-primitives-and-css-baseline.md) → [A02](../2026-12-22-product-perfection-overhaul/tasks/02-desktop-minify-and-babel-scope.md) → [A04](../2026-12-22-product-perfection-overhaul/tasks/04-mail-richtext-oversized-and-outbox-recovery.md) → [A06](../2026-12-22-product-perfection-overhaul/tasks/06-notes-inline-find-plaintext-and-editor-fixes.md) → [A08](../2026-12-22-product-perfection-overhaul/tasks/08-ledger-cross-page-undo-and-q8a-derived-index.md) → [A10](../2026-12-22-product-perfection-overhaul/tasks/10-engine-vault-and-transport-hardening.md) → [A05](../2026-12-22-product-perfection-overhaul/tasks/05-safe-master-pw-gc-and-legacy-removal.md) → [A07](../2026-12-22-product-perfection-overhaul/tasks/07-tasks-visual-conflict-and-host-drafts.md) → [A09](../2026-12-22-product-perfection-overhaul/tasks/09-mcp-redacted-stderr-policy-and-reauth.md) | 03 先于 05/07/09。W1 九票落地并通过原分组验收，才进入全仓格式提交 |
| A 契约和加载 | [A11](../2026-12-22-product-perfection-overhaul/tasks/11-builtin-plugin-registry-and-format-baseline.md) → [A12](../2026-12-22-product-perfection-overhaul/tasks/12-restricted-search-bm25-and-read-models.md) → [A13](../2026-12-22-product-perfection-overhaul/tasks/13-ws-subscribe-first-and-safe-keepalive.md) → [A14](../2026-12-22-product-perfection-overhaul/tasks/14-single-graph-dual-entry-and-lazy-chunks.md) | 11 独占格式与登记基线。验证受限检索、恢复矩阵、事件和独立入口 |
| A 工作台 | [A15](../2026-12-22-product-perfection-overhaul/tasks/15-design-system-v2-themes-and-typography.md) → [A16](../2026-12-22-product-perfection-overhaul/tasks/16-css-architecture-cleanup-and-outer-scroll.md) → [A17](../2026-12-22-product-perfection-overhaul/tasks/17-shell-chrome-q1a-q5a-q6a-q7a-and-launch-home.md) → [A18](../2026-12-22-product-perfection-overhaul/tasks/18-command-palette-q2a-dynamic-island-and-motion.md) | 主题、滚动、窗口、首页、控件和原型对照已按 W3 核验 |
| A 插件 | [A19](../2026-12-22-product-perfection-overhaul/tasks/19-flagship-notes-tasks-automations-polish-and-split.md) → [A20](../2026-12-22-product-perfection-overhaul/tasks/20-terminals-homecli-and-ssh-virtual-sftp-split.md) → [A21](../2026-12-22-product-perfection-overhaul/tasks/21-daily-plugins-mail-ledger-safe-plugins-center.md) → [A22](../2026-12-22-product-perfection-overhaul/tasks/22-versioning-explicit-git-sync-and-backup-polish.md) | 交付拆分后的 Notes/Tasks、HomeCLI、日常插件和版本引擎，保留 W4 组合与视觉核验。核对下表交接，不提前把 A 整体标完成 |
| B 项目 Git | [B01](../2026-12-22-git-graph-and-vault-files/tasks/01-graph-navigation.md) → [B02](../2026-12-22-git-graph-and-vault-files/tasks/02-commit-diff.md) → [B03](../2026-12-22-git-graph-and-vault-files/tasks/03-working-tree.md) → [B04](../2026-12-22-git-graph-and-vault-files/tasks/04-push-and-sync.md) | 读图、两种差异、工作区与推送/同步共享守卫均有实际结果 |
| B 文件路径 | [B05](../2026-12-22-git-graph-and-vault-files/tasks/05-note-timeline.md) → [B06](../2026-12-22-git-graph-and-vault-files/tasks/06-agents-tree.md) → [B07](../2026-12-22-git-graph-and-vault-files/tasks/07-display-ignore.md) → [B08](../2026-12-22-git-graph-and-vault-files/tasks/08-tree-tools.md) → [B09](../2026-12-22-git-graph-and-vault-files/tasks/09-batch-paths.md) → [B10](../2026-12-22-git-graph-and-vault-files/tasks/10-attachment-viewer.md) | 文档历史、.agents、规则、菜单和图片在同一工作台回读，跨主体负例通过 |
| B 任务与设置 | [B11](../2026-12-22-git-graph-and-vault-files/tasks/11-task-links.md) → [B13](../2026-12-22-git-graph-and-vault-files/tasks/13-time-arc.md) → [B12](../2026-12-22-git-graph-and-vault-files/tasks/12-reminder-layout.md) → [B14](../2026-12-22-git-graph-and-vault-files/tasks/14-storage-layout.md) → [B15](../2026-12-22-git-graph-and-vault-files/tasks/15-card-settings.md) | 按 B2 的全天日弧接入共享时间字段，再验提醒容器，四个插件/壳层场景和所有截图来源均覆盖 |
| A 工程收口 | [A23](../2026-12-22-product-perfection-overhaul/tasks/23-repo-gates-ts-coverage-and-ci-sharding.md) | 对已含 B 的候选重新核对 TS、行数、检查、CI 和资产。不得为 B 放宽 A 的门槛 |
| 共同终验 | [A24](../2026-12-22-product-perfection-overhaul/tasks/24-docs-skills-sync-and-final-acceptance.md) | [批次规格](spec.md)的组合旅程与 A24 使用同一产品提交。完成验证用构建、主线核对与交接 |

B 没有给 A 原票新增反向实现依赖。把 B 插在 W4 与 W5 之间是为避开格式提交和目录拆解，并让 A23、A24 直接覆盖最终产品。若 A23 已先落地，保留它，B 落地后只复核受影响的门禁与最终候选。若只收到 A 的授权，按 A 自己的终点交付并记录 B 未完成，不能以本编排阻止已授权工作。

## 交接责任

| 提供者 | 消费者 | 在提供方原票报告和整合树核实 |
| --- | --- | --- |
| A03、20、22 | B01–05 | 不再从 UI 读 Git 引擎。Vault 与 HomeCLI 各自根目录和选择隔离，统一差异核心、历史保护和 A22 同步页可用。B 新增图视图并保留 A22 原有入口 |
| A09、10、22 | B04、14 | 核对脱敏导出、外发默认关闭、持久回执、流式导入与冲突取消结果。不能让图上的“推送”略过任一步 |
| A06、07、11–13、19 | B05–12 | 真实的 DocumentSession、草稿与权限、插件清单、读取可见性、失效事件和新版组件。按 B 各票实际需要交接，禁止复制 A 的旧入口 |
| A15–18 | 所有 B 界面，特别是 B08、12–15 | 实际主题和尺寸、共享浮层及滚动所有者、首页编辑事务已核对。B 只拥有新增内容，壳层冲突按 A |
| A01、14 与 B 各票 | A23、24 | 同输入复测，确认禁用插件的代码未回首屏。检查 B 的媒体与编辑器、测试类型、临时夹具、手册和截图 |

## 从分支到主线交付

以下步骤属于完整 Goal，贯穿上面的票据顺序。A24 在同一产品候选上完成终验。所有步骤由 Lead 对照[批次通过条件](spec.md)核验。

### 1. 逐条合回 main

**无论累计使用多少个 worktree，本批每一条分支都必须 merge 回 `main`。** 允许按直接父分支逐级合入。每次创建、接手、复用或交回工作树，随原票或本节记录路径、分支、直接父分支、基线和最终提交。保留已回收分支记录，复用同一路径时另记新分支。临时 detached 检出若产生交付提交，先建立可追溯引用再合入。

1. 交回前按路径核对差异和暂存清单，完整提交各检出的可交付改动。包含启动时已有的改动、本轮规划与配置、实现、测试、文档和验收记录。排除凭据、真实用户资料、受忽略的运行原件与生成物。其他会话尚在写入或归属不清的内容先保护、核实并单列，禁止用清空、藏匿差异或强删工作树制造干净状态。
2. 从叶子开始，按[逐级合并方法](../../../../skills/dev-worktree/references/parent-merge.md)在独立集成树逐条合并。记录父分支原提交、子分支最终提交、验证通过的双亲合并提交以及测试依据。用 `git rev-list --parents -n 1 <合并提交>` 核对顺序，确认父分支未变后再推进。已有祖先关系时回读证明即可。冲突按 A 优先与 `$dev-merge-conflict` 处理，保留 B 未冲突能力并复验。
3. 每条子分支含后续返修都要进入直接父分支，整合分支最终合回 `main`。对登记的每个最终 SHA 执行 `git merge-base --is-ancestor <SHA> main`，刷新远端引用后再逐一查 `origin/main`。补交的新提交要重新核验。回收前保存对应关系。仅有 PR、squash、cherry-pick、文件内容相同或分支已删除都不能替代合并证明。

### 2. 固定验收提交

A23、A24 的产品、文档及随包技能整合后，保留当前版本，用 `node scripts/sync-version.mjs --check` 检查版本一致性。记录主线上待验收的提交。回收空闲资源，在一个干净检出中按 A24 和[批次规格](spec.md)串行终验。使用不发布的构建或 CI 取得安装包及服务端验证证据。缺少环境时记录缺口，不得以发版取得证据。若产品变化，明确影响并复验。

### 3. 合回主线并推送开发成果

全部开发分支逐级合回 `main`，终验通过后推送 `main`。刷新远端引用，记录产品提交、主线 CI 和分支合入证明。处理首败并保留复验依据。产品提交变化后重新确认相关验收范围。第一次推送后继续完成以下步骤。

### 4. 复盘与长期改进

用 [dev-reflect](../../../../skills/dev-reflect/SKILL.md) 对 A、B 和总编排共同复盘一次。根据原始决定、审查、首败、修复与反例说明采纳、拒绝和待办的理由。按 [dev-personalize](../../../../skills/dev-personalize/SKILL.md) 和[知识导航](../../notes/AGENTS.md)查重，把可复用的结论写入相关笔记、技能或根指令，注明适用条件、操作和核验依据，更新索引和引用。单次授权不提升为长期规则。

补齐三份 Change 的 `evidence.md`。总编排链接两份成员报告、组合验收、产品提交和分支合并记录。更新各自入口，方便用户直接审核。保留正式证据，不依赖已清理的脚本或旧电脑路径。

### 5. 删除临时交接材料

开发、验收或复盘仍需取证时保留临时材料。整批开发和验收完成、所需证据已写入正式报告后，执行以下清理。

1. 盘点三份 Change 的临时文件，包括已跟踪、未跟踪和忽略项。保存必要的复现步骤、结果和提交依据。需追溯旧探针时引用清理前的固定提交和路径。
2. **删除本编排下整个 `reproduction/` 目录**，包括其说明文件、诊断源码和临时统计副本。清除三份 Change 中同用途的临时交接副本和调试输出。不得仅改名、转存或加入忽略规则。保留原始来源、确认记录、原型、原票、正式回归测试和验收证据，保护用户文件。
3. 同批修正 README、program、handoff、索引和报告中的失效链接或操作说明。将接续点更新为待用户审核。检查本地目录不存在、应删除的跟踪项已暂存，三份 Change 的审核入口仍可用。

### 6. 再次提交并推送主线

把复盘、知识更新、正式报告、索引和清理删除项提交，收尾分支也逐级合回 `main`。再次推送并刷新 `origin/main`，核对远端头、CI 和所有分支的祖先关系。确认产品提交仍为最终主线祖先。以下命令应无输出，同时核实本地没有未跟踪或忽略的残留。

```sh
git ls-tree -r --name-only origin/main -- .agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/reproduction/
```

记录产品与收尾两次主线推送的提交、普通 CI、长期知识路径、清理结果及三份 Change 的审核入口。直到两次 CI 真实结束、A24 全部通过且清理验证成立前，不升版、不打标签、不触发发行工作流。

### 7. 验收完成后正式发行补丁并核对剩余分支

自 2026-12-25 09:56 UTC+8 起，本批在两次主线推送之后**不停止**。核对当时最新公开稳定 Release、标签实际指向与 main 版本，再按仓库正式[发行技能](../../../../skills/ops-deploy/SKILL.md)提升一个 patch，不能硬编码降版。以 2026-12-25 的远端快照 v0.0.23 为例，若发行时基线仍相同，下一版是 v0.0.24。提交版本变化到 main、推送回读，确保版本同步、普通 CI 和最终版本化提交的构建/必要复验通过，然后从该提交走正式发行流程；不移动已有标签。记录签出提交、实际 tag 解引用、workflow URL/终态、Release ID/链接以及公开、非预发行、latest 状态。下载并核验正式检查清单中的每个安装包和服务包、校验文件及 SHA-256；不把裸构建或较旧版本包当作正式成品。不得把发行流程作 A24 的替代，也不部署或预览。

逐个列出分支、worktree、父、子和两父合并提交，核对收尾期间新出现的分支、开放 PR、保护规则及未提交工作。每个候选（含 CI-only、handoff 和修复叶）须在 main 和最新 origin/main 都通过祖先检查；只把当前应交付内容带到产品树，临时诊断仍要保留真实合并历史并在收尾还原非产品配置。先验证备份和权属、对每个远端头做并发变更保护，再收回已合并分支及自有 worktree。不要用强推、重置用户主检出或销毁未合并的他人工作来实现“只剩 main”。若新分支、在用检出或既有用户修改阻塞，应记录保护状态和恢复条件。最终复点远端与本地 branch 仅 main、全批最终提交均可达、用户原有未交付修改保持原状、三份 Change 仍在原目录且审核文件和链接有效。未完整满足任一项，不签全批完成。

## 资源和证据

**本批 Dot 单次资源准入例外以 [最新 handoff](handoff.md) 为准；其他宿主和本批结束后仍适用下述原始限制。** Lead 统一遵守[根指令](../../../../../AGENTS.md)与[环境复测](../../context/environment.md)。本轮未另开工作树或代理，旧测量不代表下一轮预算。一次只运行一项验证或重负载。每次核对进程、内存、实际写入卷和缓存。定向单测等至少 12 GiB，重负载至少 20 GiB，相关卷至少 40 GiB 且使用率不超过 85%，inode 使用率不超过 90%，运行中触发根限额即停止本任务高负载。整机上限含主检出 4 worktree、含 Lead 7 个 CLI。另行派发须有相应授权、资源与独立写入边界，先核对实际会话、进程和预留。优先串行。

组合运行原件归 `temp/skills-hub/dev/2026-12-22-workbench-delivery-program/`。结束时复核 `git worktree list --porcelain`、活动会话、进程和磁盘。已验收且不再复用的临时终端、集成树、分支及可再生文件依归属安全回收。保留的对象记路径、占用、原因和恢复条件。

## 历史接续记录 · 2026-12-24（不替代当前验收）

**2026-12-24 17:49 · 开发中六条远端真实保全。** 见[最新接续点与20叶确切可达表](handoff.md)，原A12/A13直接QA双亲不丢，新A14/15/QA/integration分别远端保全且无 main 推进。A14第一批实际122/122与CSS6个非required owner证据，结构预算CSS仍失败。所有开发checkpoint仅保护工作，正式A24与普通main CI仍必验。

**2026-12-24 17:41 · 官方 scoped CI 可核的逐项结果。** [最新接续点](handoff.md) 同619/da500/attempt2 Linux45/45、Windows157/157非mail、mail22/24且两真实失败保持开放；本地QA `c202e7a` 双亲修复，A14 bb32 Linux非发布真实服务端包747文件/CLI真实 smoke，可按范围继承但非A24；未进行main推送/发行。

**2026-12-24 17:37 · A14 懒分包/字体实际构建与平台 CI 修复。** [最新接续点](handoff.md) 明确本地 QA `4935381`、原源 `6198693`、A14 `529bfd670`、已推QA修复 `da500145e`；原正式两次main推送未开始。实际A14静态required JS≤600但CSS仍大于120，真实路由、M2、原生跨平台、三安装器/服务端与39票整验未完成。CI首败/内部故障/同SHA一次重试独立记录。
