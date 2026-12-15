# U09 · 终端、历史和变更

[原票](../tasks/09-terminal.md) · [源码交回及限制](../../../../../../tools/herdr-core/2026-12-13-alignment/t2rq/report02.md)

2026-12-13 回读 `alignment/ui` 的 23 个文件，提交 `d70c75355`。检查器接入变更和审阅，按仓库、检出、机器与连接区分选择；历史按已授权根逐页获取，目标机沿用已有能力限制，原生会话分支及恢复仍要复核权限。视图偏好不等于持久化布局。待验证已有范围外断言、窄屏实际设备输入与跨机恢复。

在同一版本逐文件执行 `pnpm exec vitest run`。history-catalog 9/9，workspace-canvas 13/13，workbench-motion 44/50。六个失败涉及目录切换、辅助栏几何、手机抽屉、深链、控制条和取消删除后的焦点。原件 `temp/dev/2026-12-12-workbench-ui-ux/tasks/09-terminal/ui-<用例文件主干>/`。交回修正，暂不签收。

[独立审查](../../../../../../tools/herdr-core/2026-12-13-alignment/t2s9/report05.md)要求核查读取时修订绑定、次级项目 worktree 查询失败时的归属以及远端拖放能力。均待复核。

[六项修正](../../../../../../tools/herdr-core/2026-12-13-alignment/t2rq/report03.md)见 `ee0d219e1`。将归焦提前至原检查器恢复的布局阶段，模拟与产品同步到 820px 并提供真实溢出尺寸。`ui-workbench-motion-r1` 复测 50/50 通过。四处 E2E 已同步，尚未运行。仍有独立审查的三项风险。

2026-12-14 Windows 接续。已复核[终端交回](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report01.md)的身份、提交 9cd086e3630fe741e2ecc4049a182b4504af9c35 和 17 个改动文件，git show --check 无异常。历史修订、检出归属、拖放与原会话定位需按回执补测。远端宿主不提供原生会话活动状态，须单列实测边界。未验收。

## Windows 定向测试

在 9cd086e36 上分文件运行，history 18、history-catalog 14、workbench-motion 53、workspace-canvas 13 通过。tool-exposure 选 3 项，首轮 1 过 2 败。测试临时目录原在主仓库下，两个普通目录解析到同一 Git 根。将 TEMP、TMP 改为独立的 D:\huhu-win-1214-1bcfae9，保持原产品代码和断言，桌面、CLI 和 HTTP MCP 三项全过。target-workspaces 两项首轮均因模拟远端 Git 输出含 Windows 盘符失败。302bf77c635ac050c75e6536e0d4b46298bf0a6f 修正夹具路径映射，定向再跑 2/2。合计 103 项通过。原件在 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/09-terminal/u09-win-*，逐轮保存 argv、head、changes、run.log 与 exit。其余 33 个未选用例和真实入口尚未验证。

## 终端与提交图谱复核 · 交回待验

[原票](../tasks/09-terminal.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report12.md)

2026-12-14。已核对派遣、提交范围和 git show --check。380e45f84 修正跨项目检出选择、历史恢复、SSH 每终端视图、断开前核对会话范围和提交图谱重开定位。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### Windows 第二次整合

43220654da9ba424a61c8a00a30487777772c2cd。原件 temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/merge-ui2/，各子目录保留 argv、head、tree、run.log、exit。检出切换和历史恢复 terminal 选 9 过 9，其余 46 项未选。history 全文件 14/14，homecli 类型通过。待处理与已读完成的区分、移动导航和会话预览还要核实。

## 已读状态和窄端入口 · 交回待验

[原票](../tasks/09-terminal.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report16.md)

2026-12-14。已核对派遣、提交范围和 git show --check。fe0f768fd 区分未读完成、待命与需要处理，补 Agents 展开和原会话返回。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### Windows 第三批合并验证

主线 b846a126ee978a9c8099fb5674f5bfb3b973acf7。原件在联合临时目录 integration/windows-1214/merge-ui3/，每目录保留树号、命令、退出和日志。workbench-sessions 4/4，target-workspaces 18/21。两个真实 Git 多步骤流程在 Windows 分别耗时 5570 和 5047 ms，超过默认 5 s。另一项 POSIX 目标的绝对路径在 Windows 无法直接执行。调整三个多次调用 git 的用例至 20 s，模拟目标临时目录改用 /srv/temp，由现有映射落到独立临时目录，Windows 通过 sh.exe 执行原脚本。target-r2 含临近超时的索引检查 4/4，未改业务期限。workbench-motion 57/58，motion-r2 单例复现。合成 click 未移动焦点，弹窗关闭时回到原右栏。按操作先聚焦打开命令面板的按钮，保留切换左栏及草稿断言，motion-r3 58/58。homecli 与 r2-homecli 类型检查通过，p7-list 仅列出 9 项。完整回归、双机和同候选取证待验。

## 触屏导航与已授权会话 · 交回待验

[原票](../tasks/09-terminal.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1df/report01.md)

2026-12-14。已核对派遣、提交范围和 git show --check。5680fe0e0 复用当前工作区会话，补原型顺序与历史入口。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## 终端草稿和跨检出范围诊断 · 交回待验

[原票](../tasks/09-terminal.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dc/report03.md)

2026-12-14。已核对派遣、提交范围和 git show --check。顾问建议逐步检查网格、原节点及会话代次，并核对原栏显示。跨检出历史已另行复测。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### 触屏实测和历史复验

独立合并 726b03082，merge-ui4/motion 60/60，homecli 包类型检查通过，win-p7-web-r3 指定 HomeCLI 1/1。Web 通过授权工作区启动测试会话，隔离 Core 提供进程状态，非真实第三方模型服务。win-p7-sessions-r4 跨目录、检出、项目和机器 1/1，等工作目录页面就绪再切项目，过滤器滚动可见，来源移走后按实际错误核对不可用、恢复与分支禁用、零启动。双仓预览后看不见未提交草稿，三栏有空屏或返回缺字，详见诊断回执。

## 分栏诊断 · 交回待验

[原票](../tasks/09-terminal.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dg/report01.md)

2026-12-14。已核对派遣、提交范围和 git show --check。b615433a4c63f6b484c30a3f0b4686351382f1bd 只变动 P7 双仓与分栏的诊断。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## 本机终端缩列与机器管理 · 交回待验

[原票](../tasks/09-terminal.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dg/report02.md)

2026-12-14。已核对派遣、提交范围和 git show --check。5fb5fc24d 的 win-p7-sessions-r5 为 0/2。缩列 139→92→57 后屏幕由 72 字变成 57 字，控制连接仍为 1195 字节、同一终端同一代次。第二条在机器管理退出后未归焦。cc611e606 改用 xterm 的光标行重排选项，限 Windows 本机 Shell，另区分机器管理准备与业务写入。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### Windows 缩列和准备中取消

merge-ui6 的 terminal 7/7，workbench 64/64。homecli、ui 两包 tsc --noEmit 通过。树 76979c2486115e3d50d489b76eb813d917983330。含真实 xterm 光标行的反复重排、后续输出，以及机器管理准备期间退出、迟到响应和写入保护。待真实终端复验。

### Windows 实测第六轮

5b41be61a 的 win-p7-sessions-r6 为 1/2。双仓工作区、审阅、Git 和同步核对通过，缩列到 57 仍保留草稿。机器管理焦点通过。三栏里前两栏各自草稿只命中一次。第三栏同一终端同一代次，初始 64 × 13，427 字节后进入控制模式，屏幕仍为空，未进入放大还原。

## 空白首屏复核 · 交回待验

[原票](../tasks/09-terminal.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dh/report04.md)

2026-12-14。已核对派遣与回执。顾问回执只读，优先核对画布与活跃窗格交集。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## 三栏真实可见区域 · 交回待验

[原票](../tasks/09-terminal.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dg/report05.md)

2026-12-14。已核对派遣、提交范围和 git show --check。29680a4a76332a8725a05c3521e1fa94eb7cb19b 诊断补充祖先裁剪和画布交集核对。仅在失败后比对滚动前后画面，保留原判定。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### Windows R7 裁切实测

merge-ui8 在独立检出上 workspace-canvas 14/14，通过 P7 会话 9 条收集。主树 bd2919602，产品沿用 7350e4b34 构建，仅新增诊断。17-integration/win-p7-sessions-r7 的双仓通过，Space 失败。第三栏 screen 顶为 883，画布底为 803，交集高 0，IntersectionObserver 为假。失败后仅滚动画布 199 px，交集高变为 119，提示符出现，52 字符，427 字节。节点、连接、代次、网格和焦点均未改变。仍按原失败记录，派 t1dg/task06 修复。

## 活动分栏局部定位 · 交回待验

[原票](../tasks/09-terminal.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dg/report06.md)

2026-12-14。已核对派遣、提交范围和 git show --check。25ce02eeb4b99fc934a39ebc12d85e685690083d 使用现有画布局部定位，挂载前先露出正文，输入获焦时露出末行。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### Windows 首屏与跨 Space 复测

合并树 23147cf7f7634c2182c5587e0e8a6a80d7e699a1 的画布单测 16/16，homecli tsc 通过。主树格式化后 ff0e2da7b，17-integration/win-p7-sessions-r8 双仓通过，Space 首次三栏提示符、三份草稿、放大再还原及取消关闭通过。切离并返回 Space 后失败。第一、三栏各有 68 字符和自己的唯一标记，光标行未命中完整输入；第二栏屏幕在局部画布交集高为 0，读取为空，未证明文字丢失。09-terminal/win-ui09-placed 的 Web 嵌套分屏触控、键盘与原终端输入 1/1。

## 切回时逐栏校验 · 交回待验

[原票](../tasks/09-terminal.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dr/report01.md)

2026-12-14。已核对派遣、提交范围和 git show --check。82d80e66f5865859e2b0ba5c2be873871dd29660 在超高窗格按实际光标行定位，测试保留 15 秒期限，逐栏用已有快捷键核实焦点和完整草稿。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### 合并裁决

p7-sessions.spec.ts 的冲突一侧为格式化。取 stage 1 用当前 oxfmt 重排，git hash-object 与 stage 2 完全相同。取 stage 3 保留新诊断再格式化，未更改原超时。merge-ui10 的画布 17/17、homecli 类型和 9 条收集通过。

## 首屏网格与缩列光标复核 · 交回待验

[原票](../tasks/09-terminal.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dv/report01.md)

2026-12-14。已核对顾问派遣、底层源码位置与实测。确认首屏生成与尺寸申请不在同一阶段，顾问指出本地 xterm 重排还会单独截列。Lead 实测三栏回到相同的越界光标地址。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## 首屏网格与逻辑光标 · 交回待验

[原票](../tasks/09-terminal.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dv/report02.md)

2026-12-14。已核对派遣、提交范围和 git show --check。e503883031ad4414aa60e85cda380a5f7c2ea045 传入本机已核验的 Shell 首屏网格，按软换行保持光标偏移。执行依赖当前 HC 和 xterm 的实现细节。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### 合并复核

merge-ui11 在独立检出运行。TerminalView、terminal-content 用例和 p7-sessions 用例涉及格式差异，先将共同祖先按 oxfmt 重排，逐文件确认哈希与主线完全相同，再重排子分支源码合入。terminal-content 11/11，terminal-view 3/3，terminal-bridge 7/7，ui 和 homecli 类型、终端边界退出 0。含中间光标位置、拆包、重排和控制权。依赖锁定版本 HC 首屏终止的 9001h/l 与 xterm 6 内部缓冲 x/y，后续升级需复核。

### Windows 实机

765d1a4418f2577aa196c5aec1bb0feaf4f453e6 上 U17 的 `win-p7-sessions-r10` 2/2 通过。临时按首屏源网格解码后由 xterm 重排，三栏的 68 字符各自完整唯一，重连后 64 列下光标与草稿末尾同为零基 (1,4)。与 r9、win-p7-cursor 同读，见[组合 03](../../process_2026-12-13-program-system-alignment/evidences/03-sessions.md)。`win-ui09-grid` 的 Web HomeCLI 触控后键盘操作 1/1。此路径涉及 HC 0.1.23 与 xterm 6.0.0 的内部表示，升级时须复测。

### 原生 Pi、PowerShell 和文件树

Windows 2026-12-15。F7 pi6 确认跨 Space 原窗定位，F8 11-hc 的 A6 以相同 PID 和原终端核对中断后继续输入、取消与另行确认终止，见[组合 03](../../process_2026-12-13-program-system-alignment/evidences/03-sessions.md)。hc02 使用模拟机器与实际树组件，修复后 End 真实末行可见。独立复核 t1fq 提出预览后还应证明自然滚动量，另测。

c1732515f 的 11-hc 按复核意见移除预览后的脚本滚动，验证上一行仍可见，1/1。21-walk 两个触屏宽度查找常驻工具栏失败，按实际入口由历史面板切换文件工具，walk9-ui 两条通过，原会话仍返回输入结果。
