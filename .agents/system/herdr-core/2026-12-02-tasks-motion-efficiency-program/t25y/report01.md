# Task 01 · feat/wave-motion-b 独立只读审查

**结论：暂缓合入。** 规格轴有 7 项需修复。规范轴未发现本差异新增的明确违规。审查范围为 `af60d6a82b6bfc1436d5b744474dbd3f56193dcc..323f7cb0e846a2c641094d36f37cf2e40bfc45a1`，覆盖 mo05（`30fdb57e`）、mo07（`9f6eb650`）、mo04（`323f7cb0`）。审查起始 HEAD 与目标一致，工作树干净。按 `spec.md` 的 02、11、12、14、16、三张 task 和用户确认的 v2 原型核对差异及生产调用方。以下 `file:line` 均相对审查工作树，行号以该 HEAD 为准。

## 规格轴 · 合入前须修复

1. **P1 · mo04 / 02：从收集记录打开图片后，无法回到原入口。** 在收集记录打开关联图片。Inbox 发出的请求只含路径，Notes 消费后直接打开文件标签。图片详情的返回动作固定打开同目录列表，因此原记录的图片不会被用作共享过渡的源，返回也不会恢复该图片的焦点。它偏离了已确认原型的「返回收集记录」分支。保留现有跨模块请求通路，并为当前图片打开意图交接来源、对象身份和返回焦点即可核对修复。证据：`plugins/inbox/src/ui/InboxModule.tsx:325`、`packages/workbench/src/state/open-request.ts:5`、`plugins/notes/src/ui/NotesModule.tsx:544`、`plugins/notes/src/ui/viewers/ImageAndUnknown.tsx:80` 和 `:126`、`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/library.js:33` 和 `:55`。
2. **P1 · mo04 / 02：跳过共享过渡后，迟到的目标节点仍会被命名。** 让 `update()` 等目标提交，此时切换减少动效或发起下一次过渡，再让目标到达。`skip()` 先清理并设 `settled`，此后旧回调经过 `await` 仍会无条件 `tag(target, name)`，`finished` 上的清理因 `settled` 提前返回。它还可能覆盖同一节点上后继过渡的标记。Node 探针直接导入生产原语，用延迟 Promise 和模拟的 View Transition 句柄实测，`finished` 后目标残留 `view-transition-name: hu-shared-image-1`、`view-transition-class: hu-shared-image` 和 `data-shared-image`。已有两个单测分别覆盖了先到达后跳过和等待迟到目标，未覆盖这两个条件叠加。证据：`packages/ui/src/components/shared-element.ts:76`、`:88`、`:103`，`packages/ui/test/shared-element.test.ts:133` 和 `:179`。[CSS View Transitions 对 skip 后更新回调的约定](https://www.w3.org/TR/css-view-transitions-1/#dom-viewtransition-skiptransition)
3. **P2 · mo05 / 14：手柄上的提前滑动会吞掉同一次滚动手势。** 在可滚动的窄屏编辑看板上，触摸手柄并在 280ms 前上滑超过 6px。代码取消拾起、释放捕获并保留 DOM 顺序，但手势从 `touch-action: none` 的手柄开始，浏览器原生滚动已被禁止，取消分支也没有滚动接管。现有 E2E 的注释写了交还滚动，断言只检查拾起状态和 DOM 顺序。复核应同时断言内层滚动容器的 `scrollTop` 变化。证据：`packages/ui/src/styles/components/sortable.css:23`、`packages/ui/src/components/SortableList.tsx:329` 和 `:402`、`tests/e2e/workflows/dashboard-appearance-package.spec.ts:224`。[Pointer Events 对 touch-action 的约定](https://www.w3.org/TR/pointerevents/#the-touch-action-css-property)
4. **P2 · mo07 / 11：窄窗从长配置页前进，验证摘要和接手焦点会留在视口上方。** 在 320px 或低高度窗口展开自定义 IMAP/SMTP，滚到底点「下一步」。`StepFlow` 把所有面板叠在同一格，离场表单仍决定高度。Mail 走整个 dialog 滚动的普通布局，换步聚焦时强制 `preventScroll`，也没有重新定位当前面板。第 2 步可只剩底部空白和操作按钮，用户需要向上滚回去才能看见进度和摘要。类似场景下，第 3 步的第一个文件夹也可能拿到屏外焦点。证据：`packages/ui/src/components/StepFlow.tsx:37`、`packages/ui/src/styles/components/step-flow.css:60` 和 `:68`、`packages/ui/src/styles/components/overlays.css:12` 和 `:238`、`plugins/mail/src/ui/MailAccountDialog.tsx:365` 和 `:475`。这是由滚动与布局实现推导的复现路径，尚缺产品浏览器实测。
5. **P2 · mo05 / 12：卡片本身没有翻面动作。** 打开目录后点击卡片标题、描述或背面参数，状态保持原样。唯一切换处理器在卡片底部「参数」按钮，已确认原型的两张面属于同一个翻面按钮。可把两张面置于同一翻面触发区域，并让添加与恢复继续作为独立操作。证据：`packages/workbench/src/home/DashboardCatalog.tsx:38`、`:55`、`:65`，`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md:30`、`prototype/dashboard.js:107`。
6. **P2 · mo04 / 02：目录中的一部分缩略图永远显示读取中，无法解码的图仍显示原图操作。** 同目录放入 61 张均小于 2 MiB 的图片。排序后的第 61 张没有读请求，却始终落入 `v.reading`。另将损坏的 PNG 放入目录，成功读取二进制就会渲染 `<img>`，目录和详情都没有处理解码失败的 `onError`。这会显示破图，并让「查看原图」继续打开破图。两种路径都缺少票据要求的可读终态。证据：`plugins/notes/src/ui/viewers/ImageCatalog.tsx:84`、`:137`、`:152`，`plugins/notes/src/ui/viewers/ImageAndUnknown.tsx:24`、`:130`、`:147`、`:181`，`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/04-photo.md:13`。
7. **P2 · mo05 / 14：减少动效开启时，已启动的排序 FLIP 仍播放到结束。** 用上/下移启动位移后，在 220ms 内切换系统或工作台减少动效。原语只在创建 WAAPI 动画前查偏好，已有实例仅用于等待完成后移除层级，偏好变化没有取消实例。全局 CSS 的 `animation: none` 和 `transition: none` 不会取消 `Element.animate()` 创建的动画，导致本次空间位移继续播放。证据：`packages/ui/src/components/SortableList.tsx:174`、`:201` 和 `:424`、`packages/ui/src/styles/base.css:2`、`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md:64`。[Web Animations](https://www.w3.org/TR/web-animations-1/#dom-animatable-animate)

## 已核对的规格路径

- **mo05 · 手势与草稿。** 280ms 仅用于触屏和相应粗指针，鼠标越过 3px 即拾起。只接受主指针，后续事件按 pointer ID 匹配。Esc、`pointercancel`、`lostpointercapture` 清理临时位移且不会提交。宽窄共用一个 RGL 实例和卡片 key，窄列才启用共享排序，宽列沿用碰撞处理。排序用完整实例 ID 集合产生布局草稿，取消清空草稿，写失败保留当前草稿，未确认回执会先要求核对。证据：`packages/ui/src/components/SortableList.tsx:149`、`:329`、`:358`、`:449`，`packages/workbench/src/home/DashboardGrid.tsx:52`、`:146`、`:184`，`packages/workbench/src/home/dashboard-layout.ts:49`，`packages/workbench/src/home/useDashboard.ts:118`、`:146` 和 `:180`。
- **mo05 · 翻面语义。** 两面用互斥的 `inert` 与 `aria-hidden`，翻面触发器有 `aria-pressed`，节点及焦点在翻转区外。插件不可用时仍可读来源、推荐尺寸和不可用原因，添加被禁用。当前角度反向和减少动效终态有样式分支。证据：`packages/workbench/src/home/DashboardCatalog.tsx:28`、`:42`、`:55`、`:65`，`packages/workbench/src/home/dashboard.css:347`。
- **mo07 · 会话与写入。** 非当前步立即惰性并退出读屏树。改连接字段、验证中返回或关闭会中止请求，已经知道的 setupId 由 `cancelSetup` 释放，迟到的成功响应也走释放路径。保存由同步 ref 防重入，并由 Engine 按 setupId 去重。密码修复仍是单页，OAuth 两步沿用授权组件，返回时卸载并取消授权。真实账户行刷新仍由 `MailModule` 接收保存回执驱动。证据：`packages/ui/src/components/StepFlow.tsx:73`，`plugins/mail/src/ui/MailAccountDialog.tsx:85`、`:139`、`:182`、`:225`、`:309`、`:491`，`plugins/mail/src/ui/MailOAuthControls.tsx:48`，`plugins/mail/src/engine/account-setup.ts:151`、`:193`、`:260`，`plugins/mail/src/ui/MailModule.tsx:804`。
- **mo04 · 滚动、权限和读取失效。** CSS 与 JS 的能力检测均包含 `animation-timeline` 和 `animation-range`，无能力时用 passive scroll + 单个 rAF，卸载或切换策略时清理。滚动区可用键盘聚焦，减少动效时封面自然滚走并保留 sticky 栏。读图结果用 Vault + 路径和 effect 清理防止跨库、跨标签回写，目录也检查 Vault + 目录并丢弃迟到结果。元信息和引擎实际读字节均限制 10 MiB，覆盖文件在元信息取得后增大的情况。已覆盖的超限、缺失和接口读取失败各有明确路径。证据：`packages/ui/src/components/CollapsibleHeader.tsx:25`、`:42`、`:64`，`packages/ui/src/styles/components/collapsible-header.css:76`、`:132`，`plugins/notes/src/ui/viewers/ImageAndUnknown.tsx:18`，`plugins/notes/src/ui/viewers/ImageCatalog.tsx:52`、`:60`、`:84`，`plugins/notes/src/ui/viewers/dispatch.ts:22`，`plugins/notes/src/ui/viewers/FileViewer.tsx:70`，`packages/kernel/src/capabilities/vault.ts:256`，`packages/vault/src/read-asset.ts:12`。

## 规范轴 · 项目规则

- 差异未引入旧格式读取、迁移、双写或旧入口。Notes 继续用工作台 Engine 能力，Mail 的复制链接用 `host()` 并保留独立 Web 的链接路径。邮件配置沿用现有 desktop-only capability。证据：`AGENTS.md:3`、`:41`，`plugins/notes/src/ui/viewers/ImageCatalog.tsx:52`，`plugins/mail/src/ui/MailAccountDialog.tsx:233`，`plugins/mail/src/engine/account-setup.ts:59`。
- 新原语 CSS 由共享入口导入 `components` 层，首页改动在既有 `shell` 层，邮件、图片目录在 `modules` 层。新增颜色取主题 token，插件和工作台选择器延续各自文件内的命名。未见新增裸色值、未说明的 `!important` 或逃出样式层的规则。证据：`.agents/dev/notes/context/design-system.md:13`、`:23`，`packages/ui/src/styles/index.css:28`，`packages/workbench/src/home/dashboard.css:3`，`plugins/mail/src/ui/mail.css:3`、`:653`，`plugins/notes/src/ui/viewers/viewers.css:1`。

## 非阻塞优化建议

- **mo04 · 大目录成本。** 60 张接近 2 MiB 的文件可在目录状态中累计接近 160 MiB 的 Base64 字符数据，另有原图解码成本。目录隐藏时仍挂载并继续顺序读取，切到另一图片标签再返回会重建目录。可通过实际尺寸样本测量内存和帧时，评估按可见区加载或真正生成缩略图。证据：`plugins/notes/src/ui/viewers/ImageCatalog.tsx:10`、`:84`、`:152`，`plugins/notes/src/ui/viewers/ImageAndUnknown.tsx:176`，`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/design.md:36`。

## 待真实浏览器与产品 E2E 验证

- **mo05** · `tests/e2e/workflows/dashboard-appearance-package.spec.ts:109`。核对触屏提前滑动的实际滚动、丢失捕获、双指、拖动时跨过 620px 断点，及连续键盘移动的读屏播报和浏览器焦点。该 spec 的触屏路径已有 CDP，尚需真实触控和播放中变更减少动效。
- **mo07** · `tests/e2e/workflows/mail.spec.ts:684`、`:529`、`:879`。受控 IMAP 验证失败后重试、返回/关闭期间延迟应答、凭据修复和重复保存，同时看账号回执。用窄窗和大字号确认换步时焦点确实可见。外部 Google、Microsoft 等真实授权凭据另列。
- **mo04** · `tests/e2e/workflows/viewers.spec.ts:677`、`tests/e2e/knowledge/attachments.spec.ts:149`。需要用两张字节不同的图片核对真实画面和文件身份。现有查看器用例给甲乙写了同一 PNG，只核对 alt 和可读性。还需核对从原入口往返、冷目录、滚至头图全折叠后返回、切 Vault/关标签与转场交叠、无 API 和播放中切换减少动效。首次返回时 `ImageView` 才挂载目录，父 layout effect 可以在缩略图节点到达前用 `null` 结束交接。现有 morph 单测先预热目录，再检查第二次返回。证据：`plugins/notes/src/ui/viewers/ImageAndUnknown.tsx:69`、`:80`、`:176`，`plugins/notes/test/image-view.test.tsx:292` 和 `:307`。
- **mo04 · 双宿主滚动** · 在项目捆绑的 Electron/Chromium 和独立 Web 核对 `@supports` 分支实际产生中间进度，尤其是能解析时间线但需要显式时长的实现。再分别走 rAF 回退和减少动效，确认 320px 下使用键盘反向滚动时返回仍可达。证据：`packages/ui/src/components/CollapsibleHeader.tsx:25` 和 `:42`，`packages/ui/src/styles/components/collapsible-header.css:76`。[Mozilla 滚动动画时长记录](https://bugzilla.mozilla.org/show_bug.cgi?id=1889532)

## 证据范围

`git diff af60d6a8..323f7cb0 --check` 通过。共享过渡晚到标记用 Node 和实际原语复现，其他发现来自固定提交的源码、CSS、调用链和平台契约。已用 zh-modern-web-guidance 检索并获取拖放、滚动驱动标题、同文档过渡、方向切换、动效与无障碍指南，用于核对前端机制。产品 E2E、单测、构建、类型检查、真实读屏、实机触控、真实 provider 及性能轨迹均未运行。验证锁被其他任务占用，独立 Chromium 探针未启动。v2 的浏览器走查证据属于原型。回执以外未写入仓库或改变工作树。


---
## Lead 处理决定（2026-12-02 14:35）
- 清单决定：接受全部 7 项审查发现（2 P1 + 5 P2），暂缓合入 `feat/wave-motion-b`，待 `feat/wave-motion` 同步审查完成并将两者合并后一并修复（含跨 Inbox/Workbench/Notes 的 P1 #1）。
- 后续安排：继续在同一只读审查终端 `t25y` 派发 `task02.md` 审查 `feat/wave-motion`（`mo01` + `mo02` + `mo03`）。
