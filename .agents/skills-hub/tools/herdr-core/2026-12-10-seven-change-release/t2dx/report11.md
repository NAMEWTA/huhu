# 派发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release`
- terminal_address — `t2dx`
- task — `task11.md`
- 执行结果 — 共享标签外观、同行入口、已有动效与业务容器已接线。界面实跑入口和检测器剩余位置见下文。
- 检出 — `/home/wta/projects/huhu/.agents/dev/worktree/seven-homecli-environment`，分支 `batch/seven-ops-core-finish`。从同时包含 `25063bc3` 与 `b1d1a328` 的 `1cacfd3f` 开始，快进到 `ed6990e0` 接 Lead 的短促脉冲和提示退出规则。合并 `54520ff5`，核对 Safe 和 SSH 替换后的业务容器与已删除的核心耦合。交付 HEAD `eb1e43efbae6c2ec44fd9a21dcf05a7c983319d9`。

## 交付

- `8edf8f75` 把两处 HomeCLI 保活终端标签的边框外观移到 TabStrip 专用样式，原溢出、布局、关闭与激活机制仍由 TabStrip 管理。工作空间工具改用共享 ChoiceSegmented 下划线样式，保留方向键移动和再次点击收起，超出时只滚动选项栏。
- `e886bf28`、`eb1e43ef` 把 HomeCLI 历史固定和 SSH 主机连接、文件行菜单切到共享行尾状态。桌面悬停、键盘进入、固定与已展开时显示，触屏在控件本体保留命中区。HomeCLI 目录复制采用同行触屏尺寸，复制执行与报错反馈保持原调用。SSH 文件菜单的可见尺寸采用核心紧凑 28px，移除域内 24px 覆盖以保证粗指针实际达到 44px。
- `6392f784` 接入共享短促状态脉冲、披露箭头、淡入和 Hint 即时退场。HomeCLI Shell 图标直接使用同一 Lucide 图形并继承主题前景；Space 身份色跟随根配色，原固定会话与跨主题终端状态由同一实例继续承接。Safe 登录及账号详情间距回到自己的表单和操作容器。SSH 工作区保留业务高度与宽度，页头和控件使用系统外观。Lead 负责的共享规则在 `54520ff5` 整合。
- `e9f4603b` 用共享导航内容行承接 SSH 侧栏与命令结果；主机信任、导入、转发表单使用核心可滚动体与动作区，范围收窄到各对话框业务宽度。凭据、主机信任选择、保存、取消和原调用顺序照旧。
- `3f79f8f0`、`ca2c3512`、`ff17320f` 回归覆盖选中标签只滚动本行、真实同行触发标记以及两次 Escape 依序关闭提示和文件辅助面板。

## 检测器和核心待裁决

通过生产依赖图与当前 CSS 检测函数读取本域位置。上次记录 60 条，本次合入检测器与样式后剩余 14 条 CSS 诊断。以下行号对应交付 HEAD。

| 位置及选择器 | 语义 |
| --- | --- |
| `plugins/homecli/src/ui/homecli.css:77,85`，`.homecli-close-dialog.hu-modal-compact .hu-modal-body > p` 和 `.homecli-close-dialog.hu-modal-compact .homecli-close-impacts` | 终止或收起确认的业务说明与影响清单正文边距。真正接收样式的是段落和清单。 |
| `plugins/homecli/src/ui/workbench-tools.css:511,512`，`.homecli-space-row:has([aria-pressed="true"])` 与 `.homecli-collapsed-spaces > .hu-btn[aria-pressed="true"]` | 强制颜色下保持 Space 选择轮廓。展开行部分属于业务选择容器；直接作用于收起栏按钮的部分需核心选中态支持。 |
| `plugins/homecli/src/ui/workbench-tools.css:950–954`，`.homecli-machine-connection` | 自有 8 像素状态符号在普通和系统强制颜色中的五种颜色角色，图谱和机器管理复用同一图形。 |
| `plugins/homecli/src/ui/workbench-tools.css:1064`，`.homecli-machines-dialog > :is(.hu-modal-head, .hu-modal-body)` | 440px 以下为地址、状态和维护入口保留可读宽度。建议由核心提供窄屏内距契约。 |
| `plugins/safe/src/ui/safe.css:189`，`.safe-form-pair .hu-field` | 条目和账号字段占用多个窄屏网格轨，单元最小宽度允许缩到轨宽。 |
| `plugins/ssh/src/ui/ssh.css:155`，`.ssh-host-fields details > .hu-field-grid` | 主机高级字段组和展开摘要间的业务间隔。 |
| `plugins/ssh/src/ui/workbench.css:302`，`.ssh-host-tools > .hu-select` | 主机工具栏变窄时，选框作为 flex 项需要可以缩到容器宽度。 |
| `plugins/ssh/src/ui/workbench.css:967`，`.ssh-monitor-bars > i` | 监控图采样柱从底部插值到下一采样比例，动画属于专业数据图。 |

上票的 TSX 例外仍可按源码定位。HomeCLI 的 `plugins/homecli/src/ui/AgentIcon.tsx:17` 文字候补随图标占位等比缩放。Safe 的 `plugins/safe/src/ui/SafeModule.tsx:299` 解锁失败短颤遵守减少动效，缺对应的共享错误反馈动效。SSH 的 `plugins/ssh/src/ui/WorkspaceCanvas.tsx:309` 拖动句柄和 `plugins/ssh/src/ui/FileWorkspace.tsx:326` 真实新标签链接分别需要拖放属性和链接语义。

## 验证

- 全机验证锁串行运行五个定向文件，91 项通过。HomeCLI `workbench-motion.test.tsx` 49/49；Safe `personal-workspace.test.tsx` 16/16（Safe 业务变更提交后、核心样式清理合并前）；SSH `workbench-motion.test.tsx` 13/13、`files-panel.test.tsx` 5/5、`ssh-panels.test.tsx` 8/8。SSH 和 HomeCLI 夹具仍有 React `act` 或 JSDOM 对 `<search>` 的提示。
- HomeCLI 首两次回归因工作树提示测试仍使用私有标记或查找错误层级而失败，已改用 Radix 实际提示节点，最后通过。选项栏的 32px 模拟超出只滚动本栏的断言也通过。
- 本票 28 个改动 TS/TSX 文件通过语法解析，`git diff 54520ff5...HEAD --check` 通过。

Lead 已在此前新构建实跑 Safe 保存与四主题 HomeCLI 原终端 1/1，以及 SSH mo10 窄屏回焦与原终端。那些结果对应此前集成点，本票终点的浏览器回归由 Lead 执行。

## 三域复验入口

- HomeCLI 跑 `tests/e2e/agents/homecli-terminal-canvas.spec.ts` 的「mo10 HomeCLI 四个终端标签切回时保持原实例与会话」及「hc05 窄窗收起辅助栏、键盘换栏和交换后保留终端，重载找回最后焦点」。同屏验证方向键、选择项入视口和页面滚动位置，检查文件提示的两次 Escape。用 `homecli-machines.spec.ts` 的远端历史固定用例验证键盘可达、固定态持续和选定主机。
- SSH 跑 `tests/e2e/ssh/prototype-workbench.spec.ts` 的「P05 抽屉高度、菜单回焦与独立文件页签」及 `tests/e2e/ssh/lifecycle.spec.ts` 的 mo10。用 `tests/e2e/ssh/import.spec.ts` 的八种格式导入及取消零写入用例复查长表单正文滚动、固定动作和旧凭据未被改写。窄窗口触屏直接打开文件行尾菜单，Escape 归还触发器。
- Safe 跑 `tests/e2e/workflows/ops-ux11.spec.ts` 的桌面账号保存及四个主题旅程，再用 `safe-tags.spec.ts` 的多标签搜索和离场锁定验证：锁屏首焦点、长条目编辑时正文可滚、保存后回到原搜索、锁库不保留明文。主题验证同时切浅深与减少动效，观察 Shell 图标、Space 身份色和有文本标签的连接状态。

Modern Web Guidance 用于核对标签滚动、仅悬停入口的键盘和触屏可达性、原生对话框及减少动效。

## 未运行

本票未运行 E2E、截图、构建、全仓 lint 或类型检查。这些验证由 Lead 使用集成制品按时段执行。
