# 七项 Change 统一批次接续记录

> 2026-12-13 用户调整收尾范围。以下保留当时的执行计划。开发成果只归拢至 `batch/seven-validated-patch`，按开发完成关单。未完成的复杂验证转入[后续 Change](../../../../changes/2026-12-13-seven-integrated-verification/plan.md)。用户自行决定合入 main 与发布。以[开发结果](evidence.md)为准。

**12 月 10 日 #28 用户定案。** 共享终端只接收普通变量，移除专用凭据启动入口。交互终端和自动化固定命令都不能从凭据库提取变量。已有凭据不复制、不迁移、不删除。普通环境可直接启动、按原程序回显，并在 Engine 重启后按原会话回读。 [决定记录](../refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/decisions.md)

## 12 月 11 日整体验收与修复

发布号暂定为 `0.0.4`。候选 `ccb57c2cbac41c29e41dbaa386468dbf2969d40a` 的静态门禁、17 组 Linux AppImage 验收、Server 部署、SQLite 规模、Linux 中文输入法及原型实图对照通过。全量 Playwright 共 1,248 项，1,171 项通过、15 项失败、62 项条件跳过。60 Hz、120 Hz 专项与 H5 视觉对照各有失败。未发布，五个 Issue 仍开放。[全量日志、制品校验和逐项明细](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/frozen-ccb57c2cbac41c29e41dbaa386468dbf2969d40a/)

在 `15f82093d` 的制品上，820px 自动化计划目录的四个场景、任务空分类、两条真实终端旅程、五项工作树截图和六轮 SSH 菜单键盘复验通过。窄屏笔记保存按 Web 路由打开抽屉后，桌面与 Web 完整旅程连续通过三轮。原制品的五项 GTK 启动早退单独复跑通过，原始失败仍保留。编辑器快照调整在 `146fc5710` 上通过真实千条任务桌面和 1280px 独立 Web 两组预算。剩余动效、H5 对照及最终同 SHA 复核继续进行。G05 的真机证据依本版豁免。[定向构建、轨迹与复验](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/diagnose-ccb57c2cb/)

12 月 11 日晚，修复后的独立 Chromium 390px 触摸仿真、桌面账本弹窗、跨模块打断及 Mutter 120Hz 均通过原预算。集成制品 `cf7726780` 的 A09 桌面、Web、H5 三端通过。旧制品 `d4d2ee4a` 的 320px 瞬态遮罩已通过连续帧重现。从该旧制品重取 296 张 H5 稳态对照后，旧失败中的 118 张与上一候选逐像素一致，7 张各差一个像素。原件与 40 像素阈值均保留。[参考图清单与像素计数](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/diagnose-ccb57c2cb/full-reference-h5/) · [120Hz 与 A09 实跑](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/diagnose-ccb57c2cb/tab-and-cadence/)

Linux 五项启动早退场景在本轮另做两轮，10/10 通过。默认会话与显式 GNOME 会话均实际加载 GTK3。匹配构建 ID 的 Electron 符号将早前内核日志中的陷阱定位到文件描述符所有权检查，调用方及其与窗口早退的因果关系尚未证实。最终套件沿用原生检查和现有桌面环境。本机直接挂载 AppImage 需有 FUSE 2 运行库；额外探针观察到发行包 AppRun 在本机用户命名空间条件下添加了禁用沙箱参数，故额外探针没有证明沙箱已启用。常规 AppImage 实包验收和此探针分列，交独立终审复核。[Linux 实跑](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/diagnose-ccb57c2cb/linux-gnome/) · [额外实包探针](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/diagnose-ccb57c2cb/native-with-fuse2/)

## 12 月 11 日 07:16

候选 `d4d2ee4ae2d71299cd6fafd535b785831a600795` 的静态门禁、Linux 实包和专项取证均已落盘。Node 32 项通过，Vitest 4,109 项通过、7 项条件跳过。通用 Playwright 的 1,248 项中，989 项通过、197 项失败、62 项条件跳过。另有 83 项截图场景在日志里记了取图失败，测试原先仍返回成功。汇总、明细与原图保存在[本轮验收目录](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/frozen-d4d2ee4ae2d71299cd6fafd535b785831a600795/)。

`648a76eb2` 修复了窄栏、终端焦点及相关产品问题，`08836acc16b5d003582c425ac2e166ccd0e429ad` 同步了测试的实际入口并将截图失败改为断言失败。新候选构建及 SCP、终端焦点和分栏的 59 项单测通过，280 项定向旅程正在串行复验。后续整体验收、独立 GPT 终审、正式发布、归档和五个 Issue 关单均待完成。真机仍按 G05 豁免。[定向命令和原始记录](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/targeted-08836acc16b5d003582c425ac2e166ccd0e429ad/)

## 12 月 11 日 03:28

候选 `2d5255593ce22a53a8e5e5ff12da2e414a07e52f` 的八项门禁均通过，包括 32 项 Node 检查、4,106 项 Vitest 通过和 9 项按条件跳过。Linux AppImage、DEB 和 Server 成功构建。AppImage 六项基础用例通过，17 组验收中 11 组通过。Server 实包通过 Compose、systemd 重启及 Nginx HTTPS/WSS；1,000 计划、100,000 次发生的规模基准以及真实 Linux IBus 拼音输入通过。原型对照和共享控件合跑 23 项通过、1 项失败。[八项门禁](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/frozen-2d5255593ce22a53a8e5e5ff12da2e414a07e52f/status.tsv) · [本机制品摘要](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/frozen-2d5255593ce22a53a8e5e5ff12da2e414a07e52f/linux.sha256) · [分项结果](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/frozen-2d5255593ce22a53a8e5e5ff12da2e414a07e52f/artifact-status.tsv)

未放行的项目为公开工作台插件撤权后的夹具清理、外部任务正文同步、网页所属终端接管、外部 MCP 派遣显式启用、工作区分栏菜单、看板触摸排序和普通变量启动后的键盘输入。已记录原错误、修复代码与夹具，等待使用新制品逐项复验。性能、全量视觉和 Playwright 留在修复后的候选集中执行。公开版本仍为 `v0.0.3`。

## 12 月 11 日 02:36

首轮 0.0.4 候选 `d8b019199` 通过开发证据、版本和领域形式检查。整仓 Vitest 的 4,115 例中，4,049 例通过、57 例失败、9 例跳过，另有一个桌面窗口模拟遗漏事件方法导致的未处理异常。Linux 公开 Web 千条收件箱的原条件复测已通过。浅色和深色慢帧分别为 3/180 和 4/180，非 GC 长任务均为零。账本跨月复制在桌面与公开 Web 通过。运行记录密度已在 199、200、201 行的真实桌面用例通过。验收脚本已校正 Core 版本，独立派遣测试使用已核验的 0.1.19，日常编排沿用本机 HC。正式发布等待下一候选的全量门禁、制品和终审。[首轮门禁](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/frozen-d8b01919910eb0dfcc7f50080a6a6fed09eea230/status.tsv) · [Web 性能](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/geometry-rail-browser.log) · [跨月复制](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ledger-month.log) · [运行记录密度](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/repairs-b86358598d6b/table.log)

## 12 月 11 日 02:12

已将版本同步为 0.0.4。三个实施者的末端提交均在集成历史中，已关闭其 HC 会话并移除额外检出。Linux CLI 已实证停机到期记为错过，同一计划改期后在线投递一次，重启回读原发生。Linux Electron 千条任务详情在 60Hz 下的十二组开合均通过。独立 Web 收件箱在单行窗口化后，浅色跨断点慢帧为 9/180，深色为 6/180。已合入壳层在断点同步隐藏导航栏的修复，等原条件复测。公开 Release、统一归档和五项关单仍待整体验收。[CLI](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/plan-real-apps-cli-test-engine-lifecycle.test.ts.log) · [桌面性能](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/12-integrated-verification-gpt-review-and-release.md) · [Web 复测前的原始结果](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/geometry-row-browser.log)

## 12 月 11 日 01:44

任务详情已在完整淡入和可编辑状态的口径下测到六组打开慢帧均低于 5%；三组关闭恰为 5.00%。收件箱共享窗口化已通过三密度滚轮和跨组键盘、批选、H5 直达第 501 条与原控件返焦。账本的六种交互两主题均通过。首轮七项原型实屏走查发现邮件地址折行与计划技术字段占首屏，邮件已通过双端重拍。旧基线 Electron 已实采 288 格；旧 Web 的登录与设置支持范围正在以原版服务复核。已回收 t2f6、t2f4 的 HC，t2f4 检出已移除；t2f6 原检出仍用于历史 Web 制品。公开正式版为 v0.0.3，远端 main 为 `c38e8c9443a3`，五个 Issue 均为 OPEN。[性能原始指标](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/12-integrated-verification-gpt-review-and-release.md) · [七项图对](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/01-prototype-alignment.md) · [收件箱窗口旅程](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/window-presence-inbox-long-list.log)

## 12 月 11 日开发候选实测

公开 Host 已通过同一份 Linux amd64 开发包的 Compose、systemd 启停与 Nginx HTTPS/WSS 下载验证。核心 UI 已通过两端焦点扰动、真实 Linux 中文输入法、八组主题下的账本图表、知识文档和真实终端。390px H5 的千条收件箱与账本动作在 Apple 浅深两组均达标。1280px Web 的任务详情、账本记账弹窗及跨断点收件详情尚有超预算样本。十插件四视口矩阵修复窄屏笔记资源栏后已在 `efd376305` 通过，四个视口共 88 张实屏。Linux 桌面同一构建的任务详情 240 次开关均无非 GC 长任务，打开的六组慢帧率仍为 21.05%–30.34%。正式补丁仍待同候选门禁与独立 GPT 终审。远端 main 在 01:01 核对为 `c38e8c94`，公开正式版为 `v0.0.3`。[部署验收](../feature_2026-12-05-issue-21-web-h5-unified-host/evidences/06-server-credentials-and-linux-release.md) · [核心 UI](../architecture_2026-12-07-core-ui-plugin-contract/evidences/01-public-controls-and-author-contract.md) · [专业内容](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui09-professional.log) · [Web/H5 性能](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux12-inbox-active-metrics/)


## 12 月 11 日部署和工作台验证

Linux Server 已在 systemd 中停止并重启原资料库。Compose 的首次启动定位到 Debian 镜像缺少随包 Node 的 libatomic 依赖，已修 Dockerfile，等待新包复验。桌面时区、70 天离线恢复、固定提示词编辑、扫描结果定位原 HC 会话通过。正式候选仍待冻结。[部署](../feature_2026-12-05-issue-21-web-h5-unified-host/evidences/06-server-credentials-and-linux-release.md) · [中心旅程](../feature_2026-12-05-issue-24-automations-refactor/evidences/08-workbench-ui-and-source-views.md) · [千条任务详情的剩余开销](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/12-integrated-verification-gpt-review-and-release.md)

## 12 月 11 日开发验证

同一 Linux 开发安装包的六条实包用例集中跑过，另在该包上完成后台派遣、问答、恢复和人工完成的 T7.2。G1、AU13 与 NX10 在开发桌面分别通过。千条任务详情打开的非 GC 长任务已从 18 降至 10，慢帧仍超预算，正式版本待冻结。[六条实包用例](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/packaged-six-restored.log) · [任务旅程](../feature_2026-12-05-issue-27-task-tree-and-detail/evidences/06-integrated-acceptance.md) · [性能对照](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/12-integrated-verification-gpt-review-and-release.md)

## Linux 开发安装包与性能实测

`8213f4cf3` 的 AppImage 已通过普通终端重连和固定命令的批准、启动、撤销。任务扫描的具体原因在工作台预览核对，运行历史核对原任务与派遣。CLI 导出的资料库包恢复后，桌面显式启用 Mail、Safe 并核对恢复的数据。两条旅程在同一安装包上通过。[安装包证据](../refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/evidences/07-e2e-and-acceptance-suite-rewrite.md) · [两条复验](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/packaged-scan-restore.log)

千条任务关闭详情的六组慢帧率均降至 2.5% 以内。打开详情仍有 18 个非 GC 长任务及 38.75%–47.5% 慢帧。正式候选尚未冻结。[240 个采样窗口](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/12-integrated-verification-gpt-review-and-release.md)

## 公开工作台、普通终端与 Linux Server 开发验证

五条 H5 导航与终端旅程、笔记原密钥草稿显式恢复、四入口插件停用并重启、SFTP 和数据包传输、邮箱授权回调均已实跑。Linux amd64 开发包在独立目录通过首次登录与重启。三个顾问节点已取消，冻结候选仅保留独立 GPT 终审。千行任务的慢帧与长任务预算、同一正式候选整体验收与发布仍待完成。[H5](../feature_2026-12-05-issue-21-web-h5-unified-host/evidences/09-deep-links-and-h5.md) · [会话与草稿](../feature_2026-12-05-issue-21-web-h5-unified-host/evidences/03-access-keys-and-browser-sessions.md) · [服务包](../feature_2026-12-05-issue-21-web-h5-unified-host/evidences/06-server-credentials-and-linux-release.md)

桌面与公开 Web 的共享减动反馈、手机笔记与邮件、收件箱、账本、版本历史、任务菜单、抽屉手势和 320px 终端已完成定向开发验证。手机尺寸取自 Chromium 仿真。真机仍按 G05 豁免。[共享动效](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/02-motion-tokens-and-reduced-motion-engine.md) · [终端与版本历史](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/11-safe-ssh-homecli-and-versioning-ux-motion.md)

## 普通终端与公开 Host 集成

共享终端已移除专用凭据入口；自动化固定命令按桌面批准直接使用 Core。公开 Host 与本机监听已接到同一 Engine。候选 `f55e02d1b` 的无桌面控制、双 MCP registry、浏览器重登及反代旅程 4/4，固定终端计划与任务表单键盘旅程 2/2。架构边界与 UI 作者规则在 `278e3c700` 接入根检查。仍在开发验证，尚未冻结、发布或关单。[公开入口日志](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/public-host-schema.log) · [桌面日志](../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ordinary-host-ux.log)

## 2026-12-10 用户恢复 Goal

用户取消 A、B、C 三个顾问节点，只保留 Wave 7 的独立 GPT 终审。UX01 已有原型走查和 G01–G03 签收。UX02 从该版本接续。#28 的用户要求为普通终端输出。

12 月 10 日 22:04，开发构建 `84ae889e` 在 1280×800 的真实 Electron 窗口使用键盘创建每天台北 09:30 的日历计划，核对了三次预览、预览零写入、保存身份和下次触发。构建 `3047d0ae` 的三条 SSH 导入及命令面板、抽屉打断和任务完成动效均通过。千行任务详情预算仍未通过。作者检查已按固定上游文件收窄范围，生产扫描退出 0。三个实施会话的 CLI 报本期用量耗尽，Lead 已核对分支头全部在集成历史中，保全原始取证并回收三个会话与额外检出。独立终审仍在冻结候选阶段。[计划表单](../feature_2026-12-05-issue-24-automations-refactor/evidences/08-workbench-ui-and-source-views.md) · [作者检查](../architecture_2026-12-07-core-ui-plugin-contract/evidences/08-author-checks-and-cutover.md) · [性能结果](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/12-integrated-verification-gpt-review-and-release.md)

12 月 10 日 21:29，开发构建 `6b75e363` 的桌面资料库菜单、单稿和双稿跨库、自动化撤销和原运行历史通过。看板整卡点击、键盘翻面也通过。AppImage 两项看板用例待固定包验收。作者检查余下 18 条，集中在三个运维模块。构建 `ead3e4c0` 的 240 次任务详情操作全数取得呈现，慢帧仍为 25–35%。正式 Host 与发行门禁仍待完成。[壳层结果](../architecture_2026-12-07-core-ui-plugin-contract/evidences/07-shell-settings-and-automations.md) · [性能结果](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/12-integrated-verification-gpt-review-and-release.md)

12 月 10 日 21:06，W-A 两次意图只产生一次派遣，中心与原任务都读回同一笔结果。保险箱编辑后保留搜索、四主题保留终端、SSH 窄屏原终端，以及账本三项桌面回归通过。千行任务详情两轮各 240 次均取得呈现，打开仍有长任务。当前三个检出分别收尾 Mail/Notes/Versioning、Tasks/Inbox、Safe/SSH/HomeCLI 的共享控件。公开 Host、性能门槛与整批冻结验收仍待完成。[W-A 与自动化中心](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/09-automations-ux-and-state-motion.md) · [性能原件与样本数](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/12-integrated-verification-gpt-review-and-release.md)

12 月 10 日 20:30，千条收件的归档、撤销和三种转换、Versioning 暂存与提交以及一次性提醒通知到原任务均通过 Electron 开发验证。账本三组开关在浅深色取得 240/240 个呈现样本。自动化交互、插件作者规则和 Safe/SSH/HomeCLI 正在整合。[收件箱](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/08-inbox-ux-and-state-motion.md) · [账本](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/10-mail-and-ledger-ux-motion.md) · [版本历史](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/11-safe-ssh-homecli-and-versioning-ux-motion.md)

12 月 10 日晚间，Wave 5 的壳层、任务列表和 Mail/Ledger 分别由 t2dv、t2dw、t2dx 实施。主检出和三个实施检出在用。Notes 桌面编辑旅程、普通终端在 Engine 进程重启后重连、时区切换不重复触发、收件箱和任务提醒共用表单均已取得定向实证。千条任务详情的 240 个生产开发样本均取得显式呈现，打开和关闭的 P95 均低于 100ms。各组仍有 50% 慢帧。窗口化实验也未达到慢帧门槛。C06 单稿和双稿的跨库恢复均已在 Electron 通过。公开 Host 启动接线、最终候选与发布仍待完成。[Notes 旅程](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/07-notes-editor-and-knowledge-ux-motion.md) · [终端重连](../refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/evidences/07-e2e-and-acceptance-suite-rewrite.md) · [性能采样](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/12-integrated-verification-gpt-review-and-release.md)

当前实施者见[派发表](../../../../../tools/herdr-core/2026-12-10-seven-change-release/manifest.tsv)。普通启动菜单及已批准的固定普通命令均已通过实际 Linux HC 和桌面验证。待决定的是已存凭据在共享终端里的使用范围。UX03 已在桌面验证，UI02 正从同一共享实现接入任务分类菜单。千条任务列表改前构建为 `f6c41e22`。[普通启动](../refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/evidences/03-homecli-workbench-ui-convergence.md) · [固定命令](../refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/evidences/02-automations-direct-hc-env-and-approval-simplification.md) · [UX03](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/03-overlays-popovers-and-interruptible-primitives.md) · [改前性能](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/12-integrated-verification-gpt-review-and-release.md)

当日较早时三个额外检出分别处理壳层、Tasks 和 Notes。后文「全部 worker 和额外检出已回收」是本日早先批次的回收快照。当时的千行候选 `ae21e4b3` 的 240 个输入均关联到显式呈现，关详情 P95 为 82–96ms，开详情为 118–142ms，慢帧仍超预算。三种密度键盘和滚动旅程通过。Tasks 的生产扫描选择已脱离旧规则执行器，T3 默认入口的故障验证完整通过。[千行实测](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/12-integrated-verification-gpt-review-and-release.md) · [扫描与恢复](../feature_2026-12-05-issue-24-automations-refactor/evidences/07-legacy-removal-and-lint-gate.md)

## 2026-12-10 接续

Lead 已 fetch，远端 `main` 为 `c38e8c9443a3d79f3da9ec7da5ef9b243beccef8`。与 `b2b1352b` 比较，变更集中在开发资料和根 AGENTS.md。已回读五个 Issue 的正文及讨论，均为 OPEN，评论数均为零。最新正式版为 v0.0.3，远端尚无 v0.0.4 标签。

首波实施分别为 #28 01、#24 05、#25 06/07 和 UI01。#28 复用旧的 four-issue-linux 检出，旧 HEAD 已在 main 历史内。各派发的实际工作目录及测试责任见[本轮清单](../../../../../tools/herdr-core/2026-12-10-seven-change-release/manifest.tsv)。本轮起点主检出干净，使用 batch/seven-release 集成。启动时文件系统可用 117 GiB，inode 使用率 16%，系统可用内存约 27 GiB，各级父 cgroup 无有限内存上限。

UX01 的 Gemini A 已尝试使用本机 Antigravity 的 Gemini 4 Neon (High)。服务返回 HTTP 400，提示当前地区不支持 API 使用。Pi 的可用模型清单没有 Gemini，HC 没有已配置的远程机器。该次调用没有产生评审。G01–G03 保持签收，三个顾问节点随后依用户决定取消。

### 已在集成历史中核对的交付

- #24 04 的任务提醒、两次模板派遣和跟进回读，均经 Linux Electron 在同一 spec 实跑。修正的是 HC 可执行文件的测试定位。#24 05 的草稿变更及过窗、部分投递及重启核对、双账户独立同步也已取得真实 Electron 证据。[04](../feature_2026-12-05-issue-24-automations-refactor/evidences/04-tasks-chain.md) · [05](../feature_2026-12-05-issue-24-automations-refactor/evidences/05-mail-chain.md)
- #25 06/07 的共享断言及分票报告已入集成分支。#21 03 已收到 P40；#24 09 将保留 P36/P37。UI01 在外观设置采用公共控件，并提交十插件清单，单文件 8/8。当前开发验收见[插件断言交接](../feature_2026-12-05-issue-25-plugin-default-enabled/evidences/07-fixtures-and-e2e-regression.md)与[UI01](../architecture_2026-12-07-core-ui-plugin-contract/evidences/01-public-controls-and-author-contract.md)。
- #28 01 部分提交 `ed143ab3` 已合入；受控启动及覆盖顺序通过定向验证。随后 `cbd81862` 交付普通本机 Shell 的 homecliTerminal 服务并实测 HC 重连；受保护终端和对应的无人值守迁移仍待解决。[局部交付](../refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/evidences/01-contracts-kernel-and-homecli-unified-hc-engine.md)
- 四个已迁入消费者在 Linux Electron 4/4 通过，证据见[06](../feature_2026-12-05-issue-24-automations-refactor/evidences/06-remaining-consumers.md)。其余具备前提的工作按[派发清单](../../../../../tools/herdr-core/2026-12-10-seven-change-release/manifest.tsv)接续。#21 03 处理访问 Key 和旧入口；#24 06 分开完成四个已迁入消费者以及提醒、专注、固定提示词和活动观察。终端动作等统一接口交接。此时尚无冻结发布候选。

- #24 08 来源侧提交 `ea32872d` 保留同一计划标识与修订，`7e7911f1` 接入动作目录及中心返回来源入口。#27 05 已从该来源组件接手 Tasks 详情。#24 06 的工作台动作提交 `b79ec255` 和后续修正 `2c478845` 已合入。首版两条桌面旅程实跑 2/2，修正后继续在独立检出复验。[工作台动作回执](../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dh/report03.md)
- #21 03 的访问控制与旧分享退役位于 `06364d1e`。#21 04/05 追加的公开 Host 与前台服务旅程位于 `ca137f92`。33 项定向测试通过，四条旅程仍待正式启动接线。该分支保留至 C01 与 boot.ts 交接。[Host 旅程回执](../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dj/report03.md)
- #24 07 的调度检查在 `fac478cf` 接入，覆盖同文件函数和同类方法。30 个使用 setTimeout 的引擎与共享文件中，旧规则 Scheduler 仍触发门禁。[调度检查](../feature_2026-12-05-issue-24-automations-refactor/evidences/07-legacy-removal-and-lint-gate.md)

### 12 月 10 日开发验证续记

- 实际 SQLite 查询从检查 1,250 个计划候选降至 1 个，固定种子下对满 100,000 个发生 ID 校验无缺漏。`5026efe8` 加入事务提交后的事件后仍通过同一访问行数断言。外部登记包在笔记受理前、后两处中断重开，均找到原操作，效果次数正确。[规模与注册](../feature_2026-12-05-issue-24-automations-refactor/evidences/09-registration-scale-e2e.md)
- #27 05 在 `535cf6c3` 的 Linux Electron 实跑 T2 草稿、提醒改期和分类移动。#24 08 在 `79bc4620` 实跑一次性跟进改期、取消以及模板筛选。首页生产汇总已接 SQLite。[任务详情](../feature_2026-12-05-issue-27-task-tree-and-detail/evidences/05-inline-detail.md) · [中心与来源](../feature_2026-12-05-issue-24-automations-refactor/evidences/08-workbench-ui-and-source-views.md)
- 工作树 `batch/seven-navigation` 整合 #21 03–05、#27 05 与 #21 09 的路由、SSH 窄屏和失效冻结。公开 Host 接线仍待 C01 与 `boot.ts` 交接。#25 桌面 1360×840 的六组明暗/密度截图显示页首操作裁切，已回派。UI08 当前的 3/22 是切换前实测覆盖。[夹具回执](../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dr/report03.md)
- `t2dn` 启动时触发 Codex CLI 的全局 npm 更新并退出。本机后续读取 `codex --version` 为 `0.174.0`。#28 需要保留外部工具对受保护凭据回显的隔离，原票要求的跨重启明文读取尚无可交付方案。G05 仅豁免 Android Chrome 与 iPhone Safari 真机；公开补丁和五个 Issue 仍待统一终验。

### 开发验证与现场回收

`2e9256eb` 的 Mail 回执已由真实邮件到达验证。原账户、Git 计划与 SSH 面板在换实例、切库和只读重开后复验通过。计划编辑 AW3 冲突后能保存本地输入及对端并发上限，私有 CLI 可按同一意图重放一次原发生。P03 和根任务分别从真正的只读任务、只读 Vault 进入。最新证据见 [Mail](../feature_2026-12-05-issue-24-automations-refactor/evidences/05-mail-chain.md)、[私有 CLI](../feature_2026-12-05-issue-24-automations-refactor/evidences/09-registration-scale-e2e.md)及[只读任务](../feature_2026-12-05-issue-27-task-tree-and-detail/evidences/06-integrated-acceptance.md)。

2026-12-10 再次回读 GitHub，远端 main 仍为 `c38e8c9443a3d79f3da9ec7da5ef9b243beccef8`，最新正式版 v0.0.3，五个 Issue 均 OPEN。本批全部 worker 和额外检出已回收。保留主检出和已提交的开发分支，含 `batch/seven-navigation@f8ae9610`，以便 C01/C04 和正式 Host 接线就绪后继续。各阶段的开发日志和视觉证据保存在主检出的 temp/dev/2026-12-10-seven-release。独立 GPT 终审、统一候选门禁、发布和归档仍待完成。

`ace908cc` 的 Mail 包类型检查余三个 Engine serve.ts 诊断，待 #21 的 boot.ts 交接。四条 Mail 桌面旅程、消息缓存 5 例、OAuth 16 例、Mail 调度 3 例与 Tasks 动作链 11 例已有开发记录。回收后系统卷可用 118 GiB，inode 使用 15%，本批证据目录约 13 MiB。复核时没有 Electron、Xvfb 或测试进程。分支按 Goal 保留到正式候选合入。

### 本轮逐票状态

以下是开发阶段的交接状态。全批发布候选尚未冻结，七个成员均待同一候选终验。

| 成员 | 有分票实现与开发验证 | 尚待完成的工作 |
| --- | --- | --- |
| #25，7 票 | 01–05 沿用原证。06、07 已补分票报告，P39 的真实 Tasks 命令恢复已通过桌面旅程。 | 06 已取得 1360×840 六组桌面视觉和页首命中结果，待公开 Web 对照。07 的 P40 依赖公开 Host，组合旅程在终验复跑。 |
| #24，9 票 | 01–03 沿用原证。04 Tasks 和 05 Mail 已取得真实领域与桌面证据。 | 06 四个域、工作台动作及固定普通命令已有桌面证据。07 已退役旧周期库，L6–L8 及规则仍在用。08 已实测 Tasks、Mail 往返和模板筛选，扫描预览、并发修订保存与专注来源返回已在桌面复验。09 已实跑扩展中断恢复和十万条发生基准，私有 CLI 的开放控制、幂等和回执已验证，公开双端与 MCP SDK 待联验。 |
| #21，10 票 | 01–02 沿用原证。03 清旧、04/05 服务入口及用例已提交在独立分支。 | 03–08 均有依赖正式 boot 的验证。09 已交 15 模块路由、主动返回、失效冻结和 SSH 窄屏控制，HomeCLI 深链与控制条已交 `c48e977d`，45 项定向用例通过。公开 Web 五条导航旅程待验。10 待整体验收。 |
| #27，6 票 | 01–04 沿用原证。 | 05 内联详情、草稿离开保护与失效冻结已交，T2 桌面改期往返和分类移动通过。06 已取得五条桌面旅程与父分类/T2 同视口截图。会话重登与窄屏联合取证依赖 #21 09。 |
| #28，8 票 | 01 普通本地终端、HC 重连和按修订选择普通环境配置已有定向证据。 | 01 已按 12 月 10 日定案移除专用凭据启动。02 固定普通命令与 03 桌面菜单已有真实 HC 证据，07 无 Go 探针已通过真实 Engine 故障、工作台重启和原 HC 进程重连，04–06 与 08 仍需后续接口和制品。 |
| 全仓 UX，12 票 | 01 有用户签收与 23 项原型走查。 | 02–11 的共享原语、壳层及业务模块已交分票实现与定向桌面证据。03 的 H5 手势、跨端视觉与 Web 仍待正式 Host。12 已采明暗千条记录、真键盘回焦与 120Hz 虚拟输出；任务详情和三模块切换慢帧仍超预算。 |
| 核心 UI，9 票 | 01 外观控件、作者清单和真实桌面键盘路径已交付。 | 02–07 的实际采用已合入，十插件及壳层仍须同候选跨端实测。08 的新规则在 22 个目标位置命中 22 处，生产独立扫描零诊断，上游夹具 3/3、作者夹具 4/4。根 lint 已在 278e3c700 启用，09 待整体验收。 |

## 12 月 7 日基线

2026-12-07 核对 [main@18aa6be](https://github.com/NAMEWTA/huhu/commit/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8)、七成员的实施票、分票证据与 GitHub 状态。从 `b2b1352b` 到该提交共五次提交，只涉及 `.agents/`。#21、#24、#25、#27、#28 均 OPEN、零评论。最新正式版为 [v0.0.3](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.3)，读取时未有正式 v0.0.4 标签。[父编排](program.md) · [启动词](goal.md) · [团队配置](../../../../context/team/huhu-development-gpt.md) · [本轮审查](review.md)

### 12 月 7 日的七成员与 61 张票

**已完成有证 14，代码已入待验 4，部分完成 9，待开工 34。** 前六项共 52 票，其中 UX01 已经有浏览器与原型证据，应计入部分完成。新成员九张是生产实施及验收票，原型的签收独立记录。现有 22 份分票报告来自 #21（9）、#24（4）、#25（5）、#27（4），暂未发现七成员的根 evidence.md。

| Change | 已完成并有证据 | 代码已入待补证 / 部分完成 | 尚未开工 | 下一接续动作 |
| --- | --- | --- | --- | --- |
| **#25 插件默认启停**（7 票） | `01–05`（`3db84558`、`791d7298`、`a9217546`、`24125ae9`、`99e66069`） | `06`（代码已入 `3cf8a859`，46 项单测过，缺 `evidences/06` 与视觉核对）；`07`（78 份 E2E 夹具与 `shell`/`web-share` P40/`automation-center` P36 已入 `b2b1352b`，`t2d6` 异常中断未写 `report05.md`，P40 等 `boot.ts` 接线） | 无 | Wave 1 补清 `06/07` 交接记录；终验汇入 Wave 7。 |
| **#24 Automations 重构**（9 票） | `01–03`（`8bfa7eef`、`31e56c9b`、`b3e31b15`，外部扩展与心跳闭环于 `3b3ee097`） | `04`（全链已入 `3b3ee097`，`evidences/04` 停在 `95836d9e`，待跑 E2E 与领域形式化核验）；`05`（Mail 引擎与单测已入 `b2b1352b`，缺 `automation-mail-chain.spec.ts` 与 `evidences/05`）；`06`（Versioning/Notes/Ledger/SSH 四组引擎已入 `b2b1352b` 但单测未同步，剩余 `homecli`/`tasks` 观察、`reminder`/`prompt`/`terminal`/`focus` 未迁） | `07`、`08`、`09` | Wave 1 补 `05` 收尾；待 `#28 01` 合入后由 `06` 一次吸收 `#28 02` 后端并接续 `07` 交 `boot.ts` `SHA₂`。 |
| **#21 Web/H5 统一 Host**（10 票） | `01–02`（`82cea674`、`85858721`，含 `packages/workbench-app` 迁移与 AppImage 实测） | `07`（代码与 `http-lan-capabilities.spec.ts` 已入 `b2b1352b`，等 `boot.ts` 跑 E2E）；`03`（缺清理旧 `gateway.tokens.*`/`web.invitations.*`、`ssh/Authorizations.tsx` 及改名 `web-host.spec.ts`）；`04`/`05`/`06`/`08`（核心实现、Server 包、部署配置与 `web-file-transfer.spec.ts` 已入 `b2b1352b`，均缺 `apps/engine/src/boot.ts` 最终接线与对应 E2E 实跑）；`09`（仅纯 URL 解析 `39fb74cb`） | `10`（及 `09` 主体） | Wave 2 清 `03` 旧入口；Wave 3 接 `#24 07` `SHA₂` 完成 `boot.ts` 终接，并在 `#27 05` 后完成 `09` 15 模块深链与 H5。 |
| **#27 任务分类与详情**（6 票） | `01–04`（`d9a01b76`、`f456ee71`、`97b80355`、`0405a3bc`） | 无 | `05`、`06` | Wave 3 接 `#24 08` 交付内联 `TaskDetail` 与草稿离开保护，再交 `#21 09`。 |
| **#28 HomeCLI 统一 HC 终端**（8 票） | 无（文档与 8 票规划已完备） | 无 | `01–08` | **Wave 1 立即开工 `01`**，为 `#24 06` 解除终端迁移耦合；`02` 后端由 `#24 06` 吸收、`TerminalApproval.tsx` 由 `#24 08` 吸收。 |
| **全仓 UX 与 Apple 动效**（12 票） | 无 | `01` 原型已过 23/23 浏览器检查与 4 图复核，D17/D18 已定。G01–G03 已签，当时列有 A 评审，12 月 10 日已取消 | `02–12` | Wave 4–5 与核心 UI 合做。G05 当版豁免，不把仿真记为真机通过。 |
| **核心 UI 与插件前端契约**（9 票） | 无 | Q01/Q02 及 P1–P4 签收、17 组原型浏览器走查均可追溯 | `UI01–09` | 先做 UI01 公开接口与清点；UI02 接 UX03，UI03–07 与各域 UX 票同改，UI08 接根 lint，UI09 在统一候选验收。[九票计划](../architecture_2026-12-07-core-ui-plugin-contract/plan.md) |

## 已确认原型与待确认原型清单

统一离线入口见 [原型导航](prototypes.html)。

| 原型 | 目录指纹（SHA-256 前 12 位） | 确认状态 | 入口与走查记录 |
| --- | --- | --- | --- |
| `#21` Web 访问与手机工作台 | `9ea7d6ddbf62` | **已确认（P1/P2 分别登记，2026-12-06）** | [打开](../feature_2026-12-05-issue-21-web-h5-unified-host/prototype/index.html) · [走查](../feature_2026-12-05-issue-21-web-h5-unified-host/prototype-review.md) |
| `#24` 自动化中心 | ZIP `2bcb489c7590` / Git LF `ea0c9d332a32` | **已确认（2026-12-06）** | [打开](../feature_2026-12-05-issue-24-automations-refactor/prototype/index.html) · [走查](../feature_2026-12-05-issue-24-automations-refactor/prototype-review.md) |
| `#25` 插件中心 | `9f6ebd0ae2d2` | **已确认（2026-12-06）** | [打开](../feature_2026-12-05-issue-25-plugin-default-enabled/prototype/index.html) · [走查](../feature_2026-12-05-issue-25-plugin-default-enabled/prototype-review.md) |
| `#27` 任务分类与详情 | `811a1dc4561e` | **已确认（2026-12-06）** | [打开](../feature_2026-12-05-issue-27-task-tree-and-detail/prototype/index.html) · [走查](../feature_2026-12-05-issue-27-task-tree-and-detail/prototype-review.md) |
| `UX & Apple 动效` 五工作台校准原型 | `59901219851b` | **校准边界（D17）、曲线与节奏、术语与断点已获用户确认；原 A 节点于 12 月 10 日取消** | [打开](../feature_2026-12-06-whole-project-ux-and-apple-motion/prototype/index.html) · [走查](../feature_2026-12-06-whole-project-ux-and-apple-motion/prototype-review.md) |
| 核心 UI 与插件契约 | `aceeaddf9a42` | **用户已确认 P1–P4 作为相应交互验收对照，2026-12-07** | [打开](../architecture_2026-12-07-core-ui-plugin-contract/prototype/index.html) · [签收与 ZIP 复原](../architecture_2026-12-07-core-ui-plugin-contract/prototype-review.md) |

*(注：① `#28` 无新增页面或新布局，不设独立 HTML 原型，见 [#28 D09](../refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/decisions.md)。② 2026-12-07 用户已锁定全批执行 **D17/D18（C11）**：100% 保留现有模块全部功能与页面骨架，同时无需任何兼容性，允许并要求对存在缺陷的架构与设计模式直接全面重构重建，代码是最新的证据，严禁补丁堆叠或残留无用旧码。)*

## 历史主机记录与下次启动复核

以下 worktree、进程、未提交文件和资源数据来自前次实施主机，不能用来判断下次派发时的可用名额。源码接缝已按本次远端基线复核。

1. `.agents/dev/worktree/four-issue-linux` 仍是 detached `40a53f9c`，占约 1.8 GiB，git status 当时无输出。它与主检出计入 4 个名额；检查归属、可恢复提交、未跟踪/忽略文件后再安全复用或回收，其他检出的工作照常按余量推进。
2. `hc ls --all` 中 t2cw、t2d4、t2d5、t2d6 均为 finished / stopped_by_restart。旧派发缺少的回执仍是证据缺口，已结束终端无需按存活 worker 清退。开工依进程表和当前 HC 列表重算。
3. 主检出已有与批次、成员、团队配置相关的未提交编辑。以现场 diff 判别作者、归属和改动，避免还原或夹带其他工作。本次只更新文档和离线原型。
4. **12 月 7 日确认的代码接缝。**
   - `apps/engine/src/boot.ts` 缺少 `BootOptions.moduleCredentialRoot` / `publicHost`、`RunningEngine.publicHost`、`0o700` `runtimeDir` 权限、`startLocalControl` 的 `{ host, keys }` 参数、`McpRegistries`、4 处 `#21 08` 插件回调，仍运行旧 `WebShareService`（按 `program.md` 在 `#24 07` 交出 `SHA₂` 后由 Wave 3 WT-1 一次完成）。
   - `b2b1352b` 半迁的 4 组 `#24 06` 消费者单测（`versioning`/`notes`/`ledger`/`ssh`）待 Wave 2 WT-1 随 `#24 06` 收尾补齐；`plugins/mail/src/ui/MailSyncSettings.tsx:41` 失效的 `mail.sync.setInterval` 调用待 Wave 3 `#24 08` 替换。
   - #24 05 尚缺 `tests/e2e/workflows/automation-mail-chain.spec.ts`；#27 05 仍缺整条内联/离开保护链；#28 的发布工作流仍构建 Go PTY。这些项目在成员票据中维持原状态。
5. 本次走查前，系统可用内存约 26 GiB，仓库、缓存及临时目录所在卷可用约 117 GiB，使用率 59%，inode 16%。历史资源采样只说明当时条件。每次启动按[根指令](../../../../../../../AGENTS.md)实测系统、各级 cgroup 与相关卷。

**接续建议技能**：接续 Lead 读取根 `AGENTS.md`，激活 `dev-huhu-mode`、`dev-program`、`system-herdr-core`；实施与验证按需启用 `dev-build`、`dev-verify`、`dev-benchmark`、`dev-review`、`dev-archive`；所有前端改动先执行 `zh-modern-web-guidance`；发布严格遵循 [发布手册](../../../../deploy/github/runbook.md)。
