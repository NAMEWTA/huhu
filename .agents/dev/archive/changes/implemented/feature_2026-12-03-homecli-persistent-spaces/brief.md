# Home CLI · 按机器组织的持久 Space

2026-12-03，交互方案 v5（`fd8aa7a8…`），已获用户确认（[批次 Q6](../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#q6)）。打开 [可操作原型](prototype/index.html)，初始画面是本机的「Huhu 开发」。项目下可以看到主工作树与 feat/review。另一个项目 Atlas 也有同名分支，ubuntu26 下还有远程的「Huhu 开发」。[走查步骤与版本](prototype-review.md)

## 用户想完成的事

日常工作从选择本机或服务器开始。用户为项目保存一个 Space，在里面启动几个 Agent CLI 和普通 Shell。同一项目有多份 Git worktree 时，侧栏应认出每份检出及其终端。第二天回来，仍能找到这个项目，也能接回仍在运行的终端。即使先在命令行启动了 HC，回到 Home CLI 也应能判断「它在哪台机器、属于哪个项目、我能对它做什么」。

用户进一步确认每个项目一个 Space，同一项目内可把不同 worktree 放在同一标签的左右分栏。分栏标明自己的 worktree，文件和变更跟随用户当前所在的一栏。[四项产品决定及原答复](decisions.md)

本轮原话包含「我创建了 space 之后，这个是会持久化的存在在那里了」「底层的交互方式还是使用 HC」「现在只需要……形成一个新的 change」「这个原型也得很清晰」。文中的 ACL I 按上下文理解为 Agent CLI，T3 call 按仓库中已有的一手参考 T3 Code 调研。本次交付到可审阅的规格和原型。产品实施另行决定。

用户在三张批注中补充了跨插件的一致性目标。选一棵文件树后，在笔记和终端中可以凭相同的目录行和文件图标继续找文件。看工作树变更和看 Vault 同步时，都可以进入 Orca 式提交图谱，沿父提交打开具体差异。侧栏中的每个 Space 拥有自己的识别色，两个不同机器上的同名项目也能分清。[文件树批注](source/01-shared-file-tree.png) · [图谱及 Vault 批注](source/02-orca-graph-vault.png) · [配色批注](source/03-space-colors.png)

第二轮批注聚焦三个日常动作。找文件时，工作树操作应在标题栏随手可达。管理服务器时，同一行就能认出机器、连接目标和状态。在全部会话里，应能先找出「本机有什么需要处理」，再按项目查看同一批结果。[文件标题栏批注](source/04-worktree-header-action.png) · [机器管理批注](source/05-machine-rows.png) · [会话工具栏批注](source/06-session-filter-grouping.png)

第三轮批注要求整理「Space 操作」的显示，并希望从这里管理所属机器，用一个小图标升级 HC。v4 参考 herdr-app 的 Space 弹出菜单和按机器显示更新结果的做法。本机项目与远程项目即使同名，菜单中的机器名、版本和升级动作也各指向自己所属的机器。[原批注](source/07-space-menu-hc-upgrade.png) · [herdr-app 源码与采用细节](research.md#herdr-app-的-space-菜单与-hc-更新)

第四轮批注把机器维护收成一个「检测与更新」图标。点一次即可核对这台机器的 HC，有新版便就地更新，已是最新版时直接显示版本号。另一张图标出「全部会话」的四个优先级标题，希望小色标能帮助扫读。v5 同时用形状与文字区分这四种状态。[检测与更新批注](source/08-hc-check-update.png) · [会话状态批注](source/09-session-state-markers.png)

## 怎么读侧栏和工作区

```text
本机
  Huhu 开发
    main          开发环境 · Shell         /work/huhu
    feat/review   接口调整 · Codex         /work/trees/huhu-review
                    核对用例 · Pi（子会话）
  Atlas 服务
    feat/review                           /work/trees/atlas-review
ubuntu26
  Huhu 开发       远端审查 · Claude Code
  未归类          /srv/ops 下的两个外部会话
```

初始标签左栏是 main 的 Shell，右栏是 feat/review 的 Codex。点「接口调整」会进入右栏。点 Shell 则会选中 main，旁边打开的文件和 Git 变更也跟到 `/work/huhu`。用户可以在命令行照常启动 HC，之后回到界面从目录找到它。规格里的「启动目录」指调用 HC 时的目录，终端里随后执行的 `cd` 只改变程序的当前目录。

## 打开原型先看哪几件事

先打开[本机的「检测与更新」](prototype/index.html?view=hc-check)。点一次看更新结果，再点同一个图标看最新版本号。打开[全部会话](prototype/index.html?view=sessions)，对照「需要处理」的组标记和组内「核对用例」的待命标记。其他入口和重置示例的方法见[原型走查](prototype-review.md)。

1. 展开本机「Huhu 开发」，点 main 和 feat/review 下的会话，观察实际检出路径、标签与窗格焦点。Atlas 下同名的 feat/review 属于另一仓库。
2. 在本机机器行点「＋」，创建一个空 Space。在里面启动 Codex，再向右分一个 Shell。刷新页面，观察机器、Space、布局和同一个终端地址。
3. 打开 ubuntu26 的「未归类」，进入「日志检查」，输入 `pwd`，然后点「保存为常用 Space」。同目录两个外部会话会一起出现在侧栏，当前终端接着用。
4. 回到本机，在 Shell 标题栏点「×」，再从侧栏打开它。然后从「…」选择「终止进程」。比较每一步后进程、视图和 Space 的去向。
5. 初始文件树展开 `src/ui`，选 `src/workspace.ts` 后点左边 Shell 比较 main 的同名文件。走查工具里的「笔记 · 同款 Vault 文件树」可并排对照字形。
6. 打开「变更 → 打开图谱」，点合并行、父提交和文件。底栏「Vault 同步对比」有另一组历史和同步方向。新建、隐藏、恢复 Space 并切换深色，可以看颜色是否容易分辨。

## 这次设计改变什么

已有代码已经实现 Space 保存、多机连接、分栏与真实 PTY。此次把侧栏的主路径收敛为 **机器 → 项目 Space → 工作树 → 会话**，普通文件夹 Space 直接列会话。展开一个正在工作的 Space 就能找到 Agent、普通 Shell 与子终端。「全部会话」保留跨机器按优先级寻找待处理项的用法。机器下的「未归类」保留原有按目录发现、直接附着与一键保存的工作流。

产品规则以[行为规格](spec.md)为准。HC 与 Home CLI 的职责、每项操作的入口和实现接点见[设计与操作对照](design.md)。外部方案的可借鉴部分、实际代码及其固定版本见[源码调研](research.md)。[决策记录](decisions.md)列出本轮建议与用户确认状态。本轮已整理为 [10 张任务及其依赖](plan.md)，各票附独立验收条件和同名待验报告。当前阶段为规划。
