# 插件中心原型确认记录

本页记录已确认的固定原型。[打开插件中心](prototype/index.html) · [批次原型入口](../process_2026-12-05-program-issues-21-24-25/prototypes.html)

目录 SHA-256 为 `9f6ebd0ae2d2ac3f0b9b5a49514ecd36747d2dd252b15b61a9939ae4fc37ce49`。入口与全部本地 JS、CSS、图标、字体纳入同一指纹。原型从初始演示 Vault 开始，刷新或通过「演示设置 → 初始 Vault」可复位。固定快照与恢复方法见[批次版本](../process_2026-12-05-program-issues-21-24-25/program.md#原型版本与恢复)。

| 走查 | 可观察结果与源码定位 |
| --- | --- |
| 选择任务，关闭后去「固定卡片」，再回管理页恢复插件默认 | 开关展示意图，状态展示是否运行，固定卡片显示暂停；恢复后卡片可用。列表支持内置/外部、意图筛选和搜索。[HTML 入口](prototype/index.html) · [selectedPanel、render、changeSelection](prototype/plugins.js) |
| 载入「启用依赖与连带停用」，开启周报汇总，再停用邮件 | 列出准确的关联插件。Esc 或取消不改选择；确认后更新状态。依赖者保留自己的开启意图，恢复邮件后继续运行。[walk、applySelection、reason](prototype/plugins.js) |
| 发现会议归档，比较普通安装和勾选「安装后显式启用」 | 预览权限及清单默认，安装后直接进入详情，普通安装保留默认关闭，显式选择后开启。[installDialog、dispatch](prototype/plugins.js) |
| 载入「外部包摘要改变」，查看权限并模拟核对期间更新 | 再次变化须重读摘要、重新确认。另可载入只读、按需、首次加载、写入或启动失败、清理未确认、全部关闭等场景进行重试。[trustDialog、reset](prototype/plugins.js) |
| 窄屏列表、主题和密度 | 小于 820px 由「插件列表」打开抽屉，选择后回到详情。页首切换明暗；演示设置提供三档密度。[布局与焦点](prototype/workbench.css) |

**Lead 浏览器走查。** Chromium 158.0.8127.18 直接打开本地文件。1360×840 与 390×844 串行实走切换/恢复、双向依赖与 Esc 焦点、两种安装、过期摘要、写入失败重试、按需、只读、全关及列表加载；三档密度、明暗和无横向溢出检查通过。过程脚本与截图留于 `temp/dev/issue27-batch-preview/check25.cjs`、`25-desktop.png`、`25-mobile.png`。运行与安装状态全部为内存模拟，真实权限、包写入、子进程回收和首次贡献过滤由 P01–P42 的产品测试证明。[规格](spec.md)

## 用户确认

2026-12-06，用户在四项批次的 Lead 会话中确认全部原型的设计与需求。已确认插件中心的意图与运行状态、启停依赖、恢复默认、外部包安装与重新信任，以及宽窄屏、只读、失败和待加载状态。05 的固定版本交给 06，06 继续接 03/04 的真实管理接口。 [批次确认与指纹](../process_2026-12-05-program-issues-21-24-25/program.md#用户确认记录)
