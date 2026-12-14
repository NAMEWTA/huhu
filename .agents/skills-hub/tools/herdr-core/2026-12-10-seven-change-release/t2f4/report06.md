# UI09 专业内容四主题验收入口

t2f4/task06.md 已交付。在指定工作树从 16da5788a305e89ecd7beaefe464b063c99c55f6 新建 batch/seven-ui09-professional。提交 73c2e7e018c79bbd3d156540c82021091df3b115 只新增 tests/e2e/workflows/ui09-professional-content.spec.ts。

## 已有入口与证据

| AC4 项目 | 已有覆盖与边界 |
| --- | --- |
| 主题、密度、字号、编辑器周边与浮层隔离 | 本批次 [appearance-touch.log](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/appearance-touch.log) 的 F08、OP-D05、T3 外观均通过，共 4/4。F08 跨四主题深浅查看同一文件的富文本、元数据、批注和树菜单；OP-D05 核对相邻控件的样式隔离。F08 每轮重新选文件，未逐次编辑落盘。 |
| ECharts | [既有整套记录](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final3/e2e.log)中 L5 桌面、独立 Web 两项通过，覆盖明暗切换后画布重绘、鼠标与键盘下钻同一组真实流水。它们仅切一次明暗，属于历史版本证据。 |
| xterm | 本批次 [ui06-ledger-native.log](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui06-ledger-native.log) 中 UX11 普通终端通过，核对同一 DOM、会话 ID、原输出和切换后的新输出。已有矩阵为 Notion 深、Vercel 浅、Apple 深、Claude 浅。 |

如需在整合候选重跑已有入口：

```sh
pnpm e2e tests/e2e/workflows/t3-ui-02-appearance.spec.ts -g 'T3 四主题设置组'
pnpm e2e tests/e2e/knowledge/theme-ok-tokens.spec.ts
pnpm e2e tests/e2e/workflows/ledger.spec.ts -g '图表随主题重绘'
pnpm e2e tests/e2e/workflows/ops-ux11.spec.ts -g '四个主题保留普通终端'
```

## 新增三项独立旅程

每项通过真实设置入口切换主题，在专业页面打开时用宿主切换按钮从浅色切至深色。四主题各两种模式，并覆盖默认 14、紧凑 12、触摸 18 的代表组合。

- ECharts 用账本协议创建 TWD 6.79 的单笔支出，在报表中读真实扇区绘制颜色、点击唯一图例隐藏与恢复扇区，再由画布和可读表格的键盘入口下钻，逐次核对同一笔“主题车票”。明暗切换后已展开的数据表应保留。
- OK 只首次打开文档，逐轮检查原内容、在真实 ProseMirror 追加标记、核对同一 Markdown 文件落盘。八轮的文本应连续累积。
- xterm 打开真实 HomeCLI shell，保存会话 ID 与终端节点，在八轮外观下核对节点身份、行前景色和前次输出，并以 shell 回显确认仍能收发。命令将标记拆成两段，发送命令本身不会造成预期输出的假阳性。

```sh
pnpm e2e tests/e2e/workflows/ui09-professional-content.spec.ts -g 'AC4 ECharts'
pnpm e2e tests/e2e/workflows/ui09-professional-content.spec.ts -g 'AC4 OK'
pnpm e2e tests/e2e/workflows/ui09-professional-content.spec.ts -g 'AC4 xterm'
```

使用当前集成版本的 Electron 制品与单 worker，xterm 使用 POSIX shell 和现有 HomeCLI 真实终端运行前提。按派发约定未运行任何验证。新增三项的运行结果待 Lead 取得，既有日志只对应各自记录的版本与断言范围。

## Lead 实跑补录

16da5788a 桌面构建上，ECharts、OK、xterm 三项分别通过（9.0、15.4、7.2 秒），总计 3/3，耗时 32.4 秒。[ui09-professional.log](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui09-professional.log)
