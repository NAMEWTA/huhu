# 09 全模块深链与手机工作台

**交付**　用户从手机模块列表进详情、返回、刷新深链或从后台回到工作台，仍在正确的 Vault 与目标，SSH 和 Homecli 可独立输入、粘贴和发送控制键。[规格](../spec.md#mobile) · [D08](../decisions.md#d08) · [D09](../decisions.md#d09)

## 直接依赖

- [03 会话与草稿](03-access-keys-and-browser-sessions.md) 提供确认失效信号、卸载前冻结与按作用域取回在途回执的入口。
- [04 公开路由](04-public-host-routing.md) 提供保留协议路径的 SPA 分发、公开 WS 与授权。
- [07 宿主与剪贴板](07-http-lan-browser-capabilities.md) 提供统一 endpoint、授权可见性与终端输入/粘贴回退。01 的 `WEB_MODULE_ROUTES` 与 02 的共享装配已随上述票可用。

- [#27 05 Tasks 详情](../../2026-12-05-issue-27-task-tree-and-detail/tasks/05-inline-detail.md) 提供 Tasks 的主动离开处理和可同步读取的差量、任务 ID、编辑基线及在途操作 ID。主动返回、模块切换或来源跳转走离开选择。失效时在卸载前将快照交 03 冻结，停止新提交。用带未保存正文的 T2 验证失效后零新写，同 Key/Vault 显式恢复、异 Key/Vault 隔离。

**体验前置**　P2 须先由 Lead 指派前端/原型实施者在 `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/prototype/` 按 `dev-prototype` 交付并维护 `prototype-review.md`，并获用户对固定指纹版本的明确确认后，方可进入本票 H5/主从/控制条 UI 实施。确认范围含 ≤819px 导航与主从返回、Notes 小屏工具、表格/看板触摸等价操作、SSH/Homecli 控制条和软键盘/安全区状态。只将该确认用于其覆盖的页面/状态。纯 URL 解析、服务端回退等非 UI 部分可先推进。客户端实施先按 `zh-modern-web-guidance` 做针对性的 search/retrieve，按实际 Chromium 与 Web Baseline/真机选择回退。[T3 设计系统](../../../notes/context/design-system.md)

## 路由与界面归属

| 模块路径 | 从 URL 恢复的上下文 |
| --- | --- |
| `/`、`/home`、`/health`、`/gateway`、`/plugins`、`/settings` | 打开指定工作台页，已选择可链接的分区/设置页随前进后退恢复。 |
| `/notes`、`/tasks`、`/inbox`、`/ledger` | 列表与详情双向。Notes 的相对文档路径支持中文，Tasks 用任务标识，其他详情使用模块已有的对象标识。 |
| `/mail`、`/safe`、`/versioning` | 还原可访问的模块与选择，在读取详情前检查当前权限或解锁状态，URL 仅存非秘密定位信息。 |
| `/homecli`、`/ssh`、`/automations` | 定位实际工作区/主机视图或计划/发生。沿用 #24 的 Vault 与目标标识，终端授权逐次重建。 |

- `parseWebLocation/formatWebLocation` 与服务端 `webAssetRoutes` 从同一注册表生成。浏览器主动导航写 history，popstate/首载只还原，不再追加记录。编码、中文/嵌套路径、非法编码和模块停用均有确定结果。已登记的禁用模块回壳并显示 `plugin-disabled`，真正未知路径/资源/API 保留 404 或协议错误。精确 `/mail/oauth/callback` 始终优先于 `/mail/*`。退出/过期重新登录后回到原有授权深链。
- 前端沿用 `SlideDrawer`、`useNarrowNavigation`、`data-control-toolbar`、三档 `appearance.density`、`DataTable` 和 CSS 层顺序。新增移动样式归已有 shell/modules 层，宽屏保有原工作台。小屏 Notes 编辑/预览可切换，搜索、列表、详情、保存和隐藏工具都有等价动作。Mail、Tasks/Inbox、Ledger/Safe、Versioning、Automations 视图逐项实走。抽屉/弹窗关闭还原焦点和滚动，表格局部滚动，拖动或菜单提供触摸入口。
- SSH 与 Homecli 保有各自会话/授权，复用已有终端视图、resize、连接与事件恢复。控制条提供 Ctrl、Esc、Tab、方向键、粘贴，软键盘/中文组合输入不产生重复字符。显示实际 Huhu Host 和适用的远端执行目标。处理安全区、横竖屏、字号/缩放、读屏、暗色和减少动效。锁屏/切后台/换网后查 epoch/seq、刷新状态，未确认的写入先查回执。
- 09 拥有应用导航、模块列表到详情的 H5 布局与终端控制条。08 拥有数据包/文件/预览/OAuth 的交互与协议。共享网关与 Mail 组件按功能段接线，同一文件交 Lead 指定唯一写者后串行集成。

## 验收与验证

同候选交给 [#27 06](../../2026-12-05-issue-27-task-tree-and-detail/tasks/06-integrated-acceptance.md) 复验窄屏返回、深链和提醒链接。

- 15 个模块的路径逐个直接打开、刷新、前进/后退。选择带中文与多级目录笔记，再停用插件并核对可见原因。终端/编辑页断线重进先核对服务端状态。（D05/D06、C03、E05/E07）
- Android Chrome、iPhone Safari 真机在约 360–430px 竖屏和横屏执行 Notes、Tasks、Mail、SSH/Homecli 旅程。检查中文输入、选区、软键盘、安全区、触摸、反复前后台、Wi-Fi/移动网络切换与连接归属。截图、回执及操作结果一并记录。F05 的启动、编辑、恢复输入与视口样本交 10 复测。（F01–F04）
- 实施者每次仅跑一份定向单测，例如 `pnpm exec vitest run packages/kernel/test/web-assets.test.ts`，另补解析/格式化往返用例。编写拟新增 `tests/e2e/workflows/h5-navigation.spec.ts`「模块深链与中文路径」「手机主从与终端控制条」，交 Lead 定向跑，复用 `web-terminal-widgets.spec.ts`。Lead 在 Linux 用同主题/视口/状态与确认原型并排核对，并单列真机结果。
