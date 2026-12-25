# 工作台云端交接

[中途提交/双父保全清单](evidence/branch-preservation-register/README.md) 是回收分支前的可复核基线，不是可删除名单。

[Linux #480–482 原件](evidence/linux-480-482/README.md)：B13 已出2/6张图，原默认2k监听最大超额172.094ms且无丢失，另一物理探针在产生任何样本前停止。不是最终验收。

[Linux #478–479：真实入口预算与历史仪器](evidence/linux-478-479/README.md)。四种入口均实测而 CSS 未达标；两种200笔记仪器真实保存，但都无合格基线。另有两组 Mac Node 24 局部证据，非同 SHA 最终验收。

[Linux #476–477、原件和三十九票审计快照](evidence/linux-476-477/README.md)：10k A/B 五档均未达标；整合候选已有 6/7 个普通旅程通过，仍保留逐名缺口和一项真实图谱失败。没有最终 A24、主线或发行签收。

新收据 [Linux #471、472、473、475](evidence/linux-471-475/README.md)：A15 旧版 0/24 实际目标字形，新版 24/24；B13 晨间 07:15 已更正但 1/6 图且两项真实旅程仍失败；#472 未起任何 job。分开看每个产品 SHA，不能替代 A24。

Linux [#467–470 原始回执和各自边界](evidence/linux-467-470/README.md)：A12 有界重试已复核；A22 逐条清点不完整；B13 真实捕获与 DST 未过且早晨读数与原型不同；A14 结构 CSS 仍超标、真实入口尚无合格收据。没有最终 A24、主线或发行签收。

Windows #456 和 Linux #463–465 的[正式原件与范围](evidence/windows-456-linux-463-465/README.md)：Windows 五套定向全过；A05 旧首败行未证；A15 禁用色即时恢复；A22 首次包装测试未开始。这些不是主线或发行验收。

## 最新已归档证据 · Linux #455–462

[原始收据、指标及哪些没有运行](evidence/linux-455-462/README.md)。#459 三端 CSS 仍超标；#462 仅确认 Linux 同一文件旧红/新绿。Windows #456、各开发分支和同 SHA A24 独立核对；main/发行未由这些验证推进。

## 前一轮正式结果 · A12 与 A14

[#452–454 原始收据与未达门槛](evidence/linux-452-454/README.md)。A14 定向测试和生产图通过，三款投影必要 CSS 仍为 195,785 至 197,230 字节，三项质量检查失败。A12 统计反例和限定功能验证通过，原 10k 同机各 255 次调用均成功，但五档热 p95 全超 25 ms。两票与整批均未签收。独立主线文档提交 `c2bc84803` 需在最终合并时保留；它不是本批交付。

## 当前验证优先级 · 2026-12-25 接续

- Windows [#449 完整正式回执与四个原生/单元用例表](evidence/windows-native-full-449/README.md)：2/2、23/24、181/182、33/35，0 skip。此前 9 MiB 两种中断和派发前真取消已通过；新首败为合成桌面 OAuth、IMAP 缓存用例、实际 IME 组合阶段两断言。OAuth 修复叶 [90f964658](https://github.com/NAMEWTA/huhu/commit/90f9646580546be46584c86c1213a41994038d20) 仍待同源复验。
- A12 [#450 回执监督失败正式结果](evidence/linux-a12-witness-450/README.md)：旧反例未认证、A/B 未运行，不能计入性能或功能通过。先修监督回执，按原功能门槛复验。
- A14 已保全独立产品叶 [fc768a97b](https://github.com/NAMEWTA/huhu/commit/fc768a97b8115a5ec7a77fc828f012cf2797a347)（唯一父 d7889f244，48 个文件、原有六个组件样式 100 条规则静态零遗漏）。[精确同源码非发行 CI](https://github.com/NAMEWTA/huhu/actions/runs/51706635728) 包装 408b5a085；以回执终态签各项，不能把静态审阅当作实际 CSS 预算或真实用户首可用通过。

**当前有效范围（2026-12-25 09:56 UTC+8）**：恢复全部 39 票。完成本文两次开发/收尾主线推送及相应 CI 后，用户要求从正式 `main` 作一次 patch（+0.0.1）正式发行；再安全回收本批 worktree 及已经证明由 `main` 包含的其余分支，最终只留 `main`。未通过之前仍禁止发行，不部署、不预览；三份 Change 保留原目录。旧回执内“不发行”指原阶段或历史授权，不是新终点。以 [program](program.md)、[spec](spec.md) 和 [handoff](handoff.md) 最新条款为准。

**当前接续，不是验收回执。**
- A01 验证脚本修订已保存在 `fix/a01-note-asset-calibration-20261225`，两次独立提交 [049dff399](https://github.com/NAMEWTA/huhu/commit/049dff399f86a2bd9902aca71ac884f724f47ccf) 和 [f7ca63fd7](https://github.com/NAMEWTA/huhu/commit/f7ca63fd7fcd8fcba3fb8c2f4ab2da3f77df1551)；父为本接续线 f5aba29。修复测量入口、区分首可用和真实编辑保存；尚未在本批目标宿主跑通，不能替代 E1/E2 结果。
- A12 小型正反例及功能诊断与原 10k 比较独立；另有后继工作叶 `fix/a12-watch-plain-wikilinks-20261225` [e6a22e1ae](https://github.com/NAMEWTA/huhu/commit/e6a22e1aef98075c0a8834c19fbc30e2d524cbb8)（单测 de5a34b3c → 产品；父 de2478550），不等于观察器最大阻塞达标。
- [Windows #449](https://github.com/NAMEWTA/huhu/actions/runs/51704153455) 已终止为失败，产品 bdb38da11，CI 单父 8c35939be。安装、构建、Chromium 及两个原见证成功；完整 Mail、Mail 单元套件、完整 session 三阶段分别退出 1。四个其他作业跳过。详细数量与新首败只凭 GitHub [原件](https://github.com/NAMEWTA/huhu/actions/runs/51704153455/artifacts/17816472902) 解读（64,558 B，SHA-256 `b4eac60272dbad1441cdf318f9cdffa1103af8e4e05443b0369a8bb610b7ad4c`），不能以阶段退出码猜某个测试是否失败或另发同源重复跑。

## Mac 接续 · 开发分支和验证状态（非最终审核）

| 作用 / 直接父 | 当前可恢复提交 | 验收范围 |
| --- | --- | --- |
| A04/A13 共同产品 `qa/workbench-delivery-w12` / dddf248c6 | [修复叶 bdb38da11](https://github.com/NAMEWTA/huhu/tree/bdb38da116d58b340109bf50f53df9a6d21a0763)，依次 e163f4053 → 6a81e1cd3 → bdb38da11 | 分别修真上传中断的两个后端结果、四槽实淘汰后IME、未发POST时的真取消；三次独立推送，不以跳CI算通过。[#449](https://github.com/NAMEWTA/huhu/actions/runs/51704153455) 绑定CI 8c35939be，唯一父bdb38da11；完整复验按实际终态更新。 |
| A12 原叶 `feat/a12-restricted-search-and-read-models` / c9ffe5f1b | [修复叶 de2478550](https://github.com/NAMEWTA/huhu/tree/de2478550586b0e8396e98651f52a128c255b4ad)，依次 6c8c6769e → 7b9f59ce3 → de2478550 | 独立加入旧量尺的复用语句反例；按调用计量实际执行；最后才优化产品中同次已核验文件键的重复构造。三个检查点均非性能通过，仍需同宿主的小正反例以及原端到端每比例p95、真实外改至全量回读。 |
| A14 原叶 `fix/a14-feature-widget-css` / d7889f244 | [#448](https://github.com/NAMEWTA/huhu/actions/runs/51703912341)，CI-only 7955a9137 单父d7889f244 | Linux三产物和私有CSS归属通过；必要CSS在三个投影均超120KB。[正式结果](evidence/linux-renderer-448/README.md)。 |
| #447 原错误实验与交接 | 原产品523fa320b → CI 8f0d2ac2f；[原回执](evidence/windows-native-original-447/README.md) | 0/3；精确首败用于后续修正，不能给绿。 |

修复与验证叶未提前合主线；生产候选不含用户现有主检出改动。分支未通过对应签收及同源组合验证之前不改 main，不执行两次最终推送、收尾删除、打标签、发行或部署。没有用仓库里的历史绿色替代当前39票终验。

**2026-12-25 09:40 UTC+8 · 已在用户指定 Mac 恢复开发。** 原产品、Windows [#447](https://github.com/NAMEWTA/huhu/actions/runs/51702913488) 三条原用例 0/3 通过，首次定位实际断言 Mail 1867、session 237/322；[正式报告和两份原生回执](evidence/windows-native-original-447/README.md)。先独立修复并在新 SHA 完整复验，不以诊断代替同 SHA 全量。主线暂不合入，先保全未验叶；A12/A14、A01 基线、其余39票以及A24仍待验证。

## 2026-12-25 09:18 UTC+8 · 原SHA远端保全与#446最终实证

最新接续优先于下方历史记录。实际通过 GitHub 正常非强制推送并回读原 [fix/a14-feature-widget-css](https://github.com/NAMEWTA/huhu/tree/d7889f244c45f0e81d02344efd393dc1488a7103) ：原始 commit `d7889f244c45f0e81d02344efd393dc1488a7103`，tree `2d068a7ecef69b83dd80f2058f68cc956992ca6b`，唯一父 `a14878971a8c81d9dfd2d6ffc8f23842160e6a40`，官方 Actions 查此SHA为0；这是未验收保存提交，不算通过。原 [branch-map](reproduction/cross-computer-2026-12-25/branch-map.tsv) 的29/29真实本地开发分支原SHA全部精确可恢复，13个实际远端refs覆盖了所有原始祖先；29组有序parents及实际祖先关系已逐一再核验。两实际worktree均可依原分支获取，无需旧电脑。接收者从[恢复说明](reproduction/cross-computer-2026-12-25/README.md)进入，原 bundle 仍作为独立精确恢复的备份。

官方 [Windows-only #446](https://github.com/NAMEWTA/huhu/actions/runs/51570193849) 是 CI `4826027886bee204ea8be8c355621aee7024f9a0`，唯一父且原产品 `523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c`；Windows [job159386735957](https://github.com/NAMEWTA/huhu/actions/runs/51570193849/job/159386735957) 失败，另4jobs skipped。已经从官方 [artifact17762591325](https://github.com/NAMEWTA/huhu/actions/runs/51570193849/artifacts/17762591325) 真下载、校验，并在 [本Change保留官方脱敏结构化验收原字节](reproduction/cross-computer-2026-12-25/windows-native-v2-51570193849-artifact17762591325.zip)。65,178 bytes，SHA256 `2238fbd56622f47b875785d4324ccbd8f13ae51da39245b548fe1fddb243cf16`，21个仅JSON/JSONL成员校验CRC、JSON结构及敏感模式；不含原始日志、用户资料、构建产物。避免此前官方artifact到期导致接续失证。

| 门禁 | 实际原case结果 |
|---|---|
| 资源准入、依赖、生产build、Chromium | PASS（此 Windows CI scope） |
| 两条原A04定向见证 | 2/2，通过，另22为设计未选择，不是全量通过 |
| 完整 native Mail | 23/24，1失败，0skip/todo |
| 完整 Mail Vitest | 精确24文件，181/181，0skip/todo |
| 完整 native session-flush | 33/35，2失败，0skip/todo |

三条确切失败（artifact中均为unexpected、outcomes failed；覆盖数一致）：

- `tests/e2e/workflows/mail.spec.ts:1805` **窄屏 Web 工作台流式上传 9 MiB 邮件附件，重开草稿验证哈希并可取消**，13,571ms。
- `tests/e2e/knowledge/session-flush.spec.ts:224` **C06 停放恢复读盘在途时保留富文本组合输入，条件保存仍保护磁盘新版**，9,596ms。
- `tests/e2e/knowledge/session-flush.spec.ts:293` **C06 停放恢复读盘遇到组合输入时，磁盘回退也只自动保存提交后的文字**，10,000ms。

先在合法同产品候选、按原真实fixture定位这三条，再保原全Mail/session全量复验及跨Change场景，不根据当前报告臆测失败根因。历史其他宿主/局部通过仍只适用其原SHA/范围；A04/A13均不签整票。A12 restricted search/watch门禁仍红，A14新私有CSS生产图中断，并无最终同源A24三安装器/Linux服务端验收。当前无产品分支符合提前合入main的条件；`origin/main`仍 `3e0fc410d63664f1816c470ad691428bcbeb3a23`。当前仅保存与交接，不触发新QA、不开启新开发、不做两次最终main推送、发布、归档或清理。

## 2026-12-25 09:14 UTC+8 · 跨电脑接续保全（非整批验收）

用户本次优先要求将现有成果 commit/push、把跨电脑持久化材料放入本 Change 和将尚不具备合入资格的 worktree 保全远端，而不是继续扩张实施/重复全套。原39票硬门槛与禁止升版、标签、发行、部署、归档不变；仍不得提前清理 reproduction。已实际恢复原云工作机，昨日 A14 52已改+14未跟踪源码文件全部仍在，确认tracked diff SHA256 `2dc9c6b15ada885843a8393cc38ffda259f751c5242d60048eff18266e36fe10` 与停点一致，逐个核定路径后将66文件完整提交原 `fix/a14-feature-widget-css` 叶 `d7889f244c45f0e81d02344efd393dc1488a7103`（tree `2d068a7ecef69b83dd80f2058f68cc956992ca6b`，未验收 `[skip ci]`）。两实际检出源均已提交、无源未跟踪；一检出是本次专用 `handoff/workbench-delivery-2026-12-25`（原A14叶真实保留），另一为历史独立积分树 `qa/workbench-delivery-a04-native-v2` `4826027886bee204ea8be8c355621aee7024f9a0`，保留现有开发资料；接手电脑可自己创建独立worktree，无需旧机器或旧目录。原云可用盘约16 GiB，今天没有重跑构建/产品测试；下一电脑依据根AGENTS及environment现实资源重新准入。Mac若使用仍只限用户明确指定路径隔离范围，不读取其他资料或做系统安装。

**跨电脑入口：** [恢复说明](reproduction/cross-computer-2026-12-25/README.md)，[原 A14 精确 Git bundle](reproduction/cross-computer-2026-12-25/a14-feature-widget-css.bundle)，[候选归档](reproduction/cross-computer-2026-12-25/candidate-patches.zip)，[逐原件内容/基准/依赖索引](reproduction/cross-computer-2026-12-25/candidate-index.json)，[实际29本地分支及有序parents/远端祖先映射](reproduction/cross-computer-2026-12-25/branch-map.tsv)。独立bare恢复已实证 A14 原3提交、原tree完整（唯一prereq57dd，未重写）；100份实际仍需接续的patch/协议/指纹逐byte校验，无选定件缺失，不带源快照、用户数据、凭据、依赖、原始日志或临时build。旧已被合入/替代的A13、A04等patch不重复保存。候选ZIP不允许整体apply，逐票独立核基准与真实行为。若原A14直接远端ref已建立核对SHA/tree后直接fetch，否则按README bundle原样恢复；不可用伪造SHA替代。当前交接以QA `dddf248c6b0f49e29af0f9d894647ee6f8485486` 为底，不用旧分支文档覆盖新交接。

**A04 新实证 #446（替代昨日「待触发」状态）：** 被取消的原候选 v1 [51569180500](https://github.com/NAMEWTA/huhu/actions/runs/51569180500) `996da363c...`：意外同时运行未单独资源准入的Linux vendor；Win前置13.43 GiB过，其 owned-command 初始context还仅允许旧w12 ref，install exit125，build/Chromium/2/24/全Mail/session均未运行；全run实际取消。已修正独有v2 [51570193849](https://github.com/NAMEWTA/huhu/actions/runs/51570193849) `4826027886bee204ea8be8c355621aee7024f9a0` 唯一父原产品 `523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c`（仅3批准CI/guard文件变化）；独有实际Windows [job159386735957](https://github.com/NAMEWTA/huhu/actions/runs/51570193849/job/159386735957) 失败。实际资源准入/依赖/生产build/Chromium通过；两个原始 A04 Windows 定向见证 **2/2通过**；原Mail全Vitest project **24文件通过**；完整 native mail.spec.ts、完整 native session-flush 各实际 exit1 失败，不能用定向、单元或旧源证据冒充。其余4个job均实际skipped。官方脱敏 [artifact17762591325](https://github.com/NAMEWTA/huhu/actions/runs/51570193849/artifacts/17762591325)，65,178 bytes，SHA256 `2238fbd56622f47b875785d4324ccbd8f13ae51da39245b548fe1fddb243cf16`，有效期至2027-01-07 11:08:41 UTC。若未保存到本交接，接收者先官方权限下载、校验SHA、读取 `summary.json` 及case结构结果，列真实失败title/line/count；当前只核实阶段状态，不虚构case细目。禁止重跑已取消旧run假装新证据。原A04/A13产品 scoped 本地237/237与精确523fa build通过仍有效，仅限其源/范围；新完整native失败不签A04或A13。

**A14 本轮实证与下一步：** 原tests-only `505a66b105359571b732d6393ed6c0663eb85713` 实际2/2红（根data-table CSS与Gateway旧入口）；私有6组组件及共享保留源真实ownership5/5。首次全UI249/348，98旧测试仍从已经移除根barrel导入组件，另1是同原未改tokens.css格式换行、不是曲线数值；测试fixture迁真实子入口、PostCSS比较真实语义值 `a14878971a8c81d9dfd2d6ffc8f23842160e6a40`，原断言不删、不改曲线；全UI34文件348/348，Notes image-view21/21（369/369，无未捕获）。真实本地 `pnpm build` 被暂停中断exit130，standalone未启动、新renderer图/新指标/全strict/quality未验。上个已构建 A14 `57dd8ef3ffd29563630a21188aab2163c24ac8d6` raw CSS Desktop227553/Web228998（>120KB）；JS gzip约497/496KB，未完成四真实首用。先在原d788干净检出按项目Node24.24.0/pnpm12.10.1与冻结依赖安装，真实 `pnpm build`、`pnpm --filter @huhu/web run build`、`HUHU_U0_DESKTOP_APP="$PWD/apps/desktop" pnpm e2e tests/e2e/workflows/feature-widgets-css.spec.ts --workers=1`（实际构建图的静态产物测试，不是浏览器首用）。然后 `pnpm typecheck` 含根vendor declarations先决，`pnpm lint`、`pnpm format:check`、`pnpm knip`，按原A14四真实E1及CSS/JS预算再继续下一date-controls候选。严禁降低 E1/E2 或拿旧产物通过替代。

**主线资格：** 39票最终同产品SHA的新终签收仍0；A02–A11的10票旧历史合入/有限历史通过（A04已发现真实回归重开），不能作为新的A24。`main`/`origin/main` 实际仍 `3e0fc410d63664f1816c470ad691428bcbeb3a23`，其 [#440 CI](https://github.com/NAMEWTA/huhu/actions/runs/51491770135) 三平台lint失败、vendor通过；非新候选。A01/W1/W2、A12 E2原p95 25ms/watch50ms仍严重未达（不许减权限扫描/原子性），A14 CSS与E1、A15–A22真实UI/能力契约/安全、B01–B15前置与原票、A23/A24三平台桌面安装器/Linux server同提交与双main推送/反思/清理未完成。无新产品分支足以安全推进 main；本次专用交接分支不是main交付，保留原DAG。先取得 #446真实逐case失败证据、并按原分支推进；共享真实A04/A13 scope可复用且其它旧参与者/全局主进程多窗口真正actuation、native IME、Mac受限IPC仍待验。

### 建议使用的技能与接续提示

先 `dev-handoff` 读本文件与同 Change [program.md](program.md)、[spec.md](spec.md)，核上述远端、原sha、bundle及资源；依 `dev-workflow`/`dev-program` 判断前置，`dev-worktree` 从叶到原直接父做独立真实双亲组合验证，`dev-build`/`dev-verify` 实际原回归与原门禁；冲突用 `dev-merge-conflict`，最终全部达到原终点才 `dev-reflect` 及收尾。不从main重开或拿旧任务回执代替实际条件。可复制提示：

```text
使用 dev-handoff 读取 .agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/handoff.md，核实当前origin真实分支/精确SHA及本Change跨电脑恢复包、#446失败证据、实际资源，优先完成最早原门禁和A14已保全叶。沿原39票/双提交交付与禁止发行归档约束继续，不盲apply候选、不提前main。
```

## 2026-12-24 18:46 UTC+8 · A04 / A13 独立积分树组合、固定 native QA 下一步

**当前实证组合不是 A24 或整批签收。** 39票最终同 SHA 尚无整票签收；A02–A11 10票旧主线历史通过/合入，A04重新打开，其他旧票历史范围仍需最终组合复验。远端 main 仍 `3e0fc410d63664f1816c470ad691428bcbeb3a23`，禁止提前 main、升版/标签/Release/部署/归档。真实新 QA 产品 `523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c`（树 `6c81583d31d20ae5e4d5c449a66f3b06c9e1da12`）含已真核的 A04 原回执、global 先获许可后另一参与者等待时新编辑、确切 Vault scope、picker跨新会话、Home布局迟到和A13异常导航。独立积分树真实27 frozen offline install 2.9s，同卷 hardlink；唯一app-shell测试冲突保双方，不用旧文档覆盖新交接。原9文件237/237无未捕获异常；生产build18s/新exact SHA build-info 523fa、0.0.23不变；新清洁积分strict首败是未生成vendor declarations，依根规则真实3 vendor build:types后原strict三包93s、全lint/format2303/knip真实全过，不放宽。

逐级双亲：`b86983cd3a4995afb356e19c84ccde1690c8c8b9`=d51487d6+d6b8142e，`684dd41d947ceefb0c5e5488801960f2898c2878`=775f1f0b+b86983cd，`c5a28890949248b1041a5c0bfd44ad3568b2f12f` nofile已实际非强推回读 A04 ref，`523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c`=d6b8142e+c5a28890。积分树验证后实际父检出只FF到双亲M，各真实tree相等，各叶最终SHA在QA可达，本地无他人未跟踪/暂存。原A12开发ref最新 `c9ffe5f1b356aa12f2217faf3f8af6a9d6026e96` 已非强推回读，双亲 `7e0c74259ab947be26c8f9ec0767d68527358727`=a7d226c35+bb2b6f086，固定SQL复用原77/77、严格TS，仅定向，不改权限、不实称新的M2通过；尚未进本 A04 scope product。旧A12分支无最新主线evidence路径，正式证据在最新QA原票。见 [A04](../2026-12-22-product-perfection-overhaul/evidences/04-mail-richtext-oversized-and-outbox-recovery.md)、[A12](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md)、[A13](../2026-12-22-product-perfection-overhaul/evidences/13-ws-subscribe-first-and-safe-keepalive.md)。

优先新 `qa/workbench-delivery-a04-native` 仅Windows普通非发行候选，固定 product 523fa320；源/候选严格唯一路径差异（ci.yml和探针脚本），真实资源10/40与3/10/85/90、独有进程/证据，先两条原真实Windows首次失败（原准确title定位新行，仅选2，不冒称24），再原完整24 mail.spec、原全 Mail 24文件项目、原35 session-flush。不重跑旧619源 run、不发布，不跳过真实失败。旧 [51554529426 attempt2](https://github.com/NAMEWTA/huhu/actions/runs/51554529426) Linux45/45、Windows22/24+其它157/157，只旧源；新真实CI未触发时不能号称运行。Dot口径四原Mail网络红与旧源原样4/7复现，保留网络策略；主进程多窗口最终actuation、其它业务current、Mac本机压力/IPC目录、原真实IME、A24三平台安装器仍未验。A12 p95 25ms/watch 50ms仍不满足、A14 raw CSS227553/228998仍大于120KB；其余39整体尚缺。A14追加控件/日期私有样式、A18搜索、A19事件范围、A21时钟与B候选均仅隔离准备时不算实际；继续最早原门禁，不拿CSS推测、静态补丁或跳过原基准作绿。保留三Change与reproduction，未到清理阶段。

## 2026-12-24 18:15 UTC+8 · 独立开发保全、两宿主证据与已知回执/导航首败

**仍未终验，不推 main、不发布。** `main` 与远端主线仍为 `3e0fc410d63664f1816c470ad691428bcbeb3a23`。用户要求完成阶段及时 commit/push；实际非强推并回读的开发检查点：A12 `a7d226c35068e6f9f65b9b18ac5ce2432f98cd53`、A13 `c2e4a1e453fd137892f2e167160de5557a5b322e`、A14 `57dd8ef3ffd29563630a21188aab2163c24ac8d6`、A15 `998c51c56c18e4960feaee4a94ce745e60cafa1c`、整合 `a5722115ee762b86797d0c7b06899a30f1b43e44`、试验 QA 旧 `7eb0d39973a33c21c51992a94bc55fb08242ca95`。这些均保持原完整 Git 父链；末端 `[skip ci]` 是无文件变更保全，不是 CI 通过。最终两次 main 必须以实际合格的普通非发行工作流回读验收，不带该标记，若推送不触发需按 A23 设计正规非发行 dispatch。以下记录覆盖旧“原分支未推进”的陈述。

- 用户明确允许本批 Linux/Windows 普通非发行 CI 临时资源准入。精准源产品 `619869305d915367dc2c1cf361bfcbd86b486d09` 的受控 CI 检查 `da500145eeb7c05d8906be599d4edb7462b99efd` [51554529426](https://github.com/NAMEWTA/huhu/actions/runs/51554529426) attempt 1 Windows GitHub 内部错误、Linux 被取消，不算验收；同一 run 合法失败复试 attempt 2 整体失败。Linux 遵照实际准入、真实 AF_UNIX S1、IPv6 24、public-host 17、knowledge-jobs 3，45/45 无跳过，受控子进程均退出 0。Windows 准入、install/build、Chromium，package 58、operations 98、S1 pipe 1 均通过；原 `mail.spec.ts` 真 22/24，失败 1451（离开时两笔分栏设置写与迟到读取）与 1674（草稿失败保留、重试离开并返回编辑），仍红。只适用于该源候选，不代表最终 A24，Linux 真正非发行 server 包与另一个 A14 源产物也不能混 SHA 作最终证明。Mac 用户限定目录内宿主压力不足，且现有真实 IPC/Keychain 目录边界不获授权；原生安装器三平台仍未验。
- A13 新独立 QA 叶 `fix/a13-navigation-settlement-exception`。旧产品 tests-only `d89711c75` 额外 4/4 失败、3 个未捕获拒绝；页内真实 section 新旧导航竞态 `8bc15a609` 首败 1/1。产品 `d5a482744eba9a9b4831c9d4a56fd7a1d309bbff` 让四槽结算原承诺拒绝同一实际错误、已改变工作台槽位不误回滚、历史 Back 前后与更新的真实模块/section 保留；严格 TS 首败四个闭包 nullable 错误，不放宽类型，复验完整类型、定向 lint、原三个正式文件 66/66，无未捕获异常。双亲 `1fe4e9612fc877a682a97d0c2cc29681260f1a21` = 旧 QA 7eb0d3997 + d5a482744。详见 [A13 原票证据](../2026-12-22-product-perfection-overhaul/evidences/13-ws-subscribe-first-and-safe-keepalive.md)，不是 A13 总票通过，也未在 main。待 A04 真实验证后再作组合和同源真实宿主。
- A04 专有 `fix/a04-mail-lifecycle-guards` 当前 `29c9892498176474e1a00fffa1cb0e8c003a437c`，未合。真实原分栏观察器共享单 query 请求而非伪造两次读，V3 leave 14 个 pane、15 个 store 回归及严格 TS 通过。附件 tests-only `393037ccf` 真 7/16 首败、修复 `b52eb91ac` 同原请求句柄 POST 前登记、撤权立即失效、匹配迟到回执/未知不可重复发送、存储失败零 POST 且只取消未使用申请。附件 16/16、原 Web logout 38/38、严格 Mail 类型通过。V4 增补 8 新例首跑，其中未知结果保留回执再停靠为真实失败，6 例 jsdom Range 缺 `getClientRects`、1 例 discard fixture 超时，不把工具不支持当产品断言；必须修几何/时序 fixture 复现真实红，再独审实际产品。窗口退出不能推断 sessionStorage 跨标签持久，真实 IME 与原两条 Windows 流程仍未复验。
- A14 分支最新保全已记录 source 所属 CSS/真实 Noto fallback 及 Linux 非发行服务端包，真实图 Desktop raw CSS 227553、Web 228998、standalone 228983，低于原 695099/556729 但**未达 120KB**；JS 约 497/496KB gzip（同口径），四条真实首用和激活失败重试尚未执行。优先保留 A14 自己的完整所有权和原型证据，合并时不得丢本主交接。
- A12 原 E2 安全扫描及 watcher 性能红依旧：不得用异步 watcher 作为同步权限/文件身份证明，不得代次缓存未授权路径、更改原阈值/fixture 或暴露部分索引。下一步有限固定 SQL statement 复用、精确原功能复验、合格宿主同原 E2。没有全量同 SHA 合格证据前，A01–A24、B01–B15 仍非整批签收。

## 2026-12-24 17:49 UTC+8 · 用户明确边开发边推送：六个真实开发检查点

以下仅开发接续保全，不是正式 A24 两次 main 推送，也不签任何未验票。用户明确要求每完成实质阶段 commit/push。以下六条均已真实GitHub快进/新建、每个远端 ref 回读与 Git 对象一致；`main` 仍 `3e0fc410d63664f1816c470ad691428bcbeb3a23`，不升版/标签/发布/部署/归档。新 marker 都是原父完全相同的 tree，不撤销/重写任何原开发提交。原普通CI的三平台未全部满足资源门禁，按 [GitHub 官方跳过规则](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/skip-workflow-runs) 暂存零文件 checkpoint `[skip ci]` 避免不合格自动重跑，绝不是验收通过。正式 A23 必须保留实际普通非发布 main 触发（必要时增加 `ci` 的 `workflow_dispatch` 而非发行工作流，确保合格资源与确切SHA），两个正式 main head 不带 skip 标记且必须真实回读主线CI。

| 远端真实分支 | 原终点/直接父 | 原 tree | 实际回读 checkpoint |
| --- | --- | --- | --- |
| `feat/a12-restricted-search-and-read-models` | `89c1078ecdd26f0e6a6192f793779e1827fd7d8b` | `f622d09caccdcff45dad3bd4a682fe46e868b8f1` | [`a7d226c35068e6f9f65b9b18ac5ce2432f98cd53`](https://github.com/NAMEWTA/huhu/commit/a7d226c35068e6f9f65b9b18ac5ce2432f98cd53) |
| `feat/a13-ws-subscribe-first-and-keepalive` | `69052b54cf0422245abba9e10ecc26725d48cc9b` | `53f3642cdacdd42e405c2b15c909f2dcf0d69913` | [`c2e4a1e453fd137892f2e167160de5557a5b322e`](https://github.com/NAMEWTA/huhu/commit/c2e4a1e453fd137892f2e167160de5557a5b322e) |
| `feat/a14-builtin-ui-lazy-boundaries` | `2f2ec31b2c90b0aa04369967636e5d366e5d7eb9` | `fd7a9afc572a45f03e87741b95e499f5686d037a` | [`7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c`](https://github.com/NAMEWTA/huhu/commit/7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c) |
| `feat/a15-theme-scale-foundation` | `ece2a14ff05bf8905341b74a9a8dee31ed9cda29` | `546bc1cd6b5cd302dd605999687a50297e8abe9a` | [`998c51c56c18e4960feaee4a94ce745e60cafa1c`](https://github.com/NAMEWTA/huhu/commit/998c51c56c18e4960feaee4a94ce745e60cafa1c) |
| `feat/workbench-delivery-integration` | `370b74abb13496d584ef74185e9ae34ff833ab19` | `ab5d150c34385d4040c83b829d677f9d309ad748` | [`a5722115ee762b86797d0c7b06899a30f1b43e44`](https://github.com/NAMEWTA/huhu/commit/a5722115ee762b86797d0c7b06899a30f1b43e44) |
| `qa/workbench-delivery-w12` | `09f9e7aa2afe1ec411921e98769e25fe2527b525` | `b11b192bd062f95bda5fb22952830937960d1537` | [`b15b52830b3c2990c585015d5b5b41ccdeb279a0`](https://github.com/NAMEWTA/huhu/commit/b15b52830b3c2990c585015d5b5b41ccdeb279a0) |

本地 QA 双亲回收再次证明：`c202e7aec33f93131f78002a746ce3be5409b91d` 逐个与A12 checkpoint `a7d226c35068e6f9f65b9b18ac5ce2432f98cd53` → `6b1a2af30de8e9795149a57f75134a7ab9ea2942`、再与A13 checkpoint `c2e4a1e453fd137892f2e167160de5557a5b322e` → `09f9e7aa2afe1ec411921e98769e25fe2527b525`，每次实际第一/第二父及不变 tree 核对成立；最终`b15b52830b3c2990c585015d5b5b41ccdeb279a0`零文件父为后者。原admission及受控平台probe远端不重复推。

所有当时20条非main本地ref的实际 terminal SHA 表如下；逐个 `git merge-base --is-ancestor` 相对于实际回读远端checkpoint证实。未新建无意义重复叶ref；父ref中保全叶原SHA，不代替最后 main/origin/main 逐个包含证明。

| 本地终分支 | 精确终提交 | 至少一个已回读远端包含它 |
| --- | --- | --- |
| `feat/a12-restricted-search-and-read-models` | `a7d226c35068e6f9f65b9b18ac5ce2432f98cd53` | [`feat/a12-restricted-search-and-read-models`](https://github.com/NAMEWTA/huhu/tree/a7d226c35068e6f9f65b9b18ac5ce2432f98cd53) |
| `feat/a13-ws-subscribe-first-and-keepalive` | `c2e4a1e453fd137892f2e167160de5557a5b322e` | [`feat/a13-ws-subscribe-first-and-keepalive`](https://github.com/NAMEWTA/huhu/tree/c2e4a1e453fd137892f2e167160de5557a5b322e) |
| `feat/a14-builtin-ui-lazy-boundaries` | `7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c` | [`feat/a14-builtin-ui-lazy-boundaries`](https://github.com/NAMEWTA/huhu/tree/7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c) |
| `feat/a14-renderer-graph-projection` | `47b64390d7c5b4aaad3afaf8fec616e3dfa71112` | [`feat/a14-builtin-ui-lazy-boundaries`](https://github.com/NAMEWTA/huhu/tree/7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c) |
| `feat/a15-theme-scale-foundation` | `998c51c56c18e4960feaee4a94ce745e60cafa1c` | [`feat/a15-theme-scale-foundation`](https://github.com/NAMEWTA/huhu/tree/998c51c56c18e4960feaee4a94ce745e60cafa1c) |
| `feat/workbench-delivery-integration` | `a5722115ee762b86797d0c7b06899a30f1b43e44` | [`feat/workbench-delivery-integration`](https://github.com/NAMEWTA/huhu/tree/a5722115ee762b86797d0c7b06899a30f1b43e44) |
| `fix/a01-build-node-loader` | `6a1da0f20e475923d6009b8cdd14f0eea5719766` | [`feat/a14-builtin-ui-lazy-boundaries`](https://github.com/NAMEWTA/huhu/tree/7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c) |
| `fix/a01-worker-and-editor-evidence` | `cca6d6622de8b5a66d3e59697a574cbac15883c3` | [`feat/a14-builtin-ui-lazy-boundaries`](https://github.com/NAMEWTA/huhu/tree/7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c) |
| `fix/a03-homecli-inspector-gutter` | `231ef63aa28e7a377b6cdc3c8fbe47b79fd80131` | [`feat/a14-builtin-ui-lazy-boundaries`](https://github.com/NAMEWTA/huhu/tree/7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c) |
| `fix/a12-detail-read-model-performance` | `d43f34970a919e8783d44838496359041d2c4551` | [`feat/a12-restricted-search-and-read-models`](https://github.com/NAMEWTA/huhu/tree/a7d226c35068e6f9f65b9b18ac5ce2432f98cd53) |
| `fix/a12-native-search-identity-performance` | `eb633fcb7d9b016c10299bcc2af61bb170e3b838` | [`feat/a12-restricted-search-and-read-models`](https://github.com/NAMEWTA/huhu/tree/a7d226c35068e6f9f65b9b18ac5ce2432f98cd53) |
| `fix/a12-search-partition-scope` | `95ac5873e6c822a204fd2247f8701d99244f8622` | [`feat/a12-restricted-search-and-read-models`](https://github.com/NAMEWTA/huhu/tree/a7d226c35068e6f9f65b9b18ac5ce2432f98cd53) |
| `fix/a12-search-request-syntax` | `4215f2d7d6ce38fbb9fae4d7148be4093b21e60e` | [`feat/a12-restricted-search-and-read-models`](https://github.com/NAMEWTA/huhu/tree/a7d226c35068e6f9f65b9b18ac5ce2432f98cd53) |
| `fix/a12-watch-event-authority` | `c2a118c174735237ec5e846cac308bfbac4d8cdb` | [`feat/a12-restricted-search-and-read-models`](https://github.com/NAMEWTA/huhu/tree/a7d226c35068e6f9f65b9b18ac5ce2432f98cd53) |
| `fix/a12-watch-knowledge-burst-coalescing` | `da0f25eb98fd2a9283998623d91dafe93bb02c51` | [`feat/a12-restricted-search-and-read-models`](https://github.com/NAMEWTA/huhu/tree/a7d226c35068e6f9f65b9b18ac5ce2432f98cd53) |
| `fix/qa-admission-native-read` | `14d49d310826c5b7aa34155bc1f629c53dc06791` | [`feat/a14-builtin-ui-lazy-boundaries`](https://github.com/NAMEWTA/huhu/tree/7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c) |
| `fix/workbench-ci-first-failures` | `5a8ae831066968d70c06845b26f47ea731f22d57` | [`feat/a14-builtin-ui-lazy-boundaries`](https://github.com/NAMEWTA/huhu/tree/7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c) |
| `qa/workbench-delivery-w12` | `b15b52830b3c2990c585015d5b5b41ccdeb279a0` | [`qa/workbench-delivery-w12`](https://github.com/NAMEWTA/huhu/tree/b15b52830b3c2990c585015d5b5b41ccdeb279a0) |
| `qa/workbench-delivery-w12-admission` | `bc47e3e75e3151c6202b4e8a6302146973438254` | [`feat/a14-builtin-ui-lazy-boundaries`](https://github.com/NAMEWTA/huhu/tree/7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c) |
| `qa/workbench-delivery-w12-platform-probes` | `da500145eeb7c05d8906be599d4edb7462b99efd` | [`qa/workbench-delivery-w12`](https://github.com/NAMEWTA/huhu/tree/b15b52830b3c2990c585015d5b5b41ccdeb279a0) |

A14 2f2ec31b2c90b0aa04369967636e5d366e5d7eb9 真实第一批功能专属CSS：`4e19704c7019c60049bcc28659d1fe3188df4684` tests-only旧 global xterm/Review归属真实两项红，另两个新子路径不存在；产品实体122/122，full lint/format/knip，Vite双宿主24s与独立 Web 实际 build/CSS A/B/C=0；实际3套图postcss逐声明验证6个代表selector唯一非required。当前结构 required CSS desktop227553/Web228998/standalone228983 bytes，JS gzip（原Python相同level9）desktop497169/Web496384；已实质减少root依赖，仍不达120KB、真激活与四路实际冷启未验。后续 Notes Retry、真实PTY、Widgets、A15/A16适配和A04前序实际两失败优先；不把静态selector图或CI旧产品当真机整验。

## 2026-12-24 17:41 UTC+8 · 真实 Linux/Windows scoped CI 结果与同产品 Linux 服务包

**仍非批次终验。** 截至本节真实远端 main `3e0fc410d63664f1816c470ad691428bcbeb3a23`、原 A12 `7004475a...` / A13 `c698df8c...` 均原样；无 main 推送、升版、标签/发行、部署或归档。原 QA `4935381...` 已在其直接父线以 `c202e7aec33f93131f78002a746ce3be5409b91d` 保留双亲 `4935381f7104a77d441c9a156b74a4b62b5b6578` 和 `da500145eeb7c05d8906be599d4edb7462b99efd`，真实集合含后者且与产品619的非5个CI路径逐字节无差异。QA修复空检出已实际回收，当前唯一检出A14 `bb32d50a...`，原正式主线不动；CI试合不是最终主线祖先证明。

- [同一 CI run 51554529426/attempt2](https://github.com/NAMEWTA/huhu/actions/runs/51554529426/attempts/2) 真实总体 failure。官方脱敏 ZIP [Linux 17756137865](https://github.com/NAMEWTA/huhu/actions/runs/51554529426/artifacts/17756137865) SHA256 `d31f2c81fde4ac08f7ee55bfa4326514b9120db2887cc3277fa3148532d1f64b`、[Windows 17755896313](https://github.com/NAMEWTA/huhu/actions/runs/51554529426/artifacts/17755896313) `b6864e33e5cb0f4d053bfd8a63a593f1d44090db082346b98b723e9eed7c8fb3` 均官方回读并本机校验完全相同，摘要严格 source619/candidate-da500/run51554529426/attempt2。真实 Windows 起始13.609GiB、Linux14.218GiB，原本批临时 profile全部资源准入且无硬停。Linux安装/四个原文件实际 command0，真实 supervisor child-exit、root exit0/drained=true/reaped 1,2,2,2,10；S1 AF_UNIX 1/1，server IPv6 24/24，public-host 17/17，knowledge-jobs3/3，合45过0失败0跳过。Windows实际 frozen install/build/Chromium install成功、package58/58、operations98/98、S1 named pipe1/1，157过0失败0跳过。原 C12、S1及旧Dot IPv6、engine knowledge jobs宿主缺口仅按这个产品范围通过，后续最终同提交仍复验，不充当全部平台验收。普通verify/vendor明确 skipped。
- Windows 原24条 `mail.spec.ts` 实跑22过2失败0跳过；原历史0/10不当本次结果。真实失败行1451「邮件分栏等待写权限，离开模块等两笔保存且迟到设置读取不覆盖宽度」8881ms；1674「邮件草稿保存失败时保留工作区，重试后可切换并继续编辑原草稿」33809ms。原邮件投递/富文本/授权/附件等22项实际过，两个原E2E失败待复现并保留；public cases只有名称/状态/时长，没有原始断言与敏感数据，不猜根因、不重试原候选、不缩小用例，独立核真实A13/A14保活及mail source守卫、实际修复后复验。CI attempt1的GitHub internal error与此前 a928 guard/path 首败独立保留。
- 同产品 `bb32d50a1805203f33a8d0030ef4813bcecfe270` 与 `529bfd6709ecca3328dff2cfc18eacd821c42628` `git diff --exit-code -- . :exclude .agents` 无产品差异，实际干净正式官方Node24.24.0 Linux/x64、pnpm12.10.1完整 `pnpm build` 24.017s exit0、build-info确切bb32/0.0.23、CSS全部A/B/C=0；原 `pnpm --filter @huhu/server run package:linux` 33.072s exit0（真实 standalone Web build/pnpm deploy42生产依赖/ESBuild/完整archive自验）；64MiB非发布 [本地真实文件名称] `HUHU-0.0.23-server-linux-amd64.tar.gz` SHA256 `71626c47101434ddb5a42dfa5fedb77af2994dc1f5b5f4bd52226ad7b0f76ad2`，实际独立 `node scripts/check-asar-contents.mjs --server <archive>` 回读747个Web文件及必需server runtime完整、全部sha、无桌面owner，真实隔离解包 bundled node v24.24.0 linux x64，直接真实包内 `bin/huhu --version` exit0 `0.0.23`；完整format同提交exit0。实际checksum二次验证后保留原本地非发布archive，回收仅自建解包目录，不触碰原 reproduction。该证据只签A14 server projection子片，尚缺最终三平台安装器、Linux真实服务端旅程/跨Change及A24。没有启动/部署服务或发布包。

## 2026-12-24 17:37 UTC+8 · A14 懒分包、真实平台 CI 首败与复试

**接续点，不是终验。** `main` 与 `origin/main` 仍 `3e0fc410d63664f1816c470ad691428bcbeb3a23`，原 A12/A13 远端分支未覆盖；本次没有 main 推送、升级、标签/发行、预览、部署、归档或清理正式证据。用户已明确选择本批 Linux/Windows 普通 CI 资源临时例外，不扩展至 Mac hosted，不降低原功能/安全/性能/三平台包/同提交最终验收。

- 本地 QA `4935381f7104a77d441c9a156b74a4b62b5b6578` 是 `619869305d915367dc2c1cf361bfcbd86b486d09` 与 `a928b25fec3c32bae2b28f41d817ac585f369864` 的双亲试合；当前 A14 懒分包独立直父基线619，工作分支 `feat/a14-builtin-ui-lazy-boundaries`，不以试合代替 main 祖先证明。原 A12 原叶89c1078，A13 69052b5，独立 A15 主题 ece2a14，均保持原历史；原件累计恢复包版本7精确20 refs/3前置，588个条目校验，SHA-256 `d0f9aa7ce8e7e98b202895e865898e78ffaef361f3ff94d5e619863ca32dc156`，不含认证/真实用户资料。
- A14 按需 primary tests-only `51a82ebac711e84f389d645e7182f4becf4828c3` 10旧静态入口真实失败，`cd9cb7232d9f2d87ea21ef43050f7f1009158004` lazy 主体保留元数据、命令、可见 4 槽、跨源授权意图与编辑者寿命；路径/自动化旧源、迟到 mail/SSH/HomeCLI、plugin异步列表回归逐一红绿。原 ledger-deletion 15个在完全未改的父619同样失败，A13真实四槽保活改变了旧测试卸载前提；`a1b7b47b3040050fdc33abd8bac03876d42f5069` 真实关闭 Ledger tab（不加虚拟时间），`56b48121ad3b1d8a3e637630da4c0cdac759bb72` 健康长期连接 fixture 用实际协议 heartbeat 每15秒，原两个30秒及原重试、授权、回执/失败断言不变，实跑15/15。真实 HTML/CSP不变，桌面专属和未知源不出Web图。
- `270dbeaff3bc762a8435e8b4d140c2737273ca32` UI `terminal`/`theme-catalog` 独立导出与所有实际消费者迁移，移除旧重出口（零兼容）；本地真实20文件319/319，lint首败因本次抽离后旧 ledger badge import 未用，确认实际 badge 已迁贡献后删除；完整 lint/format(2350文件)/knip复验绿、独审APPROVE。正式同SHA `pnpm build` 21.037s 与独立 Web 10.19s、CSS A/B/C=0，build-info 同270/0.0.23。真实静态 required JS gzip desktop567452/Web566739 bytes（目标600KB达），CSS raw363604/365049（目标120KB未达）。同SHA实际四条用户路径字节、真实字体/冷起时间、E1和三平台安装器仍未验，不用静态图代替。
- 独立复审继续发现同源 policy/resync 已挂载 receiver 被旧全局 epoch 永久排除但 EngineSession 同一 key。真实 tests-only `6609b05ad48221e40a1abb9276630951c23a802f` 两项首次失败（合法新path零调用），`6666c52a32b4184da9c288d8d4b0600274400e5c` 区分 same-source 策略清旧intent vs 新身份 bind/release vs engine.closing终点；真实同一Provider listener、重同步、keepalive、旧source、禁止跨授权66+其他20=86/86，原ledger15/15。严格全量 typecheck（270）实际TS2345失败：组件窄props被人为提升ComponentType后 class invariance 无法满足 HomeWidget host contract。使用现有明确 ModuleContribution / HomeWidgetContribution / SettingsPageContribution 类型15包 no-bail 首次仅新 Desktop fixture 的宽 union TS2322 失败，其余项通过；`bccac774c` 精确 DesktopWorkbenchEndpoint 再实跑 workbench-app 45.254s exit0、三文件16/16，独立静态 APPROVE；不使用 cast 或 any。A14原CSS门禁、M2、E1仍不通过。
- 普通 QA 平台实际 [51551752154](https://github.com/NAMEWTA/huhu/actions/runs/51551752154)：真实Windows初始13.4256GiB、Linux14.3283GiB且相关卷均准入。门槛仅本批：真实effective≥10GiB内存+每相关盘≥40GiB；单平台/单任务，低于3GiB连续两采样、盘<10GiB或>85%/inode90%、OOM、未知/采样失败、原超时时间均硬停，不继续其他任务。Windows真实冻结安装、build、Chromium install 已进入 mail-native-a04 时守护本身 ENOENT（Playwright标准 `test-results` 清理了旧守护文件），不签任何mail；Linux install监督124，官方artifact 17753147703 ZIP SHA256 `a2f4e81604c3720e981b3895158e96233a04d4b0d8dbd0a5ca5bd50d0a93fdc6`，有效内存13.504/13.743/14.097GiB、盘85.288→83.944GiB、OOM0，无资源停记录，监督原因未能从旧记录证实，后续4项没有运行。旧普通verify/vendor明确 skip。
- 独立 QA 工作树 `temp/skills-hub/worktree/qa-platform-probe-repair` 仅约0.13GiB增量、无依赖或本地重进程，原主检出唯一重slot。修复 `da500145eeb7c05d8906be599d4edb7462b99efd` 单父a928，累计619产品树仅批准五个CI路径：`RUNNER_TEMP` 每run/attempt专属实际卷、独立raw/public与 Playwright output、先控制停机后记录，Linux `Popen.poll` 真实收父退出码、reap后ECHILD+真实`/proc`祖先 pidfd 再确认，拒残留/不可见，固定监督枚举，不把可能的旧僵尸推断当实证；只允许从619→a928线性QA修复链每commit五路径，实际Git HEAD/SHA一致。独立静态 `node --check`/Python AST、非host context Node1/Python125真实拒绝、其他全部jobs及工作流字段与原一致，特殊job仅full git历史/隔离artifact路径，原native/assertions/资源阈值不变。远端快进a928→da500已真实回读；[51554529426](https://github.com/NAMEWTA/huhu/actions/runs/51554529426) attempt1 已完成 failure，Windows 准入/工具 setup 真实 success 后 job cancelled；官方 check-run failure 注解是 `GitHub Actions has encountered an internal error when running your job.`，Linux job 尚无 steps/annotation，logs HTTP404/artifact空，无后续 ref 竞争或用户取消证据。只重试一次同 run/同SHA failed jobs，attempt2 实际 queued，Windows进入guard / Linux queued，尚未有产品native结果。Windows/Linux后续仅按同产品适用范围复用，Mac hosted原不合格，用户Mac指定目录外真实IPC/Keychain和当前压力不足仍不运行。
- A15 Mono、A16纯CSS分解、A17恢复/managed demo/IPC、A18命令/Island、A19 Inspector/树、A20 terminal/SSH、A21 ledger/mail/plugin receipt、A22 diff/K02已有冻结独立候选，不计实际验收；Noto锁定5.3.2的101 face 已实际原Oracle全覆盖与真实生产图取证，见下节。A02–A11历史原验收只继承原范围，W1/W2以及B01–B15/A23/A24未全验。A12真实同E2当前task p95 2.51ms达、notes5.61ms；watch805.04ms及受限检索各占比超过≤25ms均失败，不能以删真实权限/持久回执做指标。

### A14 字体与公开构建资源（尚未完成四路冷启/真机）

- tests-only `cc87e91dc5df522d844b4f1f8537e9c36d9ec6eb` 旧 Noto eager CSS assertion 首败、compiler不存在，53项其余绿。`52728ba605ac2bc8e727f44094c930a70e78261b` 将原未被 vitest workspace 发现的字体策略测试移动到实际 desktop/test；再次真实未实现红。实现 `529bfd6709ecca3328dff2cfc18eacd821c42628` 同锁 Fontsource 101 faces 根据独立原 CSS每个 Unicode 字符、顺序/URL/字体权重/风格/显示策略验证；实际 4 文件58/58。运行时先真实构造 descriptor 并全组成功才注册，不预载字形；缺 API/描述符/manifest/解码时加载原字体CSS；若CSS自身失败，保正常 Vault 打开及系统 sans-serif、仅固定无敏感告警。真实首构 Vite 在晚阶段去掉仅CSS动态模块的JS，投影严格 lstat ENOENT；新增真实 `noto-fallback.ts` 样式拥有模块并返回真实安装结果，不扩大图白名单/不吞缺资产，复验双宿主21.02s和standalone12s左右 exit0，CSS A/B/C=0。构建时真实字体编译检查完整，Fontsource两族仅WOFF2关闭inline，其余默认不变。
- 实际构建存在最终格式/精确工具入口修订前的 working-source 投影：desktop771/Web771/standalone747，101 Noto外部真实字体均manifest可达，同源fallback 101 faces、raw95718非required。静态 required JS gzip desktop582753/Web582034/standalone573947，CSS raw253038/254483/254468（仍**不达120KB**，对应270结构性实际减110566；综合gzip约净减31KB不是仅延后同字节）。旧固定 E1 数据 Desktop rawCSS695099 / JS gzip2018131，Web556729 / 1362592；与新静态图方法不能直接宣布真实首屏提速。真机四路径网络/第一可用/真实glyph/字形fallback仍未跑。实际 Notes `host-fetch-BOU2jb3a.css` 325006 raw/43206 gzip 是非根静态但 Notes真实依赖的 vendor scope，不能从实际直达预算扣除或猜purge；需要合格原生/浏览器验证及受控上游可达性，无真证据不删vendor。
- lint首次严格指向已不需要的 triple-slash 类型引用与两个startsWith等价规则，修后实际全绿；format定位先前 source-fence return 纯格式；knip报告运行时新原始fallback CSS Fontsource dependency未被发现，登记精确 `src/fonts/noto-fallback.css` 真入口（不忽略依赖），实际knip全绿。实际三直接包（UI/Desktop/Web）严格typecheck 93.065s exit0；Playwright正常任务发现一条，`--list`不是实际浏览器运行。精确提交后同产品构建和实际Linux服务端包待结束后更新。本地系统Node 24.24.0 路径缺原正式 LICENSE；实际从 nodejs.org 官方 v24.24.0 获取对应Linux x64 31MiB archive SHA-256 `e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17` 与官方manifest一致，仅隔离提取原bin/node及LICENSE、真实v24.24.0/linux/x64；原服务器非发行包留待同安全候选本机构建，不改系统/发布。继续真正私有 CSS owner（terminal/review/tree/graph/status）、同组件loader迁移等冻结候选，并保证真实Notes草稿/错误重试/样式恢复与所有视觉路径，不以静态预算替代验收。

## 2026-12-24 16:39 UTC+8 · A12 再优化、真实资源准入、A14 双宿主构建切片

**仍为开发接续点，不是终验。** `main` 与 `origin/main` 仍为 `3e0fc410d63664f1816c470ad691428bcbeb3a23`；远端原 A12 `7004475a1`、A13 `c698df8ca` 未被覆盖。正式两次 main 推送、复盘、清理、审核均未开始。仅临时普通 QA 分支 `qa/workbench-delivery-w12-admission` 推送两个已真实回读的只读资源探针快照；未触发发布、未升版/标签/部署。原 39 票未全通过，以下历史成果仅按实测范围继承。

### 最新 A12/E2（同原基线、同机，不降低门禁）

- 原叶 `78dff74667103cf10e7674f36e5d625e7220d602` 连续五个双亲修复，保留原 `7004475a1` 历史：任务详情 read DTO 严格按实际模型身份，原写入/新鲜读取不缓存；检索原生真实身份核验、请求 partition scope/当前 policy、单请求纯语法去重，无授权或文件内容缓存；Notes 同一 watcher 控制批合并重复工作，不合并外部文件事件或省略授权。
- 试整合 `685cc2254b0962c97857c5f3f0c174ba29fda74e`（保留 15:43 最新主线交接，实际原整条 E2 四重采样）：75 读、255 dispatcher、200 restricted、11 watch 全业务断言通过；2000 外改均真实全回读，无重复/丢失。旧 `tasks.read` p95 477.93ms → 原首败 31.19ms → 2.51ms（目标≤15，当前此项达）；notes 5.61ms。watch 最大 805.04ms，仍远高于 <50ms。受限检索 0/1/10/50/100% 各 p95 53.8–82.54 / 64–113.58 / 126.67–171.44 / 484.4–580.01 / 831.94–1006.49ms，仍劣于原同机旧侧且未达≤25，不能签收 M2。实际原新版 625 物理审计批压缩与 500 逻辑保留逐项核验，未降审计或权限。诊断专用带观测 build 非验收证据：watch 同步 classify 620.33ms（自身26.39）、index.applyChanges 299.88ms、events.publish 317.47ms；真实2000次回放事件及2004次knowledge.snapshot，不能删真实 replay/auth。索引需另证安全持久分段，不能以 fast-return 掩盖不达门。
- A12 事件权限首败 tests-only `60089fd74`（32次 empty full snapshot、publication/pending实时读取32保持）；实现 `c2a118c174735237ec5e846cac308bfbac4d8cdb` 只对精确 owner/session缺省且每事件确认无发布代次、无 pending/roots/grants/保护规则的实时状态早返，已发布/损坏/缺凭据/撤回/普通外部真实文件权限完整保留。`knowledge-authorization`、recall、publication、gate 30/30，restricted/supplement/syntax 25/25，kernel+notes typecheck exit0。事件权限分支已双亲合回原A12 `89c1078ecdd26f0e6a6192f793779e1827fd7d8b`，再入本地 QA `05816d8fcbcba7012a918e154e2ce7210ab07424`。最新事件优化还未同E2重测，不可把上述685的性能当新结果。
- 原 `knowledge-jobs` 2失败在新旧两端同 `NODE_USE_ENV_PROXY=1` 策略真实拒绝，保持原 transport，不用改变代理策略假验。AF_UNIX 真listen EPERM、IPv6真实bind后fetch超时、Chromium下载403依旧，Windows A04 0/10 原生凭据、原四槽/双SSH及安全快返、E1/E3须合格宿主。

### 实际 CI 与用户授权的隔离 Mac

两个普通非发布只读准入运行：[51543396899](https://github.com/NAMEWTA/huhu/actions/runs/51543396899) `cb885b07ce786a125286e9e6d7441433206e92c1` 与 [51545288532](https://github.com/NAMEWTA/huhu/actions/runs/51545288532) `bc47e3e75e3151c6202b4e8a6302146973438254`。三平台资源检查均失败，verify/test-vendor均明确 skipped（无重构建、无发行）；官方 REST 实际日志非估算。第二次修复 Windows 原 `Get-Volume -FilePath` 对 JSON array 类型转换失败，保留精确实际卷路径与顺序核验，Linux 仍拒将可见 cgroup 当完整祖先。第二次实测：Windows 15.995GiB 物理/13.381GiB可用，NTFS 两相关卷 219.712 / 76.628GiB free，0.123% / 70.002% 使用，盘过、20GiB内存不过；Linux 15.614GiB物理/host可用14.276，85.436GiB free、41.145%/6.119% inode，两个可见 memory.max/high 无限但完整 namespace PID1 EACCES，effective未知、不准入；Mac hosted 7GiB物理、free+spec 0.315GiB、44.231GiB free 但86.157%使用（超85%）。本批 Dot 低资源例外和用户指定 Mac 例外不自动扩展给普通 CI；仍待合法宿主资源证实或用户明确例外。修复叶 `14d49d310826c5b7aa34155bc1f629c53dc06791` → admission `bc47e3e75e3151c6202b4e8a6302146973438254` 双亲、再入 QA `46a3daa5291fa6ff50f1932ac253a57ca23ceef4`。远端仅此准入分支，正式两次 main 推送皆未发生。

用户另明确允许其 Mac 指定目录内隔离非发行原生验证/编译（与更早拒绝不同），只在独立项目子目录与专属 HOME/cache/store/TMPDIR/工具/产物内操作。真实 Mac ARM64 16GiB 物理，官方 portable Node24.24.0、pnpm12.10.1，固定685完整 Git history/锁 e1102d...，原 `pnpm install --frozen-lockfile` 27 workspaces 正常供应链及实际生命周期，exit0 6.076s；原 `pnpm build` 完整 CLI/Web/Electron main+preload+renderer/check:ok-css，exit0 12.117s，CSS A/B/C=0，build-info 真正685/0.0.23，Git clean。资源单槽、两次≥70%压力可用及保守reclaim≥5GiB、swapout不增；build运行最低67%、最低5.466GiB、128.210GiB盘、swap增量0。随后官方 Electron 非发行下载预检67–69%未达70，exit70，无子进程，安全暂停该宿主。真正桌面生命周期固定 /tmp/huhu-engine-uid、HC helper /tmp/hc-d-*、长路径fallback，某些 packaged credential 测试真实 HOME/Keychain；这些系统目录不在用户给定边界，不启动、不改路径/模拟规避，须合格隔离宿主。Mac已结束所有任务、完整证据/构建保留；不能把这次早期同SHA编译当 A24最终、E1/U01/A13/DMG/Keychain 真机验收。

### A14 宿主投影可实现切片（整体仍未验收）

- 首败 `257f36312fc1780d56ce0ecf49f19130fbe2239b` 使用真实 Hono route 和普通合成文件：旧首页返回不登记 index，未登记 desktop JS 和旧 index 均200。复验原清单隔离正确。正式宿主 12 文件 130/131，唯一旧 IPv6 实际 host bind 后fetch timeout；不将失败改 skip。
- 真实 `pnpm build` 首次因 Vite/Rolldown 三个真实 NUL 虚拟运行时被 cwd 错标记为 desktop 来源而明确拒绝。仅允许精确三个生成 runtime ID；原独审再次指出缺失、库外、任意虚拟、嵌NUL、跨平台大小写边界，新增真实常规文件和负例首败6过1失 `missing.ts` 被认作来源，最终 canonical realpath+regular root内路径、unknown fail-closed、casefold只比较宿主前缀。独立静态复审 APPROVE。真实正式架构夹具7/7（实际 ASAR 和真实 tar 夹具、负向、共享所有权、无旧文件），`pnpm build` 原生生产投影、`pnpm --filter @huhu/web run build` 独立 Web exit0，全部CSS A/B/C=0。六直接包严格typecheck 150.05s exit0，首次入口索引类型错误已实修；完整 lint、2302文件format、knip exit0，真实 .d.mts sidecar 登记精确入口、未新增 ignore。产品 `6862db9c36ec3b47a1ed6536e101dce9b5e8191d` 提交后原 `pnpm build` 再实跑 21.124s exit0，build-info 完整同 SHA、0.0.23，树干净；原来双宿主投影实际逐SHA文件653/654，共651份/36.826MB合法共享，打包桌面投影仅2个专属文件+manifest。独立Web物理632文件、无任何 desktop/unknown来源；仍未实际制作三个安装器或Linux服务端最终archive。
- 结构性 required 入口 JS gzip约1.412/1.415MB、CSS557/559KB，**超过 A14 目标600/120KB**，实际浏览器四条路径尚未验。这是 A14 host graph 子切片，后续 10插件+系统页懒分包与真实路径预算、E1冷启动/native CSP、A15 Mono/A16 CSS仍必须完成；不可将架构夹具算真机包验收。

## 2026-12-24 15:43 UTC+8 · 试整合门禁、同机性能首败与并行可做切片

**只进行本地开发/定向试验，原39票未全部通过；第一次正式main推送仍未发生。** `main`/`origin/main` 仍 `3e0fc410d63664f1816c470ad691428bcbeb3a23`。A12/A13 原远端引用均未动。继续使用下方本Dot一次性独占低资源预算，原产品质量、安全与验收指标不变。现只有一个检出；执行者隔离源码草稿，无共享重负载或额外 Git worktree。两次产品/复盘主线推送、复盘、临时清理和归档条件尚未开始。

### 本地试整合与同一产品提交证据

试整合 `qa/workbench-delivery-w12` 从整合线 `e000c985a65aa716e15a0f7e84074358197d9247` 建立，各双亲合并如下（非正式整合、未入main；以后按叶→直接父、QA→整合逐级证明终提交祖先关系）：

| 试合并 | 第一父 | 第二父 |
|---|---|---|
| A01 `54a3ed90213eec296be8fda2656f0481c6268d6d` | `e000c985a65aa716e15a0f7e84074358197d9247` | `cca6d6622de8b5a66d3e59697a574cbac15883c3` |
| A12 `25b78a90f22e9ad97331ddd868e555592ae44978` | `54a3ed90213eec296be8fda2656f0481c6268d6d` | `c258ce4d48329fba5a859820fcdf5ae0b1bd6cd3` |
| A13 `2e60d9a287284911a1d8a79b2073083ad482a3bd` | `25b78a90f22e9ad97331ddd868e555592ae44978` | `25ec8e1f2614dae8003ea1c14f20cfa98a10bbd4` |
| A13追加 `e524d4f1f97eba45158765192f891f4efac09b55` | 本地格式修复 `b0008ffead5f8dd9478004976c581423ab34cce8` | `69052b54cf0422245abba9e10ecc26725d48cc9b` |
| U01 `84d403c9a2bbec54db7f2d659a0e8b6a3fc4fb92` | `e524d4f1f97eba45158765192f891f4efac09b55` | `231ef63aa28e7a377b6cdc3c8fbe47b79fd80131` |

组合首败真实复验：A13两原生button采用既有共享控件、logout 38/38；格式仅9处本地源码，不改vendor；原整合 evidence structure 704 pairs、format、knip、vendor字节、build 全过。U01同一client真实EventStream/Provider组件新四例（浏览器/桌面endpoint×真实epoch/policy frame，合成HTTP/WS注入，不伪称OSI网络/原生E2E），正常同epoch重连仍保图谱、旧读不abort，真正来源边界必须关闭清筛选/取消旧读，工作区非图谱选择保持。tests-only `204a188d0dda2e20280dccf0daa3874e5669ef4c` 四例精确在graph未清处失败；独审产品 `ffaf7c75142f4d7bd91a3ea89cc59c4de32d33d2` 后同一组合 `keepalive-business` 66/66、`workbench-motion` 82/82、`commit-graph-selection` 6/6，总154/154。该运行30.02s，最低可用内存7.974GiB/卷16.257GiB。原远端离线占位包含在82例，图谱的特殊gap/closing与324px真实九点仍须直接实证。

**同一 `ffaf7c751` 实际全原始本地门禁**：`pnpm lint` exit0/15.03s、`pnpm format:check` exit0/2285文件/3.00s、`pnpm knip` exit0/9.00s、`pnpm typecheck` 原脚本vendor types+26 workspace、并发1，exit0/678.37s（最低可用5.297GiB）、`node scripts/ok-patches.mjs --check-vendor-directories` exit0/3.04s、`pnpm build` exit0/30.03s（最低6.305GiB、卷16.274GiB），每个桌面CSS chunk A/B/C均0。build-info 版本0.0.23、commit完整ffaf7c751，git干净。Vite静导/动导重复告警保留，属于A14；不是A24全量单测/真实平台/安装器证据。

### A01/A12 E2 同机真实新侧（非终版）

固定同一原旧端 `81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1`、新 QA `ffaf7c751`，11个校准driver文件逐项SHA256完全一致、同机器同资源口径，旧端原始取证未覆盖。6个阶段新侧ID：`qa-index-20261224T074154259Z-05e8cea5` 51过；`qa-dispatcher-20261224T074157229Z-80ab642d` 3过/1失/251未到；`qa-package-20261224T074203467Z-59b7e74f` 准备/导入/取消各1成功（旧同步取消不适用）；`qa-reads-20261224T074212505Z-c1e2dcda` 75过；`qa-restricted-20261224T074224539Z-7eb5b37c` 11过/1失/188未到；`qa-watch-20261224T074233557Z-17bc7a82` 11过，2000真实外改全回读、无丢/重复。原报告与NDJSON保留在原性能驱动运行目录。

两首败均在第3次外部调用 `audit-did-not-advance`：dispatcher 首个hot rare、restricted零可见notes denied第2次。独审核对旧 `GatewayAudit` 500物理/逻辑窗，新A10保持500逻辑、磁盘追加至625再完整原子压缩；旧探针硬要求磁盘=逻辑，仅500→501时首败。此不是当前已证明漏写/安全回归；但余档/撤权未到，禁止记通过。校准方案必须同一新版探针双端复跑，核真实每调用追加一条或仅按明确阈值完整尾窗重写、逻辑精确500、磁盘≤625、顺序/哈希及原权限/结果断言，保留旧/新首败原件。

实际性能仍未达到预定 M2：`notes.read` 热p95旧5.07→新5.48ms，`tasks.read`旧477.93→新31.19ms仍>15；watch单次最长卡顿旧958.39→新1762.54ms（M2<50），新同一合成2k输入全事件1847.78ms/可搜2340.29ms，不能因回读成功计为性能通过。64MiB导入单样本旧156.81→新411.94ms，不据单样本做最终结论，需复验。已优先分派实际索引/watcher热路径定位，不降指标、不丢变更/墓碑或缩小语料。E1/E3、浏览器长文及SFTP仍缺实际宿主，A12未完成。

### 仍可独立推进的候选（未验/未合）

- A14 真实双薄入口/共享投影候选（原base `e524d4f1f`，tests SHA `1f011510…`，产品 `b5239d46…`，独立复审后 correction `9b2569c6…`）。独审阻断原包目录互覆盖、归档路径/类型/链接真值、旧index正式E2E/探针；修正候选隔离服务端Web输出、保原native图请求、严格tar inventory，以真实Vite emitted graph/worker/包检查复验。未实跑、不签A14。主控另独占真实10插件及system按需元数据/模块/设置/卡片/长期连接，保持命令状态及真实流源边界；实际动态源码草稿未提交/未验，不以字面import或手写graph冒充。
- A15 `ece2a14ff` 的主题纯切片已原实跑；新增相邻同选择器重复首败定位：A15 `a862ef619` 去掉旧逗号选择器的 h2 项后把 `.shell-habit-row` 从精确2变3，原checker基线不变。可安全拼接紧邻同层同selector有序声明，无中间规则；需原门禁红绿，不能扩大基线。Mono已有精确锁定/OFL许可真实字体，相关候选仍未验，暂让位A12性能首败。
- A16 仅独立CSS纯分解（A15原base `ece2a14ff`，tests `08320ebe…` / product `62441fcf…`，独立静态批准）：18 shell+22共享叶最大320LF，502+175有序AST、4142逻辑selector和27活重复同源等价、layer guard严守原两入口和vendor/OK；不删任何未经渲染核实的重复/死类，须承接上面的A15重复实际修复。两个既有Homecli/SSH workbench CSS漏标准层首行的header-only候选已独立生成。1920外缘滚动独立真实Playwright候选编写中；所有CSS/build/真实浏览器与分波门禁仍开，不签A16/W3。

目标宿主：Dot 原生AF_UNIX权限、真实IPv6请求超时、官方浏览器CDN403均未解除，不能用静态/组件替代真实E2E。原主线CI `51491770135` 首败，不代表当前候选。真实GH CLI还不可用，普通非发行QA候选只在授权（及真实runner资源合格或用户另行授权本批临时例外）后取证；普通ci没有三桌面安装器/A01全量及真实资源门槛，须补足同SHA非发布验证。严禁发行工作流、标签、版本变更、部署。原 `reproduction/` 保留。


## 2026-12-24 15:16 UTC+8 · 本地可执行门禁持续推进

本机仍采用下方用户一次性授权的低资源准入；所有 Git工作仅此唯一检出。原远端 main/A12/A13 refs 未推送；仅本地新分支及合并关系。**本批未全部完成，不能进入第一次主线推送。**

| 当前本地分支/终点 | 本轮证据与剩余项 |
| --- | --- |
| 整合线 base `235a294ad` | 共享 CI 修正 `5a8ae8310` 已双亲合回 `81c5c1bfe` (parents原main/首败修正)，完整lint/52单测，未合main |
| A01 `cca6d6622` | [原报告](../2026-12-22-product-perfection-overhaul/evidences/01-perf-baselines-e1-e3.md)。旧端固定实跑594成功、同步取消1不适用，原报告/NDJSON可重审，最终同一驱动双侧仍未全验；其实际 build 子修正 `6a1da0f20` 双亲合入 `cca6d6622` (parents `7ca7276ae` / `6a1da0f20`)。首败原pnpm build tsx CLI 非必要 IPC EPERM；独审后复用 repo 已用的 Node --import tsx 同脚本，原完整CLI/Web/Electron/CSS A/B/C全0，30.03s，最低可用内存6.307GiB/盘16.287GiB；技能原verify过。build-info SHA 6a1da0f20，版本0.0.23未变。不是原生运行/三安装器证据 |
| A12 `c258ce4d4` | [原报告](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md)。141/150任务服务红绿及新取消回执、25状态、7native-replies、CLI/HTTP原5秒各过，S4独立8红后四文件179过；矩阵/受限六文件120过；K10/K12十九文件最终374过+15 Windows平台skip（原ops十一wrapper EPERM已换既有真实子进程loader并95过3skip，不降低真实崩溃验证）；C12实际host配置1红→2/2全过。两IPv6实际回环用例仍失败，最小::1真实bind成功但fetch超时；S1真实AF_UNIX listen EPERM（未入业务断言），须合格CI/宿主。vault/kernel/engine最新类型均过，tasks先前类型过。原叶未合入 |
| A13 `25ec8e1f2` | [原报告](../2026-12-22-product-perfection-overhaul/evidences/13-ws-subscribe-first-and-safe-keepalive.md)。保留原39dc祖先，`49eb603a6` 双亲同步主线 A05（parents39dc9531c/3e0fc410d，A05/正式docs与主线字节一致）。完整组合首败精准复现；`56fa793a6` 十生命周期原测试全部红；`291b8c5b8` 独审修复，十场景全绿+关联五文件181/181，`25ec8e1f2` 原dialog this类型修复，三直接包typecheck全绿，web-logout38/38。仍待真实原生四槽/SSH以及原safe-tags快返E2E，未合入 |
| A03/U01 `7c480494e` | 同本机普通目录测试：真实首次图谱在Core迟到时错误闭合，原　`edde9e761` red；轨道组件red=divider，`7c480494e`后真实组件状态回归1/1过，12/44轨道、取消/键盘/浮层/终端节点仍保留；原324px九点需真正E2E，首次图源与真正stream epoch边界仍待 |
| A15 独立候选 `ece2a14ff` | 仅原A03直接依赖的主题/字号纯切片，在前序宿主阻塞时独立推进，无A12/13代码冲突，未正式合入。真实生成器、14红后71绿、appearance-density12/12、UI typecheck过；真实双宿8主题、Mono/A14分包、A17相关布局与分波未验 |

目标宿主缺口：官方Playwright Chromium CDN反复403，系统wrapper指向不存在binary；合成AF_UNIX真listen EPERM，IPv6真bind但fetch超时，不藉IPv4/静态mock代验。CI [51491770135](https://github.com/NAMEWTA/huhu/actions/runs/51491770135) 是原主线lint首败，非当前候选结果。三标准runner确曾实际调度但无实际资源余量记录；本机一次性例外不自动扩展给CI。如后续正式候选通过本机可运行部分，使用非发行合格CI条件逐平台取证，保留实际资源不足/未验；主线第一次推送仍须整批A24和全部Branch条件满足，不触发release/preview/标签/部署。

## 2026-12-24 14:39 UTC+8 · Dot 云端继续（用户授权本批临时资源预算）

暂停后原本地工作区因 Dot 挂载切换不可见。确认新检出为完整历史、最新远端主线 `3e0fc410d63664f1816c470ad691428bcbeb3a23`，两条未合原分支 `7004475a1`、`c698df8ca`；全程不重置、不覆盖原用户文件。旧本地对象不可达，已从原分支及保留差异重建。原产品、验收、两次主线推送及不发布/部署/归档的契约不变。本轮未推任何远端。

用户本轮明确允许临时调整 HUHU 构建资源限制。**仅适用本批 Dot Linux 主机开发，不改根默认规则，也不放宽产品测试、性能口径、平台或正式验收。** 本机实测物理 9.73 GiB、可用约 9 GiB；共享 ext4 19.52 GiB、检出前约 18 GiB 可用；home/tmp 单独 tmpfs 各约4.9 GiB，不用于重缓存。完全单 worktree、Lead 独占单负载槽，验证串行，worker 只在隔离松散副本写候选。实际工作盘统一 repo、pnpm store、Electron、Playwright、工具 cache、TMPDIR、构建输出；hardlink，frozen lock、供应链策略及 normal install scripts 均保留。Node 24.24.0 / pnpm 12.10.1，NODE_OPTIONS=--max-old-space-size=4096，child-concurrency=1，network-concurrency=4；定向单测单 worker，Playwright 单 worker。每次启动内存≥6 GiB、盘≥6 GiB（首次锁定安装≥8 GiB），运行每3s监测，连续两次可用内存<2 GiB或实际盘<3 GiB/利用率>85%/inode>90%即停本任务进程组；单命令30分钟保护，保留首败。实际 cgroup v2 路径未挂载可读，不冒称无限，OOM/进程异常退出记录为失败。不可验证平台交由实际合格非发布 CI；需要额外资源时重新核预算而不是降验收。迁出本 Dot 或本批结束即恢复根默认20/12 GiB、40 GiB保护值。

原 `pnpm install --frozen-lockfile` 全 27 workspace、政策核对 1695 entries、1477 packages，exit 0（150.08s；最低可用内存8.585 GiB、盘16.458 GiB）。短暂 npm tunnel 错误由官方下载重试恢复，无禁用供给链校验。实际完整资源记录留于本批专属运行原件，临时材料完结后清理。安装/验证适用当前主线及两个未合分支（lockfile、package manifests 完全一致）；旧 A01 性能基线的锁文件不同，须按原基线重装并使用同一驱动口径。

首败修正 `5a8ae831066968d70c06845b26f47ea731f22d57`，基线 `3e0fc410d`，独立静态审查无阻断。完整 `pnpm lint` exit 0（15.02s），22 改动文件 format 检查 exit 0；正式单测 mail/draft-attachments 8、mail/accounts 22、desktop/workbench-lingui-filter 2、contracts/knowledge 17、ledger/backup-engine 3，合计52/52。双亲合入整合线 `81c5c1bfef5be5ee6581e85ce1654afe722f0ad8`，第一父原main，第二父首败修正；不代表 main 或 origin/main 已纳入。

A12 继续原分支：ORCA 主线原修正 `cfcd785d1` 的精确 cherry-pick `4fad65b01`。S6/S7 tests-only `fceac77618f4aa43625c187bf94e929791773bca` 17 fail / 5 pass / 119未选；`51aa45b97` 修复后整份 task service.test 141/141 通过。S1/S5 tests-only `ab22a4bf4`：S5 6 fail / 19 pass；实现 `edda71ceb` 后 task-status-changes 25/25 pass。S1 remote-task-dispatch 原/新两版同默认5秒均超时，未证实行为，继续定位。CLI `便捷命令：tasks` 1通过 /17未选（测试体816ms），HTTP `依赖能力并发防环` 1通过 /70未选（615ms），仍用默认5秒，不用30秒诊断替代。独立复审要求明确 Dispatcher 中普通 Error cancellation reason，不从 I/O 文案判断。A12 总票仍未验收、未合入。W1/A01、A13 及后续门禁均未完成。各正式同名报告后续补齐。

2026-12-24 09:54 UTC+8，Windows。**当前仅做云端交接，待用户恢复开发。** 收到 [README 中的提示词](README.md) 后，从 `NAMEWTA/huhu` 最新主线核对 [program.md](program.md)、[spec.md](spec.md) 和原票。两份计划、39 票及 A `32a9bf4d`、B2 `60eba7ee` 已确认，冲突按 A。历史回执里的工具、角色、盘符和槽位仅用于追溯。无需访问原电脑或私人会话。

**最新范围**。先把全部开发分支合回 `main`，验收后推送并核对 CI。再按[收尾步骤](program.md#4-复盘与长期改进)复盘、提升知识、补齐正式证据并清理临时材料。把收尾改动和删除项提交，第二次推送 `main` 并核对远端和 CI。三份 Change 留在原目录待用户审核。不升版、不打标签、不发布 Release、不归档。

## 从云端恢复

在有仓库读取权限的检出根执行。先保留已有改动。浅克隆需先用 `git fetch --unshallow origin` 补全历史。下面的显式 refspec 也适用于只检出默认分支的环境。若远端已推进，按新记录核对，不强推、不重置。

```sh
git status --short --branch
git worktree list --porcelain
git remote
git rev-parse --is-shallow-repository
git ls-remote --heads origin
git fetch --no-tags origin refs/heads/main:refs/remotes/origin/main refs/heads/feat/a12-restricted-search-and-read-models:refs/remotes/origin/feat/a12-restricted-search-and-read-models refs/heads/feat/a13-ws-subscribe-first-and-keepalive:refs/remotes/origin/feat/a13-ws-subscribe-first-and-keepalive
git merge-base --is-ancestor ae7394dfe origin/main
git merge-base --is-ancestor 7004475a1 origin/feat/a12-restricted-search-and-read-models
git merge-base --is-ancestor c698df8ca origin/feat/a13-ws-subscribe-first-and-keepalive
git rev-list --parents -n 1 ae7394dfe
```

1. 三次祖先检查应各返回 0。若远端分支消失或不符，先查是否已合回主线或有新交接。需要创建本地分支时，在新检出中按需逐条执行下面命令。已有同名分支就先比较历史，避免覆盖。整合线旧头是 `ae7394dfe^2`，已在主线历史中，无需单独的远端引用。已有新整合线时使用新头。
2. A12、A13 起点早于主线交接。始终保留最新主线作为文档入口。用原分支和原检查点先复现，按需引入主线已有修正。尤其注意合入主线前后的 ORCA PDF 来源字节校验。每次记录新的父子 SHA，独立复审并通过组合验收后双亲合入整合线，再将新增提交双亲合回 `main`。保留旧合并证据。
3. 在目标主机重新核对根 AGENTS.md、进程、内存、磁盘和并发额度。Node 按 `.node-version`，pnpm 按 `package.json` 的 `packageManager`。在实际验证的检出内按 [CI](../../../../../.github/workflows/ci.yml) 安装依赖，执行 `pnpm install --frozen-lockfile`。构建、验证串行。需要桌面环境时按宿主隔离要求运行。推送和读取 CI 前核对权限。

```sh
git branch --track feat/a12-restricted-search-and-read-models origin/feat/a12-restricted-search-and-read-models
git branch --track feat/a13-ws-subscribe-first-and-keepalive origin/feat/a13-ws-subscribe-first-and-keepalive
git branch feat/workbench-delivery-integration ae7394dfe7c4cb29b522cbe0c2bb17a5258c9c42^2
```

## 远端检查点与 CI

2026-12-24 回读。下列三次检查针对 12 月 23 日的提交。恢复时再查最新运行。先读各失败步骤日志，分别复现，不把未运行的后续步骤计为通过。

| 提交 | GitHub Actions | 失败步骤 |
| --- | --- | --- |
| 主线 `2a7cf2a86` | [51268729731](https://github.com/NAMEWTA/huhu/actions/runs/51268729731) | Ubuntu、macOS、Windows 的 `pnpm lint` 均失败。`test-vendor` 通过 |
| A12 `7004475a1` | [51268721648](https://github.com/NAMEWTA/huhu/actions/runs/51268721648) | 三平台 lint 失败，另有 `node scripts/ok-patches.mjs --check-vendor-directories` 失败 |
| A13 `c698df8ca` | [51268720217](https://github.com/NAMEWTA/huhu/actions/runs/51268720217) | 同样四个步骤失败，具体根因待比对 |
## 本次保存了什么

- `main` 合并提交 `ae7394dfe7c4cb29b522cbe0c2bb17a5258c9c42`。第一父 `c2de4bee75eafd69dde3a56063a4e873c59c74a1` 含原有协作和暂停回执，第二父 `6d068a5d125496d9f825d94c701a92403e228724` 是 `feat/workbench-delivery-integration` 的本阶段提交。无冲突，树 `ac5d7d037530dc33cc85a2cf456666bb17bc6358`。用 `git diff --exit-code 48f850cd4 ae7394dfe -- . ':(exclude).agents'` 确认产品与最近整合验证相同。本交接只改开发记录。
- [分支台账](program.md#本批分支与工作树台账)保留 10 条子分支和整合线逐级双亲合并的完整 SHA。已合分支随主线保存，未合的两条另推同名远端分支。推送前远端主线 `a00bde66f9691d69227522265ed4734abd863f3b`。恢复时核对下方提交是否仍可从远端到达，不能把已合的整合线旧提交当成后续新提交的合入证据。
- 本次无产品版本变更、发行标签、草稿或归档。预检时最新正式版 `v0.0.23` 指向 `81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1`。原发布计划已取消。历史预检见[发布记录](../../../ops/runs/2026-12-23-huhu-workbench-release/run.md)及[暂停步骤](../../../ops/runs/2026-12-23-huhu-workbench-release/steps/002-pause.md)。检查点的常规 CI 不算候选终验。

## 39 票与下一步

| 原票 | 暂停时的进度 | 恢复条件 |
| --- | --- | --- |
| [A01](../2026-12-22-product-perfection-overhaul/evidences/01-perf-baselines-e1-e3.md) | 2/4。校准旧侧 `a12-old-cal1` 后任务单读 30/30，旧探针 0/30 不可比 | 补齐 E1/E2，包括 Web Notes worker 响应字节和长文打开超时。主检出已变更，旧侧必须用原提交、原构建与同一探针。未得出提速结论 |
| A02–A11 共 10 票 | 各票勾选项已完成，均已入主线。含来源文件恢复、档案引用、MCP 停用与 A05 修正 | [逐票证据](../2026-12-22-product-perfection-overhaul/evidences/)。W1 以下缺口仍开，尚未全量验收 |
| [A12](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md) | 0/4。`feat/a12-restricted-search-and-read-models`，`7004475a1321d7a0e2d7995918c49f365c9dc916` | 先处理下述 S6/S7，复核 S1、S4、S5 及原票全部门禁 |
| [A13](../2026-12-22-product-perfection-overhaul/evidences/13-ws-subscribe-first-and-safe-keepalive.md#试合并与暂停) | 分支 3/3，组合失败后重开第二项。`feat/a13-ws-subscribe-first-and-keepalive`，`c698df8ca646542d6def1300505802f6c1b8316b` | 修复并复验 A05 快返，重新做独立复审和组合验收 |
| A14–A22 共 9 票、B01–B15 共 15 票、A23–A24 共 2 票 | 26 票均未启动 | 按原分波顺序推进。全量套件、真实界面、同口径性能、跨 Change 和主线交付均待做 |

### 先查 A12

1. 读 [t1hp/report07](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1hp/report07.md) 和升级诊断 [t1ht/report01](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1ht/report01.md)。四条静态反例未实跑。优先用测试库复现删除后同 ID 文件回到原路径被误改，逐字节核实新文件和原回执。再查证明消费后恢复依赖、字段无效但同 ID 带边的文件、分类内重现同 ID 成员。
2. [S4 原目录恢复](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gw/report07.md) 92 过，平台跳过 4，筛除 32，需独立复审。[S1 远端确认](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1hp/report05.md) 和 [S5 提前完成](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1hp/report06.md) 必须用原意图核实，不能换键重发。t1gw/task08、09 仅为未派发草案。CLI、HTTP 两项 5 秒超时，放宽至 30 秒只用于诊断，须回到默认门禁。

### A13 与 W1

- [A05](../2026-12-22-product-perfection-overhaul/evidences/05-safe-master-pw-gc-and-legacy-removal.md) 在 `48f850cd4` 上单测 92/92、构建 CSS A/B/C 均 0、独立桌面 E2E 13/13。A13 分支定向单测 48/48。两者试合后，真实四槽与双终端仍过，`safe-tags.spec.ts:1010` 快返锁事件连续两次未恢复锁页。试合并已撤回。云端按 [A13 证据](../2026-12-22-product-perfection-overhaul/evidences/13-ws-subscribe-first-and-safe-keepalive.md#试合并与暂停) 重跑并重新采集 trace，核对重挂与锁状态的关系。重建后复跑两组，不降低断言。
- [U01](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1hk/report05.md) 工作区图 4/5。324px 宽度下行左侧 3/9 点命中分隔条，首次打开返回工作区的原因待查。[邮件](../2026-12-22-product-perfection-overhaul/evidences/04-mail-richtext-oversized-and-outbox-recovery.md) Windows 0/10，隔离标记新建失败 code 8，需干净 Windows 环境复验，勿动用户凭据。Linux 主机 ubuntu26 不可达，待恢复或由 CI 取证。

## 资料与本机清理

- **仅供开发和验收期间接续。** 整批开发、验收和复盘取证完成后，删除整个 `reproduction/` 目录及同类临时材料，更新本段和所有相关引用，纳入第二次主线推送。当前[复现材料](reproduction/README.md)包括 A01 校准探针、A12 旧侧统计、U01 和 A13 的诊断源码。测试日志、运行原件、真实资料、凭据、依赖、构建与个人会话索引未上传。原始日志路径只用于本机追溯。换机后须用同一环境和探针重采两侧，不能跨主机直接比较耗时。
- 历史试合并和分支顺序见[分支台账](program.md#本批分支与工作树台账)。按每行合并 SHA 执行 `git rev-list --parents -n 1 <合并SHA>`，检查第二父与登记终提交相同，再分别核对终提交是否为 `main` 及刷新后的 `origin/main` 的祖先。已合分支无需在新机器逐一建分支。
- 本机原 `temp/skills-hub/worktree/` 下三个槽位为历史检出，没有新改动，分支提交均可从远端恢复。回收临时检出后从上面的远端引用接续，不复用旧构建。本批本机工作会话已退出，未向云端预留资源。此前审批未准删除的合成测试目录 `baselines/calibrated/e13/scratch/case-9GCjOA` 约 271 KB，保留在原机。旧邮件任务的 stash 另行保留，不属于本批。

## 建议使用的技能

按 `dev-workflow`、`dev-program` 核对原票及依赖。处理现有失败时先用 `dev-debug`，再按 `dev-build` 实施。用 `dev-review` 做独立审查，`dev-worktree` 核对合并关系，`dev-verify` 验收。仓库入口在 `.agents/skills/<名称>/SKILL.md`。

### 联合普通路径 Linux #483（冻结 f542d45a；不是 A24）

[官方运行](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)已终止为失败。[原始回执及逐组清单](evidence/linux-483/receipt.json)记录 22 个 Vitest 组完整命名清单 145 项，其中 142 通过、3 失败，所选用例 0 跳过、0 未处理异常；单独 Node 清单 52/52。三个真实失败位于 ImageView、看板草案及显示规则服务。两次原构建以及 lint/类型/格式均非零；因此 16 个浏览器阶段内的 17 项真实宿主见证全部未执行，不能算通过。被刻意排除的其他用例不计入分母。产品原始双父、17 个来源祖先和正常规则均未调整。下一门是根因复现与修复后同源实跑；不是全票签收或发版许可。
