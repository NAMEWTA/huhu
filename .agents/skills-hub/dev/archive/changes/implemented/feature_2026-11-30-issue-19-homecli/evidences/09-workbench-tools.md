# 09 接通 Agents、历史、文件、变更与设置入口验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/09-workbench-tools.md)

## 实施记录

**实施完成，待 Lead 验收。** 工作台提交 `cc5fd4bfb314aaf5862a10e5c2b6bb77a798dea1`，以原型 `4a87fc9c`、`wave/remote` 的 08 画布合同 `29560d09fb17b69cce93ab03238b28b8e83da4f6` 为输入。新增能力在既有描述符注册表绑定，对外 CLI/MCP 目录沿用原有授权。

| Issue §7 动作 | 生产入口与可核对结果 |
| --- | --- |
| Spaces / 新建 | 左栏分别列本机与 HC machine。选中已绑定的远端 Space 后，主区直接使用同一台机器的 08 画布。新建在所点机器分组内，编辑、隐藏、关闭移到该 Space 行的操作区。旧的常驻历史栏、Spaces 标题操作组和虚线新建控件已移除。新建菜单复用 Shell、Agent 检测及高级参数，官方模板通过目标 HC 查找并打开可见终端。 |
| Agents / Peek / 状态 | 将核对过的根会话和同机后代按父子组织。可查看运行、等待、需处理、已结束与待核实，支持按优先级或名称排序。固定和已读写入所核对的进程标签。Peek 读取原终端的当前屏幕。已有工作区会话沿用 08 的定位、正式分栏保留与 park。未绑定到工作区的原生子终端提供只读 Peek。 |
| 历史与搜索 | 历史由 Agents 区按需打开。桌面选中工作区的原句使用 05 的有界历史接口，按所选 machine、Core、provider/profile 与来源修订分页。会话选择按已核对的地址和 Space 显示，搜索结果标出机器和工作区。邀请 Web 的本机历史继续使用已允许的对话投影。 |
| Files / Changes / Worktrees | 文件面板沿用 04 的目标文件能力，显示大小与编码限制。Changes 先展示确认范围，再提交勾选文件。关联 worktree 可创建或打开。远端删除核对实际未提交文件和未推送记录。本机移除采用 Git 的干净工作树检查。 |
| 命令 / 设置 | Huhu 全局命令可打开搜索、历史、文件、变更或工作台命令。工作台 `Ctrl+Shift+P` 支持搜索和近期动作，可收起区域，按设备和 Space 克隆、切换或复位布局。字体、字重、字号、行高、字符间距和回滚行数由共享终端应用，颜色复用 Huhu 主题。 |
| 终端文件、链接与窄容器 | 按工作区、目标机及当前输入租约核对写入。仅将写入成功的普通文件或剪贴板图片路径按目标 shell 引用后插入，保持原终端代次且不附加回车。一次最多 8 个文件，每个最多 3 MiB。文件或行号链接由当前工作区定位，裸终端地址由来源机器解析。右键菜单遵守应用的鼠标模式。辅助栏按容器宽度切换为可关闭抽屉。 |

复用源码及动作来源见固定提交。 [Agents](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/agents/main.js) · [Peek](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/peek/main.js) · [Files](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/files/main.js) · [Changes](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/changes/main.js) · [Worktree](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/worktree/main.js) · [终端路径与数据送达](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/terminal/drag_paths.rs) · [链接](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/links.rs)

### 已运行

Linux x64，使用共享锁 `/home/wta/projects/huhu/temp/dev/verify.lock` 和 Node 24.22.1。每次一个文件或包。

| 入口 | 结果 |
| --- | --- |
| `pnpm exec vitest run plugins/agent-cli/test/workbench-tools.test.ts` | 3 项通过。含父子排序、路径引用和通过实际 Engine 在临时 Git 仓库拒绝旧确认并仅提交所选文件。 |
| `pnpm exec vitest run plugins/agent-cli/test/tool-exposure.test.ts`、`plugins/agent-cli/test/workspace-canvas.test.tsx`、`plugins/agent-cli/test/target-workspaces.test.ts` | 分别 12、4、4 项通过。新能力描述符补齐后，CLI/MCP 回归通过。 |
| `pnpm exec vitest run packages/ui/test/terminal-content.test.ts`、`packages/ui/test/terminal-paste.test.ts`、`packages/ui/test/terminal-view.test.tsx` | 分别 5、3、2 项通过，覆盖终端文件及行号链接、地址识别、粘贴输入限制和视图生命周期。 |
| `pnpm exec vitest run apps/desktop/test/settings-pages.test.ts` | 8 项通过。 |
| `pnpm --filter <包名> run typecheck` | `@huhu/plugin-agent-cli`、`@huhu/ui`、`@huhu/desktop` 均退出 0。 |

### Lead 待运行与未验证项

- `tests/e2e/agents/homecli-machines.spec.ts`「#19 09 工作台在同路径双机查看文件，从 Agents 与搜索定位原终端」「homecli 同路径双机各自预览、探测 CLI、启动和提交，移除 worktree 前确认影响」。
- `tests/e2e/agents/homecli-workbench-tools.spec.ts`「#19 09 狭窄终端拖入文件和粘贴图片，确认送达后插入路径且不回车」。
- 工作台与冻结版 herdr-app 的同态实机视觉、实际 Electron 缩放与跨显示器 DPR，由 Lead 在候选上核对。本轮未运行 E2E、开发服务器、打包或截图取证。
- 远端上传通过 HC，桌面控制权为前置。目录复制、跨机器引用路径与未获控制权的输入没有入口。Windows/macOS、真实 SSH/密钥、物理远端机器和发布制品 **未验证（用户自测）**。 [运行附件](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-19-homecli/09-workbench-tools/)

### 第三轮审查复验（task06）

修复提交 `873f9f3e75856995d434c7d1484abda6398ea1ac`。

- 本机与目标机 Changes 用同一 Git 内容快照计算版本。打开差异时核对列表版本并从快照读取，提交时从同一快照构造所选文件的预期树。Git 仍负责提交指定文件并保留未选暂存。提交前对 Git 已准备的索引核对树、HEAD 和分支，拦住确认后到落盘前的再次改写。选中和未选中的索引边界由真实 Git 夹具验证。 [Git 提交实现](https://github.com/git/git/blob/v2.53.0/builtin/commit.c)
- 目标文件写入前记录仅含路径与机器身份的清理凭据。写入必须使用已创建的目录。取消、错误回执或失去控制权时，用独立的限时请求清理原目录。目标离线时保留清理记录，重连后继续核对并清理。成功返回的文件仍可供终端使用。
- Linux、Node 24.22.1，持共享验证锁运行 `pnpm exec vitest run plugins/homecli/test/workbench-tools.test.ts` 和 `pnpm exec vitest run plugins/homecli/test/target-workspaces.test.ts`，分别 3、6 项通过。复验覆盖同一文件、同状态的两次保存，最后一次 Git 提交进程启动前改写，目标写入取消、掉线重连、迟到写入及控制权撤销。三条失败基线及通过日志见 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/08-terminal-canvas/review03/` 下的 `local-red.log`、`target-red.log`、`transfer-red.log`、`local-final.log`、`target-verified.log`。 `pnpm --filter @huhu/plugin-homecli run typecheck` 通过，见 `types-verified.log`。
- Lead 在 [homecli-workbench-tools.spec.ts](../../../../../../../../tests/e2e/agents/homecli-workbench-tools.spec.ts) 运行「#19 09 同一文件再次保存后，旧的提交确认会被拒绝」及「#19 09 狭窄终端拖入文件和粘贴图片，确认送达后插入路径且不回车」，并复跑 [homecli-machines.spec.ts](../../../../../../../../tests/e2e/agents/homecli-machines.spec.ts) 的「homecli 同路径双机各自预览、探测 CLI、启动和提交，移除 worktree 前确认影响」。真实远程 HC、SSH 主机及密钥、Windows/macOS 和 release 打包 **未验证（用户自测）**。

### 第六批 E2E 后续修复（2026-12-01）

实现提交 `b1868c5f`。Lead 的 `e2e-6-21` 两例和 `e2e-6-22` 五例在进入工作台后被裁剪区挡住了真实点击。homecli 的外层是 `inline-size` 查询容器，也是 shell 内容区的 flex 子项。外层因缺少伸展规则而按零内在宽度计算。修复让它取得 shell 的可用宽度，并以这段实际宽度触发原有容器断点。

同一 Chromium 几何夹具在 1280×800 和 800×600、125% 缩放两档复现旧外层宽度为 0。修复后外层分别填满 1280 px 和 800 px，添加机器、新终端、工作台命令三处中心命中均成立。此处只加载项目 CSS 和最小 DOM。现有用例保留真实点击。Linux、Node 24.22.1 持共享锁运行 `workbench-tools.test.ts` 3 项通过。Lead 复跑 [homecli-workbench-tools.spec.ts](../../../../../../../../tests/e2e/agents/homecli-workbench-tools.spec.ts) 两例与机器入口。日志和用例见 [11 候选](11-candidate.md#第六批-e2e-后续修复2026-12-01)。

### 第七批 E2E 后续修复（2026-12-01）

实现提交 `75a68f220847bd9ee4a1f0d0d97dc198a3ca1bdf`。`main@06922041` 的 `e2e-7a-7` 已进入工作区变更面板并读到 `reviewed.txt` 的差异。共享 `Field` 缺少 `htmlFor` 时以 `span` 渲染字段名，现有用例因此无法通过“提交说明”定位输入框。`WorkbenchChanges` 用 React `useId` 为每个实例建立原生 `label` 和输入框的关联。旧确认拒绝用例继续按标签输入、打开确认、再次保存，并核对提示、HEAD 和未提交文件。 [Lead 日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-7a-7.log)

Linux、Node 24.22.1 持共享锁运行 `pnpm exec vitest run plugins/homecli/test/workbench-tools.test.ts`，3 项通过，包含同一文件、同一状态再次保存后拒绝提交。`pnpm --filter @huhu/plugin-homecli run typecheck` 及 spec 的 TS 语法检查通过。 [运行附件](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-19-homecli/11-candidate/)

Lead 复跑 [homecli-workbench-tools.spec.ts](../../../../../../../../tests/e2e/agents/homecli-workbench-tools.spec.ts) 的「#19 09 同一文件再次保存后，旧的提交确认会被拒绝」。实施者未运行 E2E。真实远程 HC、真实 SSH 和密钥、Windows/macOS 及发布打包未验证（用户自测）。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：`workbench-tools.test.ts`、`review.test.ts`、`terminal-content.test.ts` 在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/agents/homecli-workbench-tools.spec.ts`（`c2-e2e-agents-1.log`）、`tests/e2e/shell.spec.ts`（`c3-e2e-rest.log`、`c6-e2e-hc.log`）与 `tests/e2e/workflows/acceptance.spec.ts`（`c3-e2e-rest.log`、`c6-e2e-hc.log`）通过。真实远程机器与平台剪贴板为未验证（用户自测）。
