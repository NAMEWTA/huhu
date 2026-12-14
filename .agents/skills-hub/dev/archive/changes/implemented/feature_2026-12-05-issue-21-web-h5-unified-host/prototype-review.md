# Issue #21 原型走查与用户确认

## 入口与版本

- 双击原型入口，以 `file://` 打开。默认显示桌面「设置 → Host 与访问」。所有 CSS、脚本、图标和字体均在 `prototype/` 内，一起移动即可。右上角的「演示」提供虚构 Key、异常场景和复位。[打开原型](prototype/index.html)
- P1 与 P2 共用候选版本。资源目录含 22 个文件，SHA-256 为 `9ea7d6ddbf62d996b333ebaa10e55eb0df6d63277dcffbc7bed05ce6e9c693c0`。可恢复快照及解压方法见[批次版本](../process_2026-12-05-program-issues-21-24-25/program.md#原型版本与恢复)。[目录指纹工具](../../../../../../skills/dev-prototype/scripts/fingerprint.mjs)
- 原型范围以 #21 规格、设计、03/04/08/09 和批次中的 P1/P2 为准。[规格](spec.md) · [设计](design.md) · [批次](../process_2026-12-05-program-issues-21-24-25/program.md) · [原 Issue 快照](source/issue-21.md)
- 界面沿用 #22/T3 已确认的工作台壳、12px 设置组、工具栏容器尺寸、密度、语义表格、本机品牌和 Lucide 图标。用原生 HTML 实现工作台窄屏左抽屉与焦点恢复，并沿用项目 CSS 层顺序。Modern Web Guidance 支持原生模态、响应式布局、文本渲染和输入法处理。产品与 T3 样式参照同一基线提交 `b391f0a6993dc616db1ba985c9532411cac8a6f2`。[项目设计系统](../../../../notes/context/design-system.md) · [#22 确认记录](../feature_2026-12-04-t3-ui-design-system/prototype-review.md) · [原型样式](prototype/styles.css)
- 本批 #27 负责 Tasks 树、详情及编辑。#21 的 Tasks 页用于深链、列表、详情和返回。任务编辑走 [#27 原型](../feature_2026-12-05-issue-27-task-tree-and-detail/prototype/index.html)。

## P1 访问与 Host

| 场景 | 入口、操作与观察 | 原型定位 |
| --- | --- | --- |
| 本机 Host 设置 | 勾选「允许浏览器访问」，选择通配、回环或指定 IPv4/IPv6，填写端口和可选 HTTPS Origin，再应用。成功显示网卡、端口、公开 MCP 及本机 MCP。端口 22 展示浏览器禁用，3000 展示占用。启动错误可从「演示」设置。停用前确认，停止后公开会话断开。临时 Engine 随桌面停止，常驻 Engine 继续。Web 能查看 Host、管理 Key，监听字段禁用。 | [界面](prototype/access.js) 的 `#host-settings`、`#host-form`、`hostSettings/applyHost/mcpStatus`；[状态](prototype/model.js) 的 `addresses`；[样式](prototype/styles.css) 的 `.hu-setting-group/.host-config-grid/.host-address-list`。 |
| 双用途 Key | 筛选名称或用途，新建时选 Web Key 或 Tool Key。完成后列表只保留元数据。新 Web Key 可试用链接，Host 已启动时可复制带 Key 的访问链接。撤销前显示影响范围，确认后更新列表并结束该 Key 的会话。复制可模拟成功、缺接口或被拒绝。 | [界面](prototype/access.js) 的 `#access-keys`、`keyRows/createKeyDialog/showNewKey/revokeKeyDialog`；[模态和复制](prototype/ui.js) 的 `showModal/closeModal/copyTextControl`；[样式](prototype/styles.css) 的 `.hu-data-table/.host-key-filter/.hu-dialog`。 |
| Web Key 登录与限流 | 「打开 Web」后可输入 Key，也可用「带 Key 打开东港笔记」直接进入。链接里的 Key 在挂载登录页前清出 fragment，保留深链。Tool Key 登录、无效或撤销 Key、网络失败有对应提示。累计九次后再输错一次，观察 429、倒计时和登录禁用。「推进 5 分钟」后重试。另有全局失败模拟。 | [界面](prototype/access.js) 的 `#login-form`、`#login-retry`、`webLogin/startLogin`；[状态](prototype/model.js) 的 `readLocation/loginResult/remainingRetry`；[样式](prototype/styles.css) 的 `.shell-login/.hu-callout`。 |
| 弱网、失效和恢复 | Notes 修改形成检查点。断网时显示未保存。让会话到期、重启 Host 或本机撤销 Key，返回原深链登录并冻结草稿。同一 Key 可主动恢复；若服务器版本已变，先看双方版本，再选继续编辑本机版或保留服务器版。另一 Key 只见保留或放弃上一会话草稿的选择。永久撤销后的草稿可从本机 Key 列表清除。 | [身份与草稿](prototype/model.js) 的 `recordDraft/freezeScope/endSession/revokeKey`；[界面](prototype/access.js) 的 `showForeignDraftChoice`；[Notes](prototype/workbench.js) 的 `noteDetail/resolveDraft`、`#note-editor`；[样式](prototype/styles.css) 的 `.notes-document/.hu-callout/.hu-dialog`。 |
| 主动注销 | 「退出登录」后可取消。存在未保存草稿时可留在浏览器、下载文本副本、或清除后退出。导出路径保留原草稿，下载被取消时仍可重登恢复。仅退出当前模拟浏览器。 | [界面](prototype/access.js) 的 `logoutDialog`；[导出](prototype/ui.js) 的 `downloadDraft`；[状态](prototype/model.js) 的 `endSession/sessionCount`；[模态](prototype/index.html) 的 `#modal`。 |

## P2 手机工作台

| 场景 | 入口、操作与观察 | 原型定位 |
| --- | --- | --- |
| 模块导航与深链 | 宽屏图标栏和 <820px 左抽屉提供相同 15 项入口。打开选中模块、逐段编码中文笔记、返回列表、前进/后退和刷新后重登。禁用插件的深链进入壳并解释 `plugin-disabled`。关闭抽屉回触发点，选择模块则聚焦页面标题。主从列表可搜索并恢复滚动和行焦点。 | [DOM](prototype/index.html) 的 `#rail/#navigation/#main`；[界面](prototype/app.js) 的 `openNavigation/go/applyLocation`；[路由](prototype/model.js) 的 `modules/formatRoute/parseRoute`；[样式](prototype/styles.css) 的 `.hu-drawer/.shell-pane-layout` 和 820px 断点。 |
| Notes 与触摸等价 | 打开「东港水位与设备交接」，在手机切换单栏编辑/预览，宽屏可分屏。更多工具可插入小节、选择附件、查找正文。阅读表格局部横滚。首页看板同一卡片可拖动或用「移至完成／移回待处理」。账本表格可在表内横滚并进入收支详情。 | [界面](prototype/workbench.js) 的 `splitView/noteDetail/notePreview/homeView/ledgerView`；[样式](prototype/styles.css) 的 `.notes-document/.home-board/.hu-data-scroll`。 |
| 模块常用动作 | 收件箱可建捕获、发表评论、转换并跳到关联 Tasks；邮箱阅读、模拟回复与账户配置；保险箱以虚构主密码解锁、编辑、锁定；自动化可从计划跳到指定发生；版本历史可查看差异并回到笔记。 | [界面](prototype/workbench.js) 的 `inboxDetail/taskDetail/mailDetail/safeDetail/automationDetail/versionDetail`；[样式](prototype/styles.css) 的 `.shell-pane-list/.shell-pane-detail/.hu-card`。 |
| SSH / Homecli | 分别选主机与工作区，连接后发送 Ctrl、Esc、Tab、方向键或中文输入。Ctrl 作用于下一键，方向上可取回最近输入。没有剪贴板接口时手动粘贴到输入框，显式发送。断网或切后台后能重连并核对各自会话；两模块保留各自的输入与输出。 | [终端界面](prototype/workbench.js) 的 `terminalDetail`、`#terminal-input/#terminal-output/#terminal-controls`；[前后台和软键盘](prototype/app.js) 的 `terminalResumed/updateKeyboard`；[样式](prototype/styles.css) 的 `.terminal-surface/.terminal-keys/.terminal-controls`。 |
| 数据包去向 | 「设置 → 数据与存储」区分下载至本机、保存至服务器、从本机上传及从服务器导入。导入目标始终是服务器新 Vault。可用示例 ZIP 走完整路径，观察结果文字，或在处理中取消。演示可设句柄过期、磁盘不足和中断。 | [界面](prototype/workbench.js) 的 `packageSettings`、`#package-destination/#package-source/#package-export-result/#package-import-result`；[样式](prototype/styles.css) 的 `.package-route/.hu-setting-row`。 |
| Web Mail OAuth | 在「邮件 → 邮箱账户」比较 HTTP LAN、HTTPS 缺 Web 客户端、HTTPS 已配置三态。HTTP 可打开 IMAP 密码路径；HTTPS 配置后显示精确回调并可操作模拟授权或取消。桌面提示本机 loopback。 | [界面](prototype/workbench.js) 的 `mailAccounts/imapDialog`；[演示设置](prototype/app.js) 的 `#demo-oauth-client`；[样式](prototype/styles.css) 的 `.hu-card/.hu-callout`。 |

深链例子采用文件入口的 `#/<模块>/<目标>`。生产使用路径，原型用 fragment 保留直接打开文件的能力。各路由在浏览器会话内可达。带 Key 的入口形式是 `#key=示例值&route=编码后的路径`。

| 模块 | 示例路径 | 模块 | 示例路径 | 模块 | 示例路径 |
| --- | --- | --- | --- | --- | --- |
| 工作台 | `/home` | 知识库 | `/notes/东港/汛期/水位交接.md` | 任务 | `/tasks/TASK-27` |
| 收件箱 | `/inbox/cap-01` | 账本 | `/ledger/ledger-01` | 邮件 | `/mail/accounts` |
| 保险箱 | `/safe/safe-01` | 智能体 | `/homecli/space-east` | SSH | `/ssh/east-gateway` |
| 自动化 | `/automations/plan-east/occurrences/occ-01` | 版本历史 | `/versioning/rev-01` | 网关 | `/gateway` |
| 健康 | `/health` | 插件中心 | `/plugins` | 设置 | `/settings/host`、`/settings/storage` |

## 实际走查

2026-12-05，Lead 在真实 Chromium 158.0.8127.18 重跑 `check21.cjs`。入口为本地文件，桌面 1360×840、手机视口 390×844，Claude 浅色、默认密度。脚本全流程通过，捕获的页面错误、资源加载失败及 HTTP(S) 请求均为 0。历史走查的本机过程目录为 `temp/dev/issue27-batch-preview/`，其中的 `check21.cjs`、`21-host-desktop.png`、`21-ssh-mobile.png` 未纳入 Git。可在任意检出使用相同的原型源码或签收包重走下列场景。[原型入口](prototype/index.html) · [签收包](../process_2026-12-05-program-issues-21-24-25/recovery/huhu-previews-f250c3e65322.zip)

| 本轮检查 | 观察 |
| --- | --- |
| P1 桌面设置、Key 和登录 | 观察到禁用端口和占用原因，IPv6 网卡及 MCP 地址，创建 Tool Key、手动复制提示和一次性明文关闭。输入 Tool Key 被拒；模拟来源限流后等待解除；带 Web Key 的链接进入中文笔记，地址栏清除 Key。 |
| P1 草稿 | 失效回登录，同 Key 显式恢复。同 Key 的版本冲突可查看两侧并手动保存。换 Key 后只出现跨会话草稿处理选择，可放弃前一会话的草稿。注销取消仍留在原工作台。 |
| P2 手机 | 复查左抽屉 Escape 归焦、SSH 详情返回列表并回到对应行、浏览器后退、Ctrl/方向键/Esc/Tab 和手动粘贴。Homecli 连接未带入 SSH 输入。走查了 15 个模块路径，检查全页横向溢出，刷新设置深链后能登录恢复。 |
| P2 数据与账户 | 数据包下载到本机、保存到服务器、示例包上传恢复，以及 HTTP LAN 下 OAuth 禁用和解释均通过相应断言。 |

首轮发现创建窗的延迟关闭事件会让明文窗的清理监听失效。候选把清理绑定到当前模态实例，关闭时先清空临时显示值并移除内容，延迟关闭事件不干扰下一窗。Lead 已在同一脚本复跑「完成」后的 DOM 断言。[模态源码](prototype/ui.js)

worker 另执行所有原型脚本和 Playwright 流程脚本的 `node --check`、17 处本地资源的静态引用检查、CSS 顶级规则解析和目录指纹核对。浏览器阶段由 Lead 运行。

## 模拟边界与待验证

- 会话、Key、预设网卡、终端、文件和邮箱都是内存模拟。原型不访问服务器、网络 API、真实剪贴板、PTY 或邮箱。数据包结果是模拟回执。草稿导出是浏览器发起的本地文本下载。HTML 预览是固定的隔离样本，源码及其它用户输入按文本显示。
- 刷新重建内存状态，保留当前深链。冻结草稿恢复、剪贴板模拟和试用新建 Key 需在同一页内存中走完。模拟的 Key 创建日期和系统状态使用固定样本。
- Chromium 脚本未逐项验证所有深链刷新与前进、未跑 819/820 临界和所有主题/字号、未跑真机软键盘、输入法、读屏或缩放。P1 的并发会话、全局限流、实际注销导出和撤销，P2 的 HTTPS OAuth、传输失败/取消及其它模块交互可继续按上述路径走查。生产 Cookie、持久权限、服务端资源、流式传输、HTML 隔离、OAuth 和真实 SSH 由相应票据验收。[03](tasks/03-access-keys-and-browser-sessions.md) · [04](tasks/04-public-host-routing.md) · [08](tasks/08-browser-file-transfer-and-preview.md) · [09](tasks/09-deep-links-and-h5.md)

## 用户确认

2026-12-06，用户在四项批次的 Lead 会话中确认全部原型的设计与需求。P1 的访问、身份与草稿恢复、Host 与 Key 设置已确认。P2 的手机主从返回、Notes 工具、SSH 和 Homecli 终端操作、文件去向与 OAuth 提示已确认。两项确认绑定同一目录指纹。03/04 与 08/09 在各自技术依赖就位后按此版本实施。 [批次确认与指纹](../process_2026-12-05-program-issues-21-24-25/program.md#用户确认记录)
