# A24 · 24 公开文档与随包技能同步及单一验收工作树全量三平台整合验收 · 验证进展（未签收）

## 2026-12-29 20:22 · 四窗口整组与减动复验

`e502fb93c`，`w777-ux12` 四窗口整组 41/41。另在 `a42bf225b` 实测减动、撤销及回环邮件 5/5，两个批次各自有效。命令、首败和报告摘要见 [A18](18-command-palette-q2a-dynamic-island-and-motion.md)。仍需在最终候选上集中复验。

## 2026-12-29 · 同版连跑四种窗口的命名保存

`f1bb10b0f`，Windows x64 干净验收树，独立桌面。根构建、样式检查与 Web 构建通过，日志见 [A14](14-single-graph-dual-entry-and-lazy-chunks.md)。沿用 `w605-ux12` 的四种窗口、命令、单 worker、真实输入和原时限。四个宿主均已就绪，各有一次且仅一次 `history.checkpoint`，四次均在原五秒断言内选中并显示对比，然后由资料库所有者读回唯一命名检查点。下表为自输入开始的毫秒数，各项仅一次，无重试。不能用于推导 p95 或签收跨 Change 组合。

| 宿主与宽度 | 保存响应 | 已选中并显示对比 | 库主回读 | 同名检查点数 |
| --- | ---: | ---: | ---: | ---: |
| electron-1280 | 1119 | 1987 | 2291 | 1 |
| web-820 | 1034 | 1437 | 1813 | 1 |
| h5-320 | 965 | 1932 | 2324 | 1 |
| h5-390 | 1276 | 1922 | 2186 | 1 |

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w613-ux12 | 4 | 0 | 0 | `4c1358794135eb192f8e29505d8f2650e524fd38ea22eee53f5209202569e5d2` |

## 2026-12-29 · 新建内部仓库使用空模板后的真实宿主

`6fc0730d2`，Windows x64 干净验收树，`final605-build` 根 `pnpm build` 通过，记录版本 0.0.23。`HUHU_UX_WALK=1` 执行 `pnpm e2e tests/e2e/workflows/ux-module-inputs.spec.ts -g "关键流程 .* versioning$" --forbid-only --workers=1 --trace off`。桌面 1280、Web 820、H5 320 和 390 在各自的 beforeAll 阶段均未在 20 秒内看到引擎就绪。页面仍在读取资料库。Playwright 记为断言失败，四条业务路径均未执行，无命名保存观测，不能认作四次写入失败，也不能用先前产品的回执替代。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w605-ux12 | 0 | 4 | 0 | `d9e5852cb33375a9565484a6569889f7aa672e5901bdc6c55706138b07131022` |

## 2026-12-29 · 候选前的两条失败路径

`c3ccbadd1`，Windows，D 卷，独立桌面。`pnpm e2e` 单 worker。`w598-ux12` 以 `HUHU_UX_WALK=1`、`--trace off` 在 `workflows/ux-module-inputs.spec.ts` 选择四个版本流程。桌面 1280、H5 320 与 390 均通过，包含真实索引清空、历史差异和返回可编辑笔记。Web 820 暂存、取消和比较后，命名版本选中行未在五秒内出现。修复无关查询阻塞仍不能排除此失败。

`w598-cold-d` 在 `perf.spec.ts` 执行 2000 篇冷启、索引、插件重启和常驻内存。三条计时失败，冷启动 19203 ms（限 3000），停用 758 ms 和启用 455 ms（各限 300），常驻内存 197 MiB（限 600）。未修改阈值。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w598-ux12 | 3 | 1 | 0 | `802bdc0e43e77f5fc9cc3e97c4b2f333983661819f9b2eb9088ad4a7ec40ad10` |
| w598-cold-d | 0 | 1 | 0 | `98c51bc448256e8e37bf8a66a0252348d6a8e6262f74aed35c0dfb8fa0dbd7b6` |

## 2026-12-29 · 逐模块输入二次连跑

Windows x64，独立桌面，检出 `3d0d5ee79`，产物 `928b027fa`，两者只差中断采样助手。`HUHU_UX_WALK=1 pnpm e2e tests/e2e/workflows/ux-module-inputs.spec.ts --workers=1`。无重试或跳过。入口键盘、鼠标、触控合计 108/108，无文档横溢。四个宽度九模块共 36 条业务路径，35 通过。错误口令保留与冷却、关闭计划详情后继续导航均通过。Web 820 在动效期间缩放时首败，见 [A18](18-command-palette-q2a-dynamic-island-and-motion.md)。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w581-ux12 | 40 | 1 | 0 | `087338e388ae73eb2761134e7059f4facc890d8b7dbd169bb40d0a13a1fc0ae7` |
| w582-ux12 | 3 | 1 | 0 | `b84526fc923012acf37bc5b6e67778a9fccf3d7008685c9a4ad3e7fd38c95f5e` |

第二行仅跑 `-g '关键流程 .* versioning$' --trace off`，仍保留原主动截图、可信事件和实际动效判断。Web 820 走通。H5 390 点击取消暂存后，5 秒内索引仍有两个原测试文件，四次触控已收到。此项在第一次连跑通过，第二次失败。尚无证据说明是索引操作本身、触控落点或主机延迟。两轮不可拼接为通过。对照截图另发现 390 像素标题挤成八行，见 [B03](../../2026-12-22-git-graph-and-vault-files/evidences/03-working-tree.md)。

## 2026-12-29 · UX12 首轮与场景间状态

Windows 独立桌面，合成库，`HUHU_UX_WALK=1`，`HUHU_TEST_BASH` 指向本机 Git Bash，临时终端和合成提供程序。执行 `pnpm e2e tests/e2e/workflows/ux-module-inputs.spec.ts --workers=1`。首次为 `673bc5915` 的 D 卷全文件。后两次在 C 卷 `928b027fa`，分别只选四种环境中的 ledger、safe、automations、versioning，及 Web 820 的 versioning。复测时应用来自 `673bc5915`，两提交间除开发文档外仅走查 helper 变化。随后 `928b027fa` 的根构建、`check:ok-css`、独立 Web 构建通过。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w573-ux12 | 32 | 9 | 0 | `d7078395b79482d02477546dd4a838d30d7c7e8db05f7bdc4ad17e286b6343f8` |
| w576-ux12 | 15 | 1 | 0 | `6ce24ad09906c21ea8b9bf9e23cde7eff7584d11e1e231925e9b3b6501b848bc` |
| w577-ux12 | 1 | 0 | 0 | `63fa2f54e22f06dc415c2921a7713be3a1abc36e0e19f69a03123bc8602877a2` |

- 入口共 108 个不同记录。九模块 × 键盘、鼠标、触控 × Electron 1280、Web 820、H5 320、H5 390，每项均核对实际可见表面与滚动宽度。四个首页习惯撤销用例通过。H5 为 Chromium 仿真。
- 四个 safe 失败见 [A05](05-safe-master-pw-gc-and-legacy-removal.md)。另有 H5 390 新建账本五秒内未关闭对话框，`ledger.books.create` 未取得 HTTP 完成回执。四种版本历史均因上一步计划详情未关闭，导航点击被拦截。`928b027fa` 确认新计划读回并截图后，使用“关闭详情”退出且等抽屉隐藏。复测以上原失败点均通过。换卷后的通过不能证明时延问题已消除。
- `w576-ux12` Web 820 进入版本历史后新增一次中断失败，`w577-ux12` 单跑 1/1。详见 [A18](18-command-palette-q2a-dynamic-island-and-motion.md)。不把不同批次累加为全文件通过。

## 2026-12-29 · 候选包内提交与运行时标识

`673bc5915b603bb08a7202a5c4242d597deba27b`，Windows x64 的 `win-unpacked`，版本 0.0.23。沿用下节根构建、编辑器 CSS、Web、`electron-builder --win --x64 --dir --publish never` 与 ASAR 双投影核对。1047 项，共享 895。无签名，未发行。

| 本地文件 | SHA-256 |
| --- | --- |
| HUHU.exe | `f42bdbfe02f20b175e466747811db1eb77f9314884e855c6cca58c9f64d44a5d` |
| resources/app.asar | `3354dfe45774a94d431e36fe53b105b2fd801f9b29724a2bc835593b483fb448` |

首轮 `u566-lint` 发现严格模式重新赋值，`u566-types` 发现环境提交可能为空。改用共享提交检查和可规范化的局部路径，`u566c` 的格式、lint、根 TypeScript 项目、三份清单复验通过。检出 `7841d85b0` 加 `898971f86` 中的夹具改动。

故障注入只改预期 SHA 的末位，`w571-widgets-identity` 在 `checkPackagedBuild` 读回包内完整提交后按预期失败，临时资料库已回收。另两组传正确提交，均无跳过和重试。两份身份附件均来自包内 `out/build-info.json`，同时核对可执行程序、资源目录、版本与运行时显示的前 12 位。启动失败收尾和停服超时路径通过代码复核，尚未单独注入首窗失联与停服挂起。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w571-widgets-identity | 0 | 1 | 0 | `8e6102173fecce4dd6f806249bbd8d3ce291fa4cbddcb4a17de792db512d92ac` |
| w571-widgets | 2 | 0 | 0 | `1bc9344b829f6998deee42f76bda69e790e66dc4f1979df120f139b51646c5c7` |
| final571-packaged | 9 | 0 | 0 | `fec563dfae7af0e34784ce326d61b8930543b38266202b3a78948bc0eec0bb04` |

## 2026-12-29 · Windows 非发布目录包与 Web 权限

`73989d0ebce4d11e6550042aecd947d10be68013`，版本 0.0.23。隔离验收检出串行 `pnpm build`、`pnpm check:ok-css`、Web 构建、`pnpm --filter @huhu/desktop exec electron-builder --win --x64 --dir --publish never`、`node scripts/check-asar-contents.mjs apps/desktop/release/win-unpacked/resources/app.asar --projections apps/desktop/out/renderer apps/web/dist`。构建和内容检查通过，1047 项，共享 893。未签名、未生成正式安装程序。

| 本地文件 | SHA-256 |
| --- | --- |
| HUHU.exe | `078e5ee6cd037cde2cd7de1b840da488b138b9685f5192c8b561243376b5fd35` |
| resources/app.asar | `fadf91317d76d32bf0a4c3ac93ca32c650ceeb6d369d3de8361b8ceeefd3695c` |

`pnpm e2e:packaged --forbid-only --workers=1 --reporter=list,json`，独立桌面 9/9。另选 W05–W06 2/2，均无跳过与重试。含 SSH 回环、CLI/HTTP MCP、保险箱锁定时读邮件与备份还原。见 [B15](../../2026-12-22-git-graph-and-vault-files/evidences/15-card-settings.md)。不替代正式发行或版本化候选。

## 2026-12-29 · 07:53 Windows 自有测试首败

`c9c7952d414e9198f74b49ed0788e6fa7110d9e2`，独立桌面，干净的验收检出。`final488-test` 执行 `pnpm test --maxWorkers=1 --minWorkers=1`，退出 1。Node 210/210。Vitest 用时 5109.15 s，746 个文件中 720 过、3 败、23 跳。7,560 例中 7,422 过、2 断言失败、2 超时、134 跳。另有 1 次工作进程 `onTaskUpdate` 通知超时，无法据此断定具体用例，仍须同版全验。最低可用内存 31.953 GiB，C、D 卷最低可用 40.393、219.082 GiB，NTFS 无 inode 数。日志 SHA-256 `bfeefaa3c97eb03ccde224f092cbe08ad0965fd47cdf2ad517a819a756f8cf69`，错误流 `deeefdeebfa20850635eaf2688e7bb0e0749053ec3152a0952e47178cd1d93c7`。

| 首败 | 核实与处理 |
| --- | --- |
| HomeCLI 外部会话 5588 ms、日期依赖 14869 ms，均限 5 s | `c5f9c499a` 把四千余个合成文件放在用例准备阶段。`7dfa5a5de` 在检查前读完整目录，仍解析逐文件实际导入。操作断言保留 5 s。 |
| 模型结构和用量上限各收到 network | 本机 IPv4 动态端口 1024–15000，与 Fetch 禁用端口相交，首跑未记录具体端口。`d6691779c` 的合成地址 10080 反例 `u535-red-model` 同样返回 network。`d02673fd4` 复用 `listenHttp` 和 `closeHttp`，更换监听端口后仅消费一次请求。 |

`72697337e` 主检出，`u537` 定向执行各文件，`node node_modules/vitest/vitest.mjs run <文件> --maxWorkers=1`。含格式化后的三份测试工作区差异。插件历史 18/18、日期 2/2、模型 11/11、知识遗忘 4/4、知识摄取 12/12、菜单 14/14、功能样式 4/4、标签 12/12。追加 5 份知识测试，任务执行 3/3、维护 1/1、Wiki 15/15、归档计划 10/10、用途 2/2。合计 108/108。主检出另有非本轮的 README 编辑及未跟踪文件，不入本次提交。

## 2026-12-29 · 完整 Windows E2E 首轮结束

`c9c7952d414e9198f74b49ed0788e6fa7110d9e2`，独立且干净的验收检出。`final488-e2e`，独立桌面，`pnpm e2e --forbid-only --workers=1 --reporter=list,json`，单 worker、无重试。00:55 至 06:19，1,633 项，1,195 过、49 执行失败、2 用例超时、387 跳，退出 1。超时为手机浏览器 Notes 切换与启动页导览。另有 1 次 60 秒 worker 回收超时，最后一例是导览。最低可用物理内存 34.217 GiB，C 和 D 卷最低可用 42.205、219.657 GiB。NTFS 无 inode 计数。JSON SHA-256 `fb43371418a4d286285de1887b9f70baa69eb9f59463d474c56350da6ed0c66b`。

[各项首败和修正](../../2026-12-22-workbench-delivery-program/handoff.md)。同版分卷复验 `w526` 各一项，冷启动两盘均超 3000 ms。C 盘导览通过，D 盘关窗及回收超时。D 盘同步成功并回读两个客户端，C 盘首次确认仍拒绝。未重新发送未知结果。首轮 51 项失败与超时未用复验冲销，跳过的指定环境、性能与包内场景单列。待核对自有套件、修复后复验、平台与性能门槛。

## 2026-12-29 · c9c7952d4 的 Windows 解包和上游用例

`c9c7952d414e9198f74b49ed0788e6fa7110d9e2`，Windows x64，独立桌面，干净检出。按本页 1a5d3b158 同命令串行执行 `final488-bundle`、`final488-asar` 和 `final488-packaged`。桌面解包与 Web 投影符合清单，ASAR 共 1047 项、共享 894 项。0.0.23 未签名本地包。9 个实包操作均通过，零重试、零跳过。按本次测试库、名称和终止状态回收遗留 HC 终端。

- `HUHU.exe` 246634496 B，SHA-256 `36fce2fe16e2d390e84dc715334f248b7ec1ca1dedd966a7e1d46f1e5d4c5f57`
- `resources/app.asar` 17156051 B，SHA-256 `f6aad35cd44189ab00c26fcd307a9b47d3f611aba8f8cb3dfb8a0ca12916823f`

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| final488-packaged | 9 | 0 | 0 | `18009aaab1a1c124fce114a1b49eb760aefeb1369454c02e9c24ffe25c647975` |

`final488-vendor` 执行 `pnpm test:vendor`，539/539 个文件通过。9210 项中通过 9204、失败 0、跳过 6，退出 0。ok-node 通过 4168、跳过 4，ok-app 通过 5036、跳过 2。执行文件数和类型扫描中的上游文件总数 552 分列。`packages/editor/test-results/vendor.json` 的 SHA-256 为 `23c8c77cb1472cda8ac5da6732d03434e90998b3ed5ab511e7ab332050270edd`。

- `git-repository.test.ts` 有两个非 Windows 权限场景，不可读的 Git 公共目录指针与无权访问的祖先。
- `terminal-launch.test.ts` 两次 PowerShell 解析器回读因当前 PATH 无 pwsh 跳过。Windows PowerShell 5.1 不提供夹具要求的 `-EscapeHandling EscapeNonAscii`，需使用 PowerShell 7。
- `shared.dom.test.tsx` 与 `trailing-affordance.dom.test.ts` 的上游菜单键位和编辑器预留区各显式跳过一项。保留原始声明。

## 2026-12-29 · 第二轮全量单测与文件树修正

`1a5d3b15809688267bd76427ba4b1091834a954d`，Windows 独立桌面。2026-12-28 23:06 至次日 00:22，`final481-test` 执行 `pnpm test --maxWorkers=1 --minWorkers=1`，退出 1。Node 210/210。Vitest 746 文件中 722 过、1 败、23 跳过，7558 项中 7423 过、1 败、134 跳过。核对前轮 16 个失败及两个未捕获错误，本轮均未再现。原 Node 工程检查 3 项已在 210 项内，Vitest 不再重复收集这个文件。输出摘要 `7dcff29dbeb3b2dbe4ff58a610be6d826544a06bc04b6ccc3e34a3d57693f050`，错误输出摘要 `81d911d16a5ba93cce7ae66128055165d20ccf71d044dd86eba3f0e2c581cbb6`。有 React 测试环境警告。未把跳过算通过。

唯一失败为 `packages/ui/test/file-tree.test.tsx:215`。日志显示末行已挂载，但没有产生将它滚入视口的调用。首帧前的焦点与滚动反例、修正及定向运行详见 [A15](15-design-system-v2-themes-and-typography.md) 和 [B02](../../2026-12-22-git-graph-and-vault-files/evidences/02-commit-diff.md)。`1a5d3b158` 上没有执行上游或完整 E2E。新候选 `c9c7952d414e9198f74b49ed0788e6fa7110d9e2` 另计。

## 2026-12-28 · 1a5d3b158 的独立桌面和实包

`1a5d3b15809688267bd76427ba4b1091834a954d`，[14 项本机检查](23-repo-gates-ts-coverage-and-ci-sharding.md)通过。`final481-bundle` 用 `--win --x64 --dir --publish never` 构建 Windows 未签名解包目录，`final481-asar` 逐项核对桌面与 Web 投影，条目 1047、共享 894，提交和 0.0.23 匹配。未安装或发布。文件摘要只适用于本次解包目录。

- `HUHU.exe` 246634496 B，SHA-256 `92630f99899e5f6f7d986944f20017f3cefda7a098ec5be56286c1c1151ec0c5`
- `resources/app.asar` 17156051 B，SHA-256 `1f76bc3984f23e2e7460d7f9945fe1a438df9a50d8c2c62626242d5304440e24`

沿用本页 final474-packaged 的命令，`HUHU_PACKAGED_EXE` 指向新产物。Windows x64 独立桌面，Playwright 1 worker，9/9，无跳过、失败或重试。回读两卡移除取消与整板保存、原生监听改名、SSH 回环、派遣回执、保险箱锁定下读取邮件及新库还原等。按测试临时库、名称和退出状态回收本组已结束 HC 终端。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| final481-packaged | 9 | 0 | 0 | `fa841422cc55d130df4f345efdb85a63cd8cd820fc07c6ef1042bac8838d4325` |

## 2026-12-28 · 首次全量单测失败与修订

`5aa8f86bc7176844bf2e6f22fab50ea9b785da9f`，Windows x64 干净分离检出，独立桌面，21:24 至 22:40。`final474-test` 执行 `pnpm test --maxWorkers=1 --minWorkers=1`，退出 1。Node 207/207。Vitest 747 文件中 711 过、13 败、23 跳过，7558 项中 7408 过、16 败、134 跳过。另有两个未捕获错误。日志与错误输出的 SHA-256 分别为 `5e444c507580e2e70ad2f8ab15c10e970d90d287c05bcb0bd239396317a11a96`、`11aaa40875c0ab5ce168cb3808f16479cc51a4cf18868d3a67e49a00b2ad5d71`。原始文件在 `temp/skills-hub/dev/2026-12-26-delivery-0948/`。此提交未再启动上游与 E2E。

| 范围 | 原因和处理 | 定向复验 |
| --- | --- | --- |
| 同步 | [A22](22-versioning-explicit-git-sync-and-backup-polish.md)，`858794000` 解决 Windows 长路径 | u478-sync、conflict 共 2/2 |
| 桌面剪贴板和动效 | `a47a4edf6` 补齐 Electron 的 `app.once` 并断言真实处理器已注册。滚轮轨迹需在同一回调里先记录图片位置再反馈，负例保留 | u476-clip、wheel 共 13/13 |
| 入口与资源 | 对照三次源码模式打开、首页样式实际导入、双端 Vite 配置，按同一 Windows 路径口径判断三个编辑器依赖 | u477-host、widget、vite、preview-edit、node-property-panel、raw-mdx-view 共 11/11 |
| 工作台、SSH | 测试保持引擎身份，提供授权并检查按钮可用。源码读取使用 Node 文件 URL | u477-motion、u478-dir 共 25/25 |
| 账本 | 原断言在模块崩溃后仍通过。增加目标总览存在的断言后，u479-red-ledger、u479-ledger 先后暴露期次与账户资料缺失。`15d6fad54` 按真实结构返回数据并等待菜单交互 | u480-ledger、u481-ledger 各 8/8，末次无边界报错与 act 警告，只计末次 |
| 编辑器工程测试 | [A23](23-repo-gates-ts-coverage-and-ci-sharding.md)，单一执行器负责对应文件 | u479-node 共 8/8 |

定向运行基于 `4ac8c37ce` 加对应提交前差异。Windows 独立桌面按文件串行 `node node_modules/vitest/vitest.mjs run <文件> --maxWorkers=1` 共 59/59，另有 Node 8/8。按命令和两个日志摘要核验。第一个未捕获错误已在剪贴板测试复验。第二个为 `onTaskUpdate` 超时，日志未定位到具体文件，未调整超时、跳过用例或把定向通过算成全量通过。以新候选 `1a5d3b15809688267bd76427ba4b1091834a954d` 单独复验。

## 2026-12-28 · Windows 未发布实包

`5aa8f86bc7176844bf2e6f22fab50ea9b785da9f`，同一干净分离检出，Windows x64 独立桌面。全仓类型、lint、格式、knip、构建和额外检查见 [A23](23-repo-gates-ts-coverage-and-ci-sharding.md)。沿用 0.0.23。未安装、签名或发布。

- final474-bundle 执行 `pnpm --filter @huhu/desktop exec electron-builder --win --x64 --dir --publish never`，Electron 44.9.1。只有 Windows 解包目录，其他平台的可选依赖提示保留。
- final474-asar 执行 `node scripts/check-asar-contents.mjs apps/desktop/release/win-unpacked/resources/app.asar --projections apps/desktop/out/renderer apps/web/dist`。条目 1047，共享资源 894，版本与提交匹配，投影一致。
- `HUHU.exe` 为 246634496 B，SHA-256 `c116116a917fdc3779d4620a20c8dd7e314bba4ffe20f664e1e1bec9f6c4a816`。`resources/app.asar` 为 17155978 B，SHA-256 `4a84004f248cd5d91b57582bee76475c555f6dfb8853ee8edc4fd26033c5f081`。以上只标识这次本地产物。
- `HUHU_PACKAGED_EXE` 指向该目录下的 `HUHU.exe`。`pnpm e2e:packaged --forbid-only --workers=1 --reporter=list,json`，单独输出路径。三份命令回执提交一致，退出码均为 0。Playwright 无跳过、无重试。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| final474-packaged | 9 | 0 | 0 | `ab5564b7429166cf6d47714b24b96e4b224fb1464a892af09827d30982277d18` |

从通知已读与回焦、笔记任务及导出、Space 初次准备与 shell、随库技能和 CLI、两张卡片保存、原生目录监听、SSH 回环、自动化派遣，跑到 CLI 与 HTTP MCP 逐项授权。最后一项检验保险箱锁定时模块仍能用邮件凭据，完整备份换库 ID 和应用配置后仍可使用。该组与发行环境专有用例分列。测试留下的已结束 HC 会话按本次临时库和会话名核对后回收。

## 2026-12-28 · 公开手册与实机例图

`c53390465`。独立审查原 26 张 PNG，6 张使用旧顶栏，3 张通知图缺当前把手或窄屏布局。另重拍同组档案图标。逐图查看后按原始字节采用 10 张，均来自临时资料库。通知使用无头 Chromium，插件、选文批注、模板、档案类型和详情、账本与报表使用 Windows 隔离桌面。HomeCLI 两组旧图标明为模拟的组件演示，未列为实机凭证。更新档案操作、触屏关闭、MCP 服务与单项开放、技能文件权限和各组截图来源。

核对根 README、docs 下 workbench、mcp、linux-server 以及 skills 内 8 份 Markdown。128 处本地引用均可达，含 34 个标题锚点。图片引用 27 处，共 26 张，零缺失、零闲置。检查 PNG 只含 IHDR、IDAT、IEND，无多余尾部字节。示例图未见真实路径、身份、登录令牌、口令或私人会话。13 处外部引用未作联网可用性检查。随包技能、命令行和备份的行为范围见本报告下方各轮。安装包检查单列。

`pnpm e2e` 串行 1 worker，0 重试。`5fd82a7be` 的 notification-island、visual-audit 两张账本示例、screenshots 宽屏四项与 safe-tags 选定表单。旧采集方式的账本有提示遮挡，不采用。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w468-island | 1 | 0 | 0 | `0825cacdb252b61309304b75b5d8826f7c69883be30f1a3d65639071261544d9` |
| w468-ledger | 2 | 0 | 0 | `832075be23141b51bece7e1bdfd91b97825bbe62b0d36d4fb02923277154b5d8` |
| w468-shots | 4 | 0 | 0 | `9a7c90cd1a675ae0fa581645c75caa604ac7cdbdc0bc946e46a5751393d2702b` |
| w468-safe | 1 | 0 | 0 | `14d71f047d0c37d044ee8068eb67de91ecd35c8e19f24d961b777929a659ca1c` |

`daa2f488a` 仅叠加脚本，沿用 `5fd82a7be` 产品。笔记、档案通过。报表用名称查找同时命中可见标题和隐藏表头，严格模式拒绝。另复验抽出的评论助手。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w469-public | 2 | 1 | 0 | `8a4798acbb2c4c13fbe48a0baf4d3a3d9493ce036345baface4253096eb95033` |
| w469-edge-rail | 1 | 0 | 0 | `794528a0135c92ca7dd7a832797448fc2ec7e49f6a30ea91801320f50fca31ce` |

`8fc3b8d4a` 按标题角色复验，选择正确。查看总览发现测试账户的期初日迟于前六笔，只有最后一笔计入余额。该轮两张图均未采用。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w470-public | 1 | 0 | 0 | `8cc26a7a41a84f75d384fd45698ff1d2af8f63f7164ced681da56b1f539427e4` |

`41f97b35c` 沿用 `8fc3b8d4a` 的构建。按第一笔的业务日设现金账户期初，七日分列流水，实际读取收入 665 元、支出 196 元和现金余额 469 元。显式选近 30 天并验证画布，月初也要求每日图。另复跑桌面与 Web 图表下钻、档案双栏和组合 02 的任务断线撤权与自定义档案读回。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w471-public | 1 | 0 | 0 | `5a26d4b4100c72033adaa9b2fc3c6a7958005382c11491aa7ef14dec1ba58023` |
| w471-chart | 2 | 0 | 0 | `c996c451e9afcc087dddf01ced8ff9c19e43b4eab40b98687b52317a3e31f5c1` |
| w471-archive | 1 | 0 | 0 | `1bbdb4a36c737e62cbe37992b5b7de30ce81617c36192a7db41df0886debf96a` |
| w471-sync | 2 | 0 | 0 | `623020723d7650c23bfcdfb8eb9457e759aa160e9050ecdf65d6bbc7847a67e0` |

## 2026-12-28 · 数据与存储实机图

`b1c376ea1`，Windows x64 独立桌面，1440 × 900。`pnpm e2e tests/e2e/screenshots.spec.ts -g 数据与存储四个分区 --workers=1 --forbid-only` 1/1，0 重试。使用山海笔记示例资料库。逐张核对文件筛选及预览、索引统计和未完成的操作、对外分享和 SSH 提示、存储规则的目录与保留条件。按原字节放入 [工作台图解](../../../../../../docs/workbench.md)，文件名分别为 storage-files、storage-index、storage-sharing、storage-rules。没有真实账号、密钥或机器上的绝对路径。通过场景与首败见 [B14](../../2026-12-22-git-graph-and-vault-files/evidences/14-storage-layout.md)。仅覆盖上述四个状态，不能替代其他宿主、安装包和全图复核。

## 2026-12-28 · 分享包、随库凭据和离线手册

`7c2f81e82` 修正导出和分享确认中的 SSH 范围。`b271a6b87` 同步 README、技能目录、内置插件开发说明、huhu-guide 与其 CLI、MCP 参考。区分独立 Web 的 `apps/web/out/standalone` 与双入口构建的 `apps/web/dist`，区分看板草稿、应用更改、未决写入回查和实际提交。图解与 MCP 手册区分本机备份、分享和关闭应用后复制完整库。实机复验按 [B14](../../2026-12-22-git-graph-and-vault-files/evidences/14-storage-layout.md) 与 B15 分列。

Windows 独立桌面，`9f94be6e9` 主检出叠加上述变更，u453 系列。`node node_modules/vitest/vitest.mjs run <文件> --maxWorkers=1` 逐文件执行。vault 与 engine 的 bundled-skills 各 1/1，cli.test 按便捷命令选中 1/1。storage-package-progress 2/2，module-credential-host 4/4，SSH 两个文件分别按完整备份换设备和解锁材料选中各 1/1。共通过 11，按名称未选 40。`node --test --test-concurrency=1 scripts/ui-author-fixtures.test.mjs` 7/7，`node scripts/check-plugin-manifests.mjs` 为 10 插件、684 能力无漂移。定向格式、lint、工作台与根测试类型检查通过。

干净检出 `0f092cc79` 已复跑桌面和 Web 构建、行数与编译后 CSS 门禁。公开示例图、完整同版套件和正式制品尚待单独核验。本轮只在临时资料库操作。

## 2026-12-28 · 滑尺、提醒和自动化计划

`b8359cfe2` 根据 TimeArc、任务提醒与自动化计划真实表单更新工作台图解和 huhu-guide 入口及 CLI 手册。区分滑尺预览、完成和所在表单的保存，补充 19:03 精确输入、吸附、整点、键盘和夏令时。w404-arc、w404-arc-web 验证的是 `5922b0981` 的运行界面。Windows 主检出 `aba2212e4` 加手册和样式差异，u408-bundled-vault、u408-bundled-engine 分别执行两个 bundled-skills.test.ts，各 1/1。检查技能读取和逐字节修复，未替代最终离线手册、公开图和全量验收。未修改用户库。

## 2026-12-28 · 树工具栏和随包手册

Windows 主检出 `d8fa61d70` 叠加手册调整。核对 NoteExplorer、ResourceTree、显示规则文案和提交图谱，区分文件树的全部收起和档案的全部展开，补暂显、标签筛选、逐行移除、图谱父提交和 HomeCLI 只读范围。核对 README、工作台图解、随包指南入口、cli.md、MCP、示例和离线拼接入口。未改动用户库内安装副本。

逐文件执行 Vitest。vault 和 engine 的 bundled-skills 各 1/1。cli.test.ts 的便捷命令场景含实际安装及 `--skill`，首次 D 盘临时目录超过 5000 ms，清理另报 EPERM。原时限和断言下换用 C 盘临时目录后通过 1/1，17 项按名称未运行。原测试覆盖手册拼接和基础内容，新增措辞按界面和源码人工核对。

原票：[同名任务](../tasks/24-docs-skills-sync-and-final-acceptance.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：not ready（非当前已通过）。原要求：同一最终产品全仓+E1-3+原型真实三宿+发布资产+知识复盘和工作树清理。
- 当前具体收口：39票没有本批同一终验产品全绿记录；f542有五质量红、三普通scope红和17个实际宿主case未跑。5ebc只是后续冻结候选，不带正式 main 两次推送或发布凭证。等待39票原验收、A23、原型真实组合、复盘与交付终点。

## 实际来源与分支边界
- 本次分支索引未发现能准确归属于原票的专有 feat/fix ref。共享来源与原入口如下，不借其它票的名称签证。

## 已执行与未执行的真实入口
- #483 无本票独立真实阶段；其它票 scoped pass 不能补齐本票。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：完整原票清单、一次性普通CI与非发行候选安装包。
- 原后续缺口（历史记录，不替代已知新事实）：等39与两原型及所有噪音清理/两推、真实发行门；禁止把历史绿拼终验。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 实机与边界复验

部分。已按 Windows 实机更新启动、导航、工作台和 MCP 四图。缺同版全套与组合验收、知识沉淀、主线推送、发行和分支回收。 见Windows 回执。

## 2026-12-27 · 15:29 受限索引、同步观察与 Windows 目录包

9f7099917 的 CLI 手册补文件投影、索引计数、操作范围和版本核对。CLI 构建及离线 `--skill` 与技能正文、CLI、MCP 源文逐字匹配。便捷命令首次 5000 ms 超时，仅改临时目录后原限 1 过、17 未选。桌面包在此前生成，随包结果另验。

3f7ecf09e 本地未发布目录包四项均过。离线脚本读取手册并逐文件对比 Vault 内随包技能，`vault.info` 先开放再实调。SSH 使用合成回环主机，未连接用户设备。

## 2026-12-27 · 15:45 · 桌面包原生文件监听、编辑器样式重放与项目历史撤权

3f7ecf09e Windows 仓库外目录包补验。锁定时的邮件和 MCP、备份还原和原生监听通过。外写笔记可检索，改名后原路径消失，新路径及文件正文与 API 一致。 夹具检查覆盖 d61c8d944。独立引擎夹具改为提供随包技能目录，Linux 仍须最终工作流实跑。

## 2026-12-27 · 16:23 · 工作区和推送回查、目录撤权与实包看板

Windows x64 仓库外目录包 `3f7ecf09e`，按 eaf77a8f0 的实际宽高与整板用例通过，使用独立桌面和合成资料库。常规与凭据校验使用明确分组，缺项、重复、替换和跳过一律拒收，见清单及工作流检查。尚缺正式同版实包及三平台工作流。

## 2026-12-27 · 17:48 · 文件树抽屉菜单、界面职责和手册

Windows 独立桌面采集在 dfe301542 上仅覆盖公开示例用例。已检查标签筛选后弹层收起、笔记属性日历显示当月和“已选”按钮，关闭后正文不变。实际查看 1440×900 合成资料库原图后更新 docs/screenshots/filter.png 和 date.png。73ab43b46 经 02d0e5692 合入，样例、整板保存覆盖、单页与选区复制范围、图片入口、提醒核对和键盘调时均更新。脚本格式、行数及静态检查通过。
