# 04 · Windows 联合验收与合入核对

[条件](../tasks/04-acceptance.md) · [执行协议](../validation.md) · [分阶段记录](../program.md) · [本次组合结论](../evidence.md)

## 候选与工作范围

- 首轮实测产品 `7ea92b923acc4dd895a240937350f053749bccd3`，树 `a089e5a6c92cab682e0dbe4bbb97db39155904b6`，版本 0.0.5。从主线原值 0.0.4 增加一次补丁号，35 项同步见 7350e4b34。首轮标签由报告提交承载。后续修复和最终标签见[发行复验](#发行复验)。Windows 11 Pro 10.0.26300 x64，Node 24.21.0、pnpm 12.10.1、Electron 44.9.1、Playwright 1.65.0、Core 0.1.23。平台取证只限 Windows。
- 原件根 `temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/`。下文使用相对目录。freeze-7ea92b923 的 profile、browsers、checksums 与 01-version/head 可复查冻结身份。首次 fetch 的 TLS 连接失败，后用 HTTP/1.1 重读成功。产品文件重建后核对 out/build-info.json，包内 engine.js SHA-256 为 `0557d3100ba398b6dbd3614ca09aef677bba7f07abfc295e71fa611cd4e4f611`。
- 由 [Herdr 团队](../../../../../context/team/huhu-development-gpt.md)协调。Windows [派遣清单](../../../../../../tools/herdr-core/2026-12-14-alignment-win/manifest.tsv) 首轮 27 条交付与追加顾问 1 条已收回。Lead 负责公共验证与合入。实施与独立复核分别留原件。前端依据 Modern Web Guidance 的 search 与 retrieve 核对布局、键盘、触控、动效与性能。执行范围、凭据和设备限制见下。

## 成员与接缝

| 交付 | 回查 |
| --- | --- |
| [V 3 票](../../process_2026-12-13-seven-integrated-verification/evidence.md) | 原失败、复现、修复、同窗耗时、首次列表与工作区代次分开。Windows 成品本次连接路径有结果，原 AppImage 未在 Windows 运行。 |
| [P 9 票](../../refactor_2026-12-08-whole-system-performance/evidence.md) | 按原协议分列保留、撤回和未证实收益。混合校准 9 次业务结果正确、0 次按期，无法给出容量 G，长时和升压未执行。 |
| [W 9 票](../../feature_2026-12-12-markdown-wiki-memory/evidence.md) | 按 S8 A–H 合查授权、增量、遗忘、归档时钟和分发。以 [01](01-knowledge.md) 的混合导出、来源及撤权补验为准。 |
| [U 17 票](../../feature_2026-12-12-workbench-ui-ux/evidence.md) | U17 的 23 组、276 入口与 432 次同环境取证。脱敏及模拟数据单列。按 [02](02-workbench.md) 的跨端重试、焦点及档案落盘和 [03](03-sessions.md) 的多窗格回接、SSH 与 Git 往返核实。 |

## 结果如何合并

首轮未覆盖的用例及后续修改按影响补验。同批原件保留首败和未执行项，不能把分段结果计为同一 SHA 的单次全绿。

| 范围 | 结果与原件 |
| --- | --- |
| 版本、结构、格式、lint、knip、类型 | freeze-7ea92b923/01–06 逐项退出 0。4c1f06286 的类型检查在公共终端控制处报告 TS2345，合并两处同样的空 ID 守卫到调用前，保持异常及输入权检查顺序。定向 16 过、1 跳，模块类型检查通过，再跑全仓。 |
| 领域 | freeze-f2a8496e3/07-domains，真实 SQLite 按领域记录核验状态与转换。后续变更未替换领域模型，涉及的动作另查定向用例。 |
| 单测与 vendor | Node 83 项通过。Vitest 首轮 IPC 中断后按收集文件续跑，按各文件完整结果合并。见 [V03](../../process_2026-12-13-seven-integrated-verification/evidences/03-acceptance.md)、[140 条条件跳过](../source/windows-unit-skips.tsv)。vendor 独立配置首轮并发超上限，已改为至多 3，采用 freeze-f1f70fe92/09-vendor 的 526 文件，9,148 过、4 跳。 |
| 构建与 E2E | 10-build、11-list 成功。193 文件、1,438 项，无条目流失。freeze-f1f70fe92/11-all-e2e 首轮 641 过、182 失败、615 跳过，其中 3 项收尾异常单独核实。见[逐项去向](../source/windows-e2e.tsv)。原生无法写系统凭据，测试副本仅使用临时库与自有模拟数据。不含用户资料。 |
| 专项 | 11-ctl 的 PowerShell 接回、中断、确认终止通过。23-motion、24-motion-extra 11/11，25-p06 回环双端 2/2，26-shots 3/3。另有 [U17](../../feature_2026-12-12-workbench-ui-ux/evidences/17-integration.md)、大库、三种笔记、历史和本地邮件样本。用户要求后台运行后，使用独立 Windows 桌面并校验名称，未切换交互桌面。walk9-ssh 因切换运行环境中止，后在新桌面复跑，不计为首次成功。 |
| Windows 包 | [W02](../../feature_2026-12-12-markdown-wiki-memory/evidences/02-distribution.md)记录 12-notices、13-package-ext、14-checksum、14-audit-files、14-cache 与 14-cache-compare。15-packaged 4 过、1 受凭据阻塞、1 仅 Linux。15-one-time-workspace 在同包通过。未安装到用户系统，未签名。 |

[独立审查](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1fq/report01.md) 对规格和规范提出的自然滚动、巨型目录两项由 c1732515f 的 11-hc 与 17-huge 在提交后复验。Lead 核对其后测试改动和终端入口差异，无新增产品能力、权限或兼容路径。[性能复算](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dn/report01.md)保留容量缺口。系统凭据写入、Linux 特定服务、XDG 回收站、原生 IBus、实机触控、多机和外部账号相关项没有据此签收。

## 合入与回收

[开工引用](../source/windows-start.tsv)、[旧分支核对](../source/windows-legacy.tsv)、[49 项归并记录](../source/windows-merged-legacy.tsv) 与 [冻结清单](../source/windows-candidate.tsv) 保留完整 SHA。各层合并与按原提交确认已包含的经过见 [编排时间线](../program.md)。冻结核对 67 个本地引用、4 个远端引用及 4 个工作树 HEAD，75 项均为产品候选祖先。

2026-12-15 11:28 正常推送 main。核对 origin/main 等于产品 SHA 后，保全并核对 136 份样本，逐个回收 alignment-legacy、alignment-ui、alignment-wiki，无强制删除。9 份临时测试副本按 junction 目标逐个检查后清理。原有 stash 和历史标签保留。重读两端引用，对每个分支核对未偏离冻结记录、已在远端 main 中，远端按原 SHA 校验删除 3 个分支，本地 branch -d 删除 66 个。原件 close-branches-verify.txt、close-branches-remote.txt、close-branches-local.txt 与 protected-wt-samples.tsv。

11:37 再次 fetch、列 worktree、for-each-ref、ls-remote，只余主检出和同一 main。可用内存约 35.43 GiB，D 盘余 239.92 GiB，NTFS 无单独 inode 配额读数。任务缓存与临时目录在 D 盘。无本次 worker、Electron、浏览器或开发服务残留。非本次会话未动。交付只补开发报告和索引。报告提交本身以 main 与 v0.0.5 解引用回读，避免在文内写入自引用提交值。

### 首次推送后的 CI 复查

首轮报告和当时的 v0.0.5 标签指向 50250d0d5cdd73f26c210d4010788dd684f6511f，与 7ea92b923 的差异仅在开发资料。发行工作流 49456646742 的 Windows 和 macOS 各通过 5 项打包测试、1 跳过，包含本机无法验证的 SSH 存储与工作区。两轮一般 CI 的 Windows 单测分别在作业 152243287874、152243229246 报告临时目录路径不符和 ERR_IPC_CHANNEL_CLOSED。当时保留标签，2c42d046a 调整 CI 环境和验收记录。Windows 使用真实 RUNNER_TEMP 子目录，最多两个单测 worker，按本机单 worker 全量 E2E 耗时给总任务预留时间。ci-50250d0d5 的 workflow 解析、tasks 66 项、mcp 26 项均通过。未据此推断 IPC 的唯一原因。最终同步以 main 回读为准。

### 发行复验

[首轮发行](https://github.com/NAMEWTA/huhu/actions/runs/49456646742)在 Ubuntu 单测失败，未发布。用户确认后，先核对远端原标签对象 fe26723116d520a41d68781683cce6f1c58145ff 和未发布状态，再只对 v0.0.5 使用旧值租约。新标签对象 0ddcb3094dd957feee454f7905c8eb21f71abd5a，实测发行提交 `552bd37220dbbd373c02cf208209bc0f4d5f19fb`。原提交 50250d0d5 仍为 main 祖先。未改动其他标签，未强推 main。

- 7ea92b923 后仅三个产品文件变化。VaultWatcher 在 Linux 新子目录重订阅后补通知。Notes 在同一批目录提示中核查受管知识文档。KnowledgeCatalog 在这一轮只核对文档。受影响的是新建后即时外删的收敛、词法查询背景计数和打包内容。原样式、动效、任务和终端产品未改动，沿用相应专项及全套清单。补测见 [W03](../../feature_2026-12-12-markdown-wiki-memory/evidences/03-wiki-pages.md)、[W09](../../feature_2026-12-12-markdown-wiki-memory/evidences/09-lexical-reuse.md) 及 [W02](../../feature_2026-12-12-markdown-wiki-memory/evidences/02-distribution.md)。
- ci-2c42d046a 的 plans 2、cutover 1、ledger 19 通过。固定提示词测试使用引擎已有的临时 CLI，异步派遣和账本切换等待结果。ci-2e8dad771 的 readonly 2 项验证启动之外无连接，endpoint 首轮 2 条超过 5 秒且清理遇到占用，按多次启动的实际耗时改为 30 秒上限，endpoint-all 4/4。自动审批拒绝递归清理三个残留测试目录，在 D:/huhu-win-1214-1bcfae9/huhu/ 下保留 huhu-endpoint-CPkS2B、huhu-endpoint-LANaet、huhu-endpoint-yCQCfv，共 676,463 字节，均为本轮临时库。macOS 一般 CI 使用短物理临时目录，Windows 本机不模拟异平台。
- freeze-2e8dad771 与 freeze-552bd3722 的 01–06、10、11-wiki 均通过。前者另有 11-list 1,438 项与 wiki、watcher 全文件。后者 13-package、14-checksum、14-audit-files 通过。15-packaged 仍有一条本机受保护存储失败，15-one-time-workspace 通过。完整覆盖边界见 [V03](../../process_2026-12-13-seven-integrated-verification/evidences/03-acceptance.md)。
- 一般 CI 152269683407 在 39 份单测文件后报告 ERR_IPC_CHANNEL_CLOSED。9f9164945 将 Windows 一般 CI 单测改为单 worker。ci-552bd3722 解析工作流并实跑入口，脚本 83、server 22 通过。6e2ff52e7 只隔离 W09 计数用例的后台监听。两处均不改变发行包，未据此认定整套 CI 已通过。

[发行流程 49464584583](https://github.com/NAMEWTA/huhu/actions/runs/49464584583) 的三个桌面作业、Linux Server 及草稿作业全部通过。Windows 和 macOS 各 5 过 1 跳过。Linux 发行单测 4,453 过 45 跳过，后续打包、冒烟与打包后测试成功。2026-12-15 13:05 台北时间发布 [HUHU v0.0.5](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.5)，回读为最新正式版。发布前后按 GitHub 附件摘要比对 [SHA256SUMS.txt](https://github.com/NAMEWTA/huhu/releases/download/v0.0.5/SHA256SUMS.txt)，五个制品均相符。Windows x64 发布包摘要为 `267a14f5b4c4fb542ec160beb8638cb6a95c630dcea1aceb38c5f60ac9b34498`。原件 release-552bd3722。一般 CI 与发行流程分别计数，后续状态以对应 main 提交的 Actions 为准。

### v0.0.6 发布前补验 · 2026-12-15

在 main 的 fa9c20f65 上统一补齐 [P7 混合输入与页面几何](../../feature_2026-12-12-workbench-ui-ux/evidences/17-integration.md) 和 [Wiki 删除](../../feature_2026-12-12-markdown-wiki-memory/evidences/03-wiki-pages.md)，版本从 0.0.5 同步到 0.0.6。沿用上文未受影响的验收记录及未运行项，未重新计入本次通过数。

本机 Windows 隔离桌面下串行执行。版本、票据与证据结构、格式、lint、knip 通过。单删修复后 Notes 类型检查、桌面构建和 3 个 E2E 通过，覆盖空库取消自定义、任务快速收集与完成历史、触屏短屏返回。批量删除补丁之后再次通过 Notes 类型检查和 lint。原件在 Windows 原件根下 v006。附加领域形式检查 07-domains 主动停止，未出结论。本轮本机未重跑全仓类型检查、全量单测、全量 E2E 或打包。发行结果单列。

### v0.0.6 正式发布

产品提交 `a71a44c9fab97b7bb06b76d0c54649ba4cf94772`。Windows 补跑领域形式检查通过，原件 domains-v006。[发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/49476591265) 的 Linux 单测 4,456 过、45 跳过。三个桌面包内子集各 5 过、1 跳过，Linux Server 解包验证成功。macOS 首轮自动化派遣超时，原提交复验 12.5 秒通过，未确认首轮根因。台北时间 2026-12-15 14:45:47 发布 [HUHU v0.0.6](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.6)，回读为最新正式版。发布前后清单与五个附件的 GitHub SHA-256 均一致。[Windows x64](https://github.com/NAMEWTA/huhu/releases/download/v0.0.6/HUHU-0.0.6-win32-x64.exe) 为 `1c7808a2fc53373c0d4a6c61ddb6d656cac66f4b603b7e1eb2bf160d14d75a25`。

[发布记录](../../../../../../ops/runs/2026-12-15-huhu-v0.0.6/summary.md) · [复盘](../retrospective.md)。普通 CI 另计，其中账本测试的等待修正随收尾提交同步，未改发行程序。
