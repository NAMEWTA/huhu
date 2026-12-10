# task09 · Mail、Notes 与 Versioning 公共控件消费

- 检出 `seven-ux-motion`，分支 `batch/seven-ui04-mail-ui05-notes-versioning`。基线 `5801b9956ebf8ecd045beeba062f0067f24c40f0`，最终头 `53fd7732a6850a49064823070f045e3c1bda07e7`。原账本交付 `335b4171` 和 Tasks 分组候选均保全。
- 按 Lead 指定合入既有公共依赖 `67d04491`、`03ca3ca2` 和 B 承担的 `50d63bc0`。本次实施提交只写对应插件和测试。共享 CSS 删除由 Lead 独写。

## Mail · UI04

- 分隔条和控件消费 `dc165b226dae46baba7cc335f2b23c5b9482f9ce`，公共导入修正 `5d304f16`，收窄契约后最终 Mail 头 `9aeddd67120554057658dfad896615ea6030ca41`。
- 两处可调分隔条用共享 AdjustableSeparator 的键盘、ARIA 值和指针几何。邮件容器保留预览与保存边界，拖动期间只预览，取消回滚，释放时只保存一次。Home 保留业务最小值，End 使用当前可用上限。
- 搜索结果用 B 的 `ContentButton variant="option"`，保留原输入上的 `aria-activedescendant`。核心选项提供 `role=option`、`tabIndex=-1` 和按下不转移输入焦点，点击继续走实际定位。阅读器外部链接与往来行使用具名内容变体。正文、写信步骤及本地保存机制沿用现有入口。
- 共享锁逐文件，`pane-save.test.tsx` 8/8，`motion-adoption.test.tsx` 在最终 Mail 头 5/5。Lead 的 `eb40bf0` 制品已实跑账号管理、窄屏返焦及三项分栏保存路径，四例均通过。该制品早于最终搜索 option 迁移。 [桌面日志](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/ui03-mail-native.log)

## Versioning · UI05

- 公共控件 `cea9b91c`，本域排列 `63858ad8b153d910fb3a013ba9ca6285e5b2e809`，保留冲突文件可访问状态的最终 Versioning 头 `bc1b0774eca0e4522ca8e695ffd1c131379cb3ce`。
- 历史、Git 工作区与暂存区、提交和冲突使用公共内容按钮或标准按钮。条目身份、窄屏返回所选行和暂存/撤销提交入口使用原契约。侧栏标题、操作、主区、差异和空态排列已移入 Versioning 业务容器，`tw.css` 的原四段规则可依赖 `63858ad8` 删除。
- 专用适配限于 `.version-diff-surface`，分别为行及分栏的新增、删除背景，增删计数文字色和逐词差异的新增、删除背景。冲突前后面板使用同一新增、删除角色。
- 共享锁 `workbench-motion.test.tsx` 17/17。保留冲突文件的 `aria-current="true"` 后，迟到刷新继续保持当前文件和决策。

## Notes · UI05

- 主迁移及反向 CSS 依赖 `adfee95da42f35a40cd5c88f02befb2e99ef6f6d`，核心记忆条目 `32d212bb`，筛选状态兼容测试 `53fd7732a6850a49064823070f045e3c1bda07e7`。Lead 已在 `7eeab775` 移除核心反向规则。整合分支收最后两个 Notes 提交可得到本次最终状态。
- 工具栏、检查区导航与详情、树行更多按钮使用 Notes 本域排列和公共控件。更多按钮保持原锚点和返焦，粗指针始终可见并采用公共命中区。文档区的窄选择框通过 44 px 业务容器承接共享 Select，真实焦点及原合成测试断言保留。模块页头、空态、搜索框使用共享入口。
- 档案、Wiki、知识来源、核心记忆、整理记录、资源列表和图片卡片同步迁移，保留选中和已有业务动作。专用正文配色仍由编辑器 `token-map.css` 在内容根映射，PDF 的页面呈现仍由 `PdfView.tsx` 调用 PDF.js，HTML 继续经隔离预览。图片仅迁移目录卡片和界面布局，滚动头图继续由共享头部控制。
- 共享锁逐文件，`knowledge-detail-pane.test.tsx` 6/6，`crossfade-views.test.tsx` 9/9，`archive-browser.test.tsx` 12/12，`file-viewer-routing.test.tsx` 7/7。

## 验收缺口

- `git diff --check 5801b995..53fd7732` 通过，检出干净。此轮实施者运行上述定向单测。最终生产作者审计、样式、类型、Electron／独立 Web 与截图由 Lead 串行验证。 [诊断原件](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/ui08-after-ops.log)
- Mail 最终 option 消费可跑 `mail.spec.ts` 的真实首个 IMAP 邮箱搜索及分栏旅程。Notes 可跑 `theme-ok-tokens.spec.ts`、`window-chrome-select.spec.ts` 的 P01 选择框，以及 `knowledge-combined.spec.ts` 的定位、菜单和回焦。Versioning 可跑 `t3-ui-06-modules.spec.ts` 的「T3 历史差异、保险箱锁定与复制反馈」和已有 Git 暂存旅程。
- Lead 已确认 Ledger 的 L5 午夜、U05 九页和筛选三条桌面通过。UX12 两次分组数据与图片头图轨迹见 [report08.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dv/report08.md)，后续 Tasks 热点由 Lead 接手。
