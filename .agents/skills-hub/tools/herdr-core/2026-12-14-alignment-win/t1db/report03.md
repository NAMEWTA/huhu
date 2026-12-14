# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1db（Windows 本机默认 Core，HC_TERMINAL_ID、topic.md 和 manifest.tsv 的 active 行与派发单一致）
- task — task03.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1db\task03.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1db\report03.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\17-integration.md 及同目录 04-notes.md、05-tasks.md、06-inbox.md，留给 Lead 更新
- 执行结果 — done（交回 45 个 P7 桌面入口的用例，均未执行，产品结果待 Lead 验收）

## 成果与运行指针

工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki，分支 alignment/wiki。父提交为派发基准 bca68c3e13a742d0dea4b20775ea6b038aa88ab0，本地提交 3e947b7935506d13d42d9b51570b613307e6ff34。提交仅新增 tests/e2e/workflows/p7-knowledge.spec.ts，交回时工作区无待提交项。未改产品、公共夹具或业务报告，未合并、推送、清理或再派发。观察通过终端和本回执交回，无附件。

按主树 U17 入口表、组合 02 和当前产品代码编写，参考主树 u04-notes、tasks-layout、tasks-ux06、inbox-u06、workbench-pages、wiki-first-build 及 p7-web 用例。前端相关工作先按主树 zh-modern-web-guidance 执行 search 和 retrieve。以下是代码覆盖清单，尚无实测结论。

| 分组 | 数量 | PNG 与 JSON 共同使用的入口键 |
| --- | ---: | --- |
| U04 知识库 | 20 | notes、notes-editor、notes-read、notes-source、notes-all、notes-favorites、notes-daily、notes-tags、notes-wiki、notes-memory、notes-archives、notes-directory、notes-person、notes-new、notes-new-folder、notes-template、notes-context、notes-json、notes-pdf、notes-pdf-find |
| U05 任务 | 14 | tasks、tasks-filter、tasks-folder-new、tasks-create、tasks-detail、tasks-completed、tasks-calendar、tasks-target、tasks-undo、tasks-folder、tasks-folder-menu、tasks-graph、tasks-empty、tasks-collapse |
| U06 收件箱 | 11 | inbox、inbox-filter、inbox-create、inbox-read、inbox-edit、inbox-task、inbox-note、inbox-archive、inbox-bulk、inbox-organized、inbox-archived |

用例复用 openApp、withPluginChoices、engineReady、call、文件树、PDF、wikiModel 和 a09 的 screen。每条工作流用独立临时资料库，在 Electron 开发构建中操作真实界面。开启采集后每个入口写入 HUHU_P7_DIR 下的 <入口键>.png 和 <入口键>.json，拒绝覆盖。JSON 记录实测视口、DPR、主题、明暗模式、密度、字号、横向滚动宽度、入口控件矩形、控件焦点与坐标，相关步骤另附对象 ID 或路径。通过 Playwright 定位文件树 Shadow DOM。目标为 1440 × 900、DPR 1、claude light、default、14px。采集开关关闭时按 P7 约定不运行。开启后缺目录参数、写入冲突、定位或读回失败都会报错，重试数为 0。

- U04 用旅行书单核对编辑、阅读、源码、写盘与再读，检查星标、标签、日记、模板、文档菜单、JSON 和 PDF 查找返回。档案走通讯录 → 张三，核对字段、校样目录、清单及校对纪要。Wiki 经产品编译和引用来源回读，记忆按 ref 读取。
- U05 用山海计划、子分类和任务依赖检查筛选、详情归焦、完成预览与撤销计数、已完成记录、日历、录入位置、分类及图表返回。按 ID 核对任务、版本、目录和依赖。
- U06 及组合 02 桌面部分检查筛选、完整编辑、状态切换和批量归档还原。快速捕获展架记录后，让引擎实际完成转换，只截断首次成功回执，再从界面核实原转换。重试前后对照唯一任务 ID、来源、计数、目标详情和返回。笔记以稳定 ID 对照 notes.list 和磁盘正文。档案先取消展架转换，再取另一条收件转入自定义通讯录，核对重名拒绝、字段及 index.md 正文写回、子目录笔记与普通文件、附件拒绝与成功、返回原收件及未误归档。

## 阻碍与接续

交付用例无阻碍，45 项均待实际运行和逐图比对。文件树的“新建笔记”直接创建无标题文件，notes-new 采集工作台快捷操作的同名表单，并另查文件树直接创建的落盘结果。素材优先沿用 P7 的旅行书单、山海计划、展架和张三。日期随运行日按 Asia/Taipei 计算，收件来源使用产品支持的值。Wiki 使用已有本地模型夹具提供铜湾材料的提取结果，未接外部模型。实际编译、导航和读回均走产品。未用原型页面代替产品。

本文件只覆盖 Windows 桌面标准视口和显式启用插件的流程。组合 02 的插件默认及重新停用、独立 Web / 触摸端同 ID 联动、断线回放及撤权、跨端附件权限、窄屏边界、逐帧动效和千条性能样本仍由 Lead 结合对应任务另验。本轮无像素一致性、权限覆盖或性能结论。

### 未运行项

按派发单由 Lead 独占验证额度。未安装依赖、构建、打包、执行单测、类型检查、lint、Playwright、截图或其他验证，未生成产品 PNG / JSON。选择器、焦点、计时、Windows 视口和实际结果都待验。流程内若前置动作失败，后续未产出入口仍应标为缺证。

### 待 Lead 验证命令

待整合本提交与主树产品后，由 Lead 在验收检出根目录核对资源和独占额度，使用同一候选版本的桌面开发构建。若尚无对应开发构建，先单独执行 pnpm build，完成后再串行运行以下 PowerShell 命令，免打包。

~~~powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
$env:HUHU_P7_CAPTURE = '1'
$env:HUHU_P7_DIR = Join-Path $env:TEMP ('p7-knowledge-' + [guid]::NewGuid().ToString('N'))
Write-Output $env:HUHU_P7_DIR
pnpm e2e tests/e2e/workflows/p7-knowledge.spec.ts --workers=1 --retries=0
~~~

按上述入口清单逐项核对 45 对 PNG / JSON、断言结果及 U17 参考图。重跑用新目录，保留失败记录与缺项。由 Lead 在原业务报告记录证据、差异和处理决定。

## Lead 验收


Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/17-integration.md)。
