# B05 · B05 在原编辑器比较当前文件 · 验证进展（未签收）

## 2026-12-29 20:52 · 从任务进入原位比较并处理外部改写

`b933a4e0a`。用任务可编辑正文进入已打开笔记。比较未保存内容、外部改写后返回，核对反向选区和偏移、未落盘正文。明确选择后只写一次，版本与实际外改回读一致。任务正文和版本保持。实机复验与摘要见[编排证据](../../2026-12-22-workbench-delivery-program/evidence.md)。

## 2026-12-29 · 桌面、Web 和两个手机宽度的检查点

`f1bb10b0f` 的 `w613-ux12` 在干净 Windows 独立桌面连跑四条版本流程，4 过、0 败、0 跳过。四次各有且仅有一个命名写入响应，均选中并由所有者读到唯一检查点。原始失败及逐项时点见 [A24](../../2026-12-22-product-perfection-overhaul/evidences/24-docs-skills-sync-and-final-acceptance.md)。未用此结果代替原编辑器中的未保存内容、任务跳转、撤权或清理保护。

## 2026-12-29 · Web 820 检查点写入和所有者回读

`w598-ux12` 四种窗口 3 过、1 败。Web 820 尚未出现已选检查点。`a975fcf89` 只在用例中追加观测，原五秒选中断言和实际触控路径不变。`w600-ux12` 选择 `关键流程 web-820 .*versioning$`，Windows 独立桌面，测试库，1/1。`history.checkpoint` 唯一请求在按键开始后约 77 ms 发出，1890 ms 接收完，分页历史 2496 ms 接收完，3000 ms 已选中并显示比较。由库主再读同一文件时间线，3427 ms 核对到唯一命名检查点。此前失败未记录请求结束时间，不以单次结果归因。未使用第二次写入探测结果。
| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w600-ux12 | 1 | 0 | 0 | `13e7ea8354aa9bb31d2482fabdca7296a70db21edfc1ad8e27e3b0bfe4a0f0fd` |

## 2026-12-29 · 两个入口的时间线刷新

`c3ccbadd1` 在笔记文件变化或命名检查点写入后刷新普通时间线与分页时间线。版本页的命名保存不再因独立项目 Git 状态查询而一直等待。验证包含分页锚点、其他资料库、空回执、版本冲突与重新保存。逐项记录见 [A22](../../2026-12-22-product-perfection-overhaul/evidences/22-versioning-explicit-git-sync-and-backup-polish.md)。未用定向用例替代选区和未保存内容的跨入口终验。

## 2026-12-28 · 原位比较与撤销权限

Windows 独立桌面 `75c7f1b82`，命令、筛选、计数和原件摘要见[组合旅程复核](../../2026-12-22-workbench-delivery-program/evidence.md#组合旅程复核)。w385-doc 8/8。实时预览、源码、阅读比较均保留当前编辑位置。任务两个入口打开同一页，比较未保存正文后返回原选区。版本插件停用和切文档不回闪，Web 撤回证据访问时仍可读当前文件。遗忘后旧检查点不可恢复，Web 项目提交读取途中撤权换主体无残留。

## 2026-12-28 · 组合 3 跨入口、同页比较与保稿

`9416cb6ac9e7bd02d8ac1789c73b27b10cbcfc08` 在 `47321ff90` 上只修改了测试键位，使用该版两端构建。Windows 独立桌面，Playwright 单 worker，knowledge/note-timeline.spec.ts 按“组合 3 同一任务正文”运行 1/1，未延长超时。真实任务正文跳转、历史与保存版本比较、同一节点的选区滚动恢复、撤销和重做通过。切到旁文后由 tasks 的相关资源重开同一草稿，恢复后执行隐藏、筛旁文标签、清空显示规则和清除筛选，工作稿、磁盘、任务修订、HEAD、index 及写入记录均已核对。提醒、撤权和断线仍按各自的证据范围核验。

## 2026-12-28 · 组合 3 首轮

Windows 独立桌面 `47321ff90`，单 worker 运行 knowledge/note-timeline.spec.ts 的“组合 3 同一任务正文”。0/1。真实任务正文进入同一路径，分别与 Git 提交及保存检查点比较，未保存尾字、活动标签、原节点、选区和滚动均通过。撤销后使用小写 Shift+z 的组合键，5000 ms 未读到重做文本，尚未进入相关资源、重开草稿与标签筛选步骤。CodeMirror 对可打印字符先按 event.key 分派，y-codemirror.next 在 Windows 提供 Ctrl+Y。`9416cb6ac` 按宿主发送重做快捷键，保留原草稿、磁盘、HEAD、暂存区和任务修订断言。

## 2026-12-28 · 组合 3 比较中撤权与遗忘

Windows 独立桌面，干净分离检出 `82be8685b`。Playwright 单 worker 运行 tests/e2e/knowledge/timeline-authority.spec.ts 4/4，无失败、跳过或超时。桌面比较时停用插件并切文档，受邀 Web 收回证据权限与项目读取在途撤权换主体均通过。桌面遗忘使用旧检查点和合成记忆共有的正文。先确认可比较，再暂缓第二次读取的真实响应，按修订遗忘后比较窗关闭。放行旧响应没有回闪，旧检查点的读取和使用有效版本恢复均为 NOT_FOUND。同路径其余检查点、当前版本及磁盘文本保持原值。此项未覆盖后台物理回收。

## 2026-12-26 Windows 定向复验 · d84f7b3a44f833b7e6be5757fed1ef92dd63831c

Windows 隔离桌面 tests/e2e/knowledge/note-timeline.spec.ts 四项通过。真实 Git 改名历史在实时预览、源码、阅读三种模式分别比较未保存稿。同任务正文和相关资源进入同一页，历史比较退出后返回原选区。四项分别耗时 45.803、16.298、13.468、56.888 秒，失败、跳过均为零。与 A07 离线、失权和遗忘流程的同版组合仍需核对。

原票：[同名任务](../tasks/05-note-timeline.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation partial（非当前已通过）。原要求：当前文稿/保存历史，改名+来回焦点保稿，现有统一历史。
- 当前具体收口：#483 当前文档历史元数据7例 exact通过，不等于真实文稿与版本读取；旧#477聚合7/7但 exactInventory=false，不能说旧报告严格通过。原桌面/当前文稿真入口未跑。

## 实际来源与分支边界
- 实际本机 remote-tracking feat/b05-saved-timeline-20261225 → [959b42d68862e02ec2b3e28aa34b5282a1331125](https://github.com/NAMEWTA/huhu/commit/959b42d68862e02ec2b3e28aa34b5282a1331125)；tree 67eb984cf3a6b5ef0c16696020d2684c286c08fe；Git原始父链顺序 652bd66f0aa308eeffba1c3a418347a640825206；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [652bd66f0aa3](https://github.com/NAMEWTA/huhu/commit/652bd66f0aa308eeffba1c3a418347a640825206) 的普通测试登记：plugins/notes/test/note-saved-timeline.test.tsx, plugins/versioning/test/workbench-motion.test.tsx；登记不代表执行。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - unit-saved-timeline：passed；total=7，passed=7，failed=0，skippedOrOther=0；plugins/notes/test/note-saved-timeline.test.tsx（源码 SHA256 eab2c12b03b237b15514538a9267a1636764a40db87628e410e4dca6ef3fb085）。
  - unit-versioning-motion：passed；total=30，passed=30，failed=0，skippedOrOther=0；plugins/versioning/test/workbench-motion.test.tsx（源码 SHA256 d4512dc48597bd857b9c2aa78dc35a8ca3f858429b92ec06ef887214675bd3a8）。
  - browser-versioning-desktop：not run；原选择 1 项，实际0；workflows/versioning-ux11.spec.ts（源码 SHA256 39d9df857b538f67a3244729c7e739a5537c4d6a81788d6adff45b189e840d17）。
  - browser-versioning-saved：not run；原选择 1 项，实际0；workflows/versioning-ux11.spec.ts（源码 SHA256 39d9df857b538f67a3244729c7e739a5537c4d6a81788d6adff45b189e840d17）。

## 历史独立回执（用途受限，不替代当前）
[历史 Linux #477](https://github.com/NAMEWTA/huhu/actions/runs/51715831891) 总结 failure；产品 fe4fa6a76859cd9b51d3dff878534b32eda891b6，不是 f542 或5ebc。历史原件 SHA256 662feca7edb8bb4acc41f6f75e03f7089c70610ac4cecf6897e4e8be5cb121ff。仅引用已真实运行的范围：
- unit-saved-timeline：incomplete；total=7、passed=7、failed=0、skippedOrOther=0；exactInventory=False。
- browser-versioning-saved：passed；原见证 1/1；real Electron ordinary saved versions；exactInventory=True。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：plugins/notes/test/note-saved-timeline.test.tsx；plugins/versioning/test/workbench-motion.test.tsx；普通versioning-ux11:204。
- 原后续缺口（历史记录，不替代已知新事实）：A19/B05/A22衔接后补真实当前文稿+版本返回；不把旧两版快照冒为新原位。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 后续实际宿主回执（#532；此前历史缺口已部分实证）

[正式 Linux #532](https://github.com/NAMEWTA/huhu/actions/runs/51768171724)，QA edc6ac64cfa127c2f46584e98cde5aa5c832cdb6，真产品 c0b86639ea701726839359caa319d809b90824a1、tree 8a67a5ccb5b0466c3b9c5e02a001938b849657c2，原 artifact 260012B/63项 SHA256 ea13d9152efda1a40b21c34b87ef9e2bad5dfc33bf878e543baf367013aab6d8，CRC全过。

- B05 四个完整单测文件 **150/150**：document-session 138，note-saved-timeline 7，note-timeline 3，document-commits 2，均 exactInventory、零未处理异常/未选额外项目。
- 原 Linux x64 headed Electron/Xvfb 三模式 **3/3**（实时预览、源码、阅读），均 exactInventory/1次/零跳过/原owned child-exit；原真实 Git 仓库含改名前后和旁文件，当前仅原文稿的时间线，编辑模式有真实未保存字符及实际原选区、撤销、位置/焦点回归，无写入计划；原 HEAD/索引/磁盘与零 notes.save/history.restore/history.checkpoint 断言保留。阅读模式为已保存文稿对照，不冒称可编辑。三旅程有 HUHU 检查点的可见见证，实际比较对象为历史 Git commit，不冒称已直接点击比较 HUHU 检查点。
- #532 两条 A19 旅程不归 B05，三模式不等价全部 A19/B05 或 A24。此前#477 U14无历史文件保存两版、无Git仓库的全局历史原生见证只属于旧 fe4fa6 原宿；它不是当前文档详情里面直接比较 HUHU 检查点。#529监管124仍原失败历史，而非当前#532失败。

5f7fe0d97466f20773c8e49b82be9fc486aaecc2 含 c0b86639 祖先，不是同SHA复验。尚未完成的有价值独立真实入口：无Git的 Vault 中先建立 HUHU 命名检查点、保存新磁盘版本、关闭autosave后真实修改当前草稿，在原浏览器文档详情直接比较 HUHU 检查点，返回原焦点/滚动/选区/撤销且零写入；另切换文件/停放/撤权或晚到读的原生负向见证、恢复走A22已授权原语及忘记墓碑。现已有真实单测和旧全局轨迹，不将它们重复计作新原位GUI；后续按 D/P/U 原矩阵在最终同SHA两宿主证。源码计划和待取证仍不签整票。

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

无仓检查点对应 ffeb8be8d。历史对照中阅读模式只证明已保存文稿。窗口、撤权、迟到读和还原边界留待同版。

## 2026-12-27 · 11:07 原生标题栏、崩溃恢复和检索停放

原位历史 5/5。非 Git 文档检查点，Git 实时预览、源码、阅读三模式与任务关联跳转。对照未保存稿，保留原选区和落盘边界。未替代历史还原的权限及墓碑检查。

## 2026-12-27 · 11:31 计划导航、文档时间线与双仓库回程

改名首败由 Windows 不能创建控制字符文件名触发，未到 Git。实盘按平台选名，再统一核对 NUL 流、控制字符与拒绝旧名，修复后 3 过。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

三种模式与非仓检查点结合改名、原文档定位验证原位对照。历史探针 3/3。仍需把原文稿与历史恢复后的权限、遗忘操作一起核对。

## 2026-12-27 · 13:29 历史授权、附件重试和解包字节

比较页和丢权时的旧内容及晚到列表促成会话失效即取消读取、清空选择。初轮单测和第二轮保留旧 mock 缺订阅接口的失败。5d0d59af0 验证退订，保存历史 7/7 与双构建通过。桌面通过、Web 找不到源码框后，重挂载现场确认工作台恢复实时预览并保留当前正文。5277c7359 增验切回源码，双端 2/2。另见受控还原。

## 2026-12-27 · 15:45 · 桌面包原生文件监听、编辑器样式重放与项目历史撤权

用例检查、在途撤权。受邀 Web 在成功读到项目提交后暂缓第二次真实响应，撤回访问并在原页切换主体。旧路径、摘要和正文没有闪回。新主体仍可读当前稿，旧提交列表与详情均拒绝，Git 引用、暂存区与原稿未变。受管路径会触发整库 Git 约束，未据此推断单个文件的证据权限足以恢复项目历史。
