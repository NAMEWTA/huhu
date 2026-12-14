# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d7
- task — task04.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d7\task04.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d7\report04.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\06-inbox.md（交回前未见该文件，留给 Lead 维护）
- 执行结果 — done（U06 实施已交回，等待 Lead 验收）

## 成果与运行指针

- 工作目录 — D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui。已核对 HC_TERMINAL_ID、topic.md、manifest.tsv。
- 任务基准 — 501122e803a7a35a2d3dda2b357d06160ae5ddff。共享分支期间有其他提交，本次实际父提交为 228e1dd50ad9559e02151a941ded949dced51c4b。
- U06 提交 — 064e17bb7a291d31f07b784da29533d0c2405666。用 git -c core.symlinks=false commit --only -- 逐项列名，范围仅下列 7 个文件。未改后端、公共壳、全局样式、生成契约、其他分工或业务验收报告，未再派发、合并、推送或清理。
- 依据与观察 — 主树 06-inbox、J07、J18–J20、设计细则、D20、P7 收件场景和 V01 原失败记录。通过终端交回源码观察与提交指针，无附件。前端先按 zh-modern-web-guidance 执行 search 和 retrieve，复用现有表单、弹窗、输入法处理、分类和主从布局控件。未打开运行中的原型或应用。
- 收集与整理 — 页头加号调用壳层 useQuickActions 的 inbox.capture，与快捷键共用已挂载的 QuickCapture。保留单行收集和完整编辑草稿。写入成功后按返回 ID 定位待处理记录。筛选弹窗可同时提交搜索词和来源。行内整理菜单、右键和键盘提供对象操作，保留原滑动及省略号删除。
- 范围与刷新 — 按资料库隔离本地状态。选中详情、归焦和重排按记录 ID 处理。全选覆盖当前队列及筛选内全部可处理项，包含虚拟列表离屏项，排除待核实项。列表刷新与已选 ID 求交集。分组归档沿用成功项撤销，批量还原按关联状态分别回到已整理或待处理。按版本提交，失败保留可重试项并显示原因。删除复用 SystemDeleteDialog，列明对象和数量，按路径处理回执及系统回收站的二次确认。
- 转换 — 显示来源与目标参数。任务支持文件夹及到期日期，笔记支持保存目录，档案按类型隔离字段草稿，复用 ArchiveTypeDto 和 fieldValueProblem 校验文本、数字、网址及日期。提交前分页读取同级名称、复读模板并检查权限。只调用 inbox.convert 创建关联，待核实走 resume。按真实结果读取目标，已归档记录保留原目标链接。提醒沿用已有自动化入口。

### 提交文件

- plugins/inbox/src/ui/InboxModule.tsx
- plugins/inbox/src/ui/archive-destination.ts
- plugins/inbox/src/ui/inbox.css
- plugins/inbox/test/inbox-actions.test.tsx
- plugins/inbox/test/inbox-image-origin.test.tsx
- plugins/inbox/test/inbox-navigation.test.tsx
- tests/e2e/workflows/inbox-u06.spec.ts

## 阻碍与接续

- 当前提交无阻碍。档案转换的重名检查依赖 vault.list 和 archives.types.list。plugins/notes/src/engine/archives/service.ts 的 uniqueName 在重名时自动加后缀。已存在的可见重名由 UI 在绑定来源前拦截。检查完成后若另一写者抢占名称或更改模板，现有 archives.create 缺少原子拒绝重名与预期模板版本参数，仍需服务侧支持。另请核对受限用户是否获准列目录。
- 转换的档案标识沿用 Archives/<类型>/<名称>/。目标页使用原 requestOpenPath 目录入口，回到收件箱可按来源 ID 继续。现有 packages/workbench/src/state/open-request.ts 对目录不传 OpenOrigin，目标页没有可由收件方注入的独立“返回收件”按钮。跨模块显式返回按钮、档案改名后的长期关联需共享接口及目标模块配合。没有修改 U04。
- 原 V01 的 steady5 在点击 cap-uxmotion0 后读到 cap-uxmotion1 标题。新增独立 Web 用例记录 pointerdown、click、命中对象、列表位置、焦点、选中及详情 ID，并在第二次点击约 100 ms 后缩到 390 × 844，再返回、重开、刷新、恢复宽屏和读回。旧根因、命中和帧预算仍待实测，未改变 UX12 原旅程或门槛。
- 保持来源由宿主确定及原有完整编辑字段。共享 SwipeActionRow 的省略号专用于展开删除，另设行内整理菜单以保留原键盘删除路径。请 Lead 核对 P7 差异、窄屏触摸命中和长记录换行。

### 未运行的验证

按 task04 的额度约定，未运行任何验证、安装、构建或开发服务器。单测、Playwright、类型检查、lint、视觉取证、性能测量和 Windows 手测均无通过结论。待 Lead 复核四主题与密度、输入法、减少动效、焦点返回、真实撤权、并发重名、写入失败、待核实重入、系统回收站拒绝、批量部分成功及跨库刷新。

### 待 Lead 串行执行

按本机资源门槛和唯一验证名额，在整合检出逐条执行。新增 tests/e2e/workflows/inbox-u06.spec.ts 的用例如下。

- U06 非默认档案模板、取消、重名、来源回跳和重载后还原
- U06 快速捕获共用草稿，编辑长记录，取消转任务后按文件夹创建一次
- U06 筛选全选后批量归档、还原、取消删除和刷新核对
- U06 Web 1280 从 cap-uxmotion0 切到 cap-uxmotion1，缩窄、返回、刷新读回同一 ID

建议定向命令如下。

    $env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
    $env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
    pnpm exec vitest run plugins/inbox/test/inbox-actions.test.tsx
    pnpm exec vitest run plugins/inbox/test/inbox-navigation.test.tsx
    pnpm exec vitest run plugins/inbox/test/inbox-image-origin.test.tsx
    pnpm exec vitest run plugins/inbox/test/open-capture.test.ts
    pnpm exec vitest run plugins/inbox/test/service.test.ts
    pnpm e2e tests/e2e/workflows/inbox-u06.spec.ts --workers=1
    pnpm e2e tests/e2e/workflows/inbox-ux08.spec.ts --workers=1
    pnpm e2e tests/e2e/workflows/inbox-long-list.spec.ts --workers=1
    pnpm e2e tests/e2e/knowledge/compact-inbox.spec.ts --workers=1
    pnpm e2e tests/e2e/workflows/workbench-knowledge.spec.ts -g 'MO02' --workers=1

另按 V01 原票准备配套构建、私有会话及可辨显示节拍，在独立 PowerShell 会话按原旅程取证。单次诊断不能替代完整联合验收。

    $run = Join-Path $env:TEMP ('u06-web-' + [guid]::NewGuid().ToString('N'))
    $env:HUHU_UX12_MOTION = '1'
    $env:HUHU_UX12_OUTPUT = Join-Path $run 'metrics'
    pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 Web 1280' --workers=1 --retries=0 --output="$run\results"

## Lead 验收


Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/06-inbox.md)。
