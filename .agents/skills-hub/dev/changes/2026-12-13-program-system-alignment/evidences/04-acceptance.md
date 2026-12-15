# 04 · Windows 联合验收与合入核对

[条件](../tasks/04-acceptance.md) · [执行协议](../validation.md) · [分阶段记录](../program.md) · [本次组合结论](../evidence.md)

## 候选与工作范围

- 实测产品 `7ea92b923acc4dd895a240937350f053749bccd3`，树 `a089e5a6c92cab682e0dbe4bbb97db39155904b6`，版本 0.0.5。从主线原值 0.0.4 增加一次补丁号，35 项同步见 7350e4b34。发行标签由报告提交承载，以 Git 对比确认报告未改动产品。Windows 11 Pro 10.0.26300 x64，Node 24.21.0、pnpm 12.10.1、Electron 44.9.1、Playwright 1.65.0、Core 0.1.23。平台取证只限 Windows。
- 原件根 `temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/`。下文使用相对目录。freeze-7ea92b923 的 profile、browsers、checksums 与 01-version/head 可复查冻结身份。首次 fetch 的 TLS 连接失败，后用 HTTP/1.1 重读成功。产品文件重建后核对 out/build-info.json，包内 engine.js SHA-256 为 `0557d3100ba398b6dbd3614ca09aef677bba7f07abfc295e71fa611cd4e4f611`。
- 由 [Herdr 团队](../../../context/team/huhu-development-gpt.md)协调。Windows [派遣清单](../../../../tools/herdr-core/2026-12-14-alignment-win/manifest.tsv) 27 条交付已收回。Lead 负责公共验证与合入。实施与独立复核分别留原件。前端依据 Modern Web Guidance 的 search 与 retrieve 核对布局、键盘、触控、动效与性能。执行范围、凭据和设备限制见下。

## 成员与接缝

| 交付 | 回查 |
| --- | --- |
| [V 3 票](../../2026-12-13-seven-integrated-verification/evidence.md) | 原失败、复现、修复、同窗耗时、首次列表与工作区代次分开。Windows 成品本次连接路径有结果，原 AppImage 未在 Windows 运行。 |
| [P 9 票](../../2026-12-08-whole-system-performance/evidence.md) | 按原协议分列保留、撤回和未证实收益。混合校准 9 次业务结果正确、0 次按期，无法给出容量 G，长时和升压未执行。 |
| [W 9 票](../../2026-12-12-markdown-wiki-memory/evidence.md) | 按 S8 A–H 合查授权、增量、遗忘、归档时钟和分发。以 [01](01-knowledge.md) 的混合导出、来源及撤权补验为准。 |
| [U 17 票](../../2026-12-12-workbench-ui-ux/evidence.md) | U17 的 23 组、276 入口与 432 次同环境取证。脱敏及模拟数据单列。按 [02](02-workbench.md) 的跨端重试、焦点及档案落盘和 [03](03-sessions.md) 的多窗格回接、SSH 与 Git 往返核实。 |

## 结果如何合并

首轮未覆盖的用例及后续修改按影响补验。同批原件保留首败和未执行项，不能把分段结果计为同一 SHA 的单次全绿。

| 范围 | 结果与原件 |
| --- | --- |
| 版本、结构、格式、lint、knip、类型 | freeze-7ea92b923/01–06 逐项退出 0。4c1f06286 的类型检查在公共终端控制处报告 TS2345，合并两处同样的空 ID 守卫到调用前，保持异常及输入权检查顺序。定向 16 过、1 跳，模块类型检查通过，再跑全仓。 |
| 领域 | freeze-f2a8496e3/07-domains，真实 SQLite 按领域记录核验状态与转换。后续变更未替换领域模型，涉及的动作另查定向用例。 |
| 单测与 vendor | Node 83 项通过。Vitest 首轮 IPC 中断后按收集文件续跑，按各文件完整结果合并。见 [V03](../../2026-12-13-seven-integrated-verification/evidences/03-acceptance.md)、[140 条条件跳过](../source/windows-unit-skips.tsv)。vendor 独立配置首轮并发超上限，已改为至多 3，采用 freeze-f1f70fe92/09-vendor 的 526 文件，9,148 过、4 跳。 |
| 构建与 E2E | 10-build、11-list 成功。193 文件、1,438 项，无条目流失。freeze-f1f70fe92/11-all-e2e 首轮 641 过、182 失败、615 跳过，其中 3 项收尾异常单独核实。见[逐项去向](../source/windows-e2e.tsv)。原生无法写系统凭据，测试副本仅使用临时库与自有模拟数据。不含用户资料。 |
| 专项 | 11-ctl 的 PowerShell 接回、中断、确认终止通过。23-motion、24-motion-extra 11/11，25-p06 回环双端 2/2，26-shots 3/3。另有 [U17](../../2026-12-12-workbench-ui-ux/evidences/17-integration.md)、大库、三种笔记、历史和本地邮件样本。用户要求后台运行后，使用独立 Windows 桌面并校验名称，未切换交互桌面。walk9-ssh 因切换运行环境中止，后在新桌面复跑，不计为首次成功。 |
| Windows 包 | [W02](../../2026-12-12-markdown-wiki-memory/evidences/02-distribution.md)记录 12-notices、13-package-ext、14-checksum、14-audit-files、14-cache 与 14-cache-compare。15-packaged 4 过、1 受凭据阻塞、1 仅 Linux。15-one-time-workspace 在同包通过。未安装到用户系统，未签名。 |

[独立审查](../../../../tools/herdr-core/2026-12-14-alignment-win/t1fq/report01.md) 对规格和规范提出的自然滚动、巨型目录两项由 c1732515f 的 11-hc 与 17-huge 在提交后复验。Lead 核对其后测试改动和终端入口差异，无新增产品能力、权限或兼容路径。[性能复算](../../../../tools/herdr-core/2026-12-14-alignment-win/t1dn/report01.md)保留容量缺口。系统凭据写入、Linux 特定服务、XDG 回收站、原生 IBus、实机触控、多机和外部账号相关项没有据此签收。

## 合入与回收

[开工引用](../source/windows-start.tsv)、[旧分支核对](../source/windows-legacy.tsv)、[49 项归并记录](../source/windows-merged-legacy.tsv) 与 [冻结清单](../source/windows-candidate.tsv) 保留完整 SHA。各层合并与按原提交确认已包含的经过见 [编排时间线](../program.md)。冻结核对 67 个本地引用、4 个远端引用及 4 个工作树 HEAD，75 项均为产品候选祖先。

2026-12-15 11:28 正常推送 main。核对 origin/main 等于产品 SHA 后，保全并核对 136 份样本，逐个回收 alignment-legacy、alignment-ui、alignment-wiki，无强制删除。9 份临时测试副本按 junction 目标逐个检查后清理。原有 stash 和历史标签保留。重读两端引用，对每个分支核对未偏离冻结记录、已在远端 main 中，远端按原 SHA 校验删除 3 个分支，本地 branch -d 删除 66 个。原件 close-branches-verify.txt、close-branches-remote.txt、close-branches-local.txt 与 protected-wt-samples.tsv。

11:37 再次 fetch、列 worktree、for-each-ref、ls-remote，只余主检出和同一 main。可用内存约 35.43 GiB，D 盘余 239.92 GiB，NTFS 无单独 inode 配额读数。任务缓存与临时目录在 D 盘。无本次 worker、Electron、浏览器或开发服务残留。非本次会话未动。交付只补开发报告和索引。报告提交本身以 main 与 v0.0.5 解引用回读，避免在文内写入自引用提交值。

### 首次推送后的 CI 复查

报告和 v0.0.5 标签指向 50250d0d5cdd73f26c210d4010788dd684f6511f，与 7ea92b923 的差异仅在开发资料。发行工作流 49456646742 的 Windows 和 macOS 各通过 5 项打包测试、1 跳过，包含本机无法验证的 SSH 存储与工作区。两轮一般 CI 的 Windows 单测分别在作业 152243287874、152243229246 报告临时目录路径不符和 ERR_IPC_CHANNEL_CLOSED。保留标签，main 后续仅调整 CI 环境和验收记录。Windows 使用真实 RUNNER_TEMP 子目录，最多两个单测 worker，按本机单 worker 全量 E2E 耗时给总任务预留时间。ci-50250d0d5 的 workflow 解析、tasks 66 项、mcp 26 项均通过。未据此推断 IPC 的唯一原因。最终同步以 main 回读为准。
