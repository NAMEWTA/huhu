# 新建笔记、编辑反馈和集成回归

## 代码核对

- `node scripts/sync-version.mjs --check`、`pnpm typecheck`、`pnpm lint`、`pnpm knip`、`pnpm format:check` 通过。首次类型检查发现宿主缺少 newNotePrefix 声明，补全并全仓复跑。首次样式检查发现档案目录行覆盖共享控件样式，改用项目树行和选中状态。
- `node scripts/ok-patches.mjs --check` 报告登记 590 项，未登记和多余均为 0。核对 FileTree、NewItemDialog 和 PATCHES.md 上游基线及正向重放，更新补丁清单。
- 未在本机跑全仓单测和全量 E2E。跨平台、打包与常规 CI 分别记录。
- 根目录 `pnpm build` 完成。两个桌面渲染样式产物的 A、B、C 冲突计数全为 0。开发包记录了检出基线和版本 0.0.17，正式安装包的提交另查发布证据。

## 真实界面

在 Windows 独立桌面中运行 Electron 和无头 Web 浏览器。用临时资料库核对已填写的日期、文件夹与模板、取消和创建后的实际路径。手动新建的默认前缀为 YYYY-MM-DD 和一个空格，光标位于其后。输入标题无需先删除占位内容。导入模板落盘后原模板未改写。

完整编辑器和紧凑编辑器共享选择样式。初次发现按钮重置覆盖了选中行的背景。恢复基础层顺序后，浅色选中背景实测为 rgb(250, 238, 232)，深色为 rgb(62, 45, 38)。测试等待选中颜色的过渡完成后再检查从二级标题移动到三级标题，原行恢复。任务问号可用键盘打开，Esc 关闭后焦点返回，输入 @ 仍能引用资料。

## 用例范围

- `pnpm exec playwright test`，按 spec 路径与 `-g` 过滤，固定 1 个 worker。Windows 从隔离桌面直接调用项目的 Playwright CLI，未占用用户桌面。
- `knowledge/editor-compact-commands`、`knowledge/editor-parity-assets-template`、`knowledge/notes-ux` 和 `knowledge/journey` 验证紧凑命令、模板、笔记读写、完整编辑与宽窄切换。
- `shell` 与 `workflows/acceptance` 验证知识库笔记、任务和档案、随包示例。另测 `workflows/archives-tabs` 的类型与记录变更和 Markdown 共用会话，`workflows/u04-notes` 的快捷操作、双栏、分页、附件、查找与跨档案写入，`workflows/alignment-workbench` 的桌面写入和 Web 回读。
- `workflows/p7-knowledge` 首次收集时误用旧的日期函数位置，切换到共享契约。默认模式跳过的 3 项在 HUHU_P7_CAPTURE=1 及独立输出目录下启用，新建笔记与文件夹、档案分类与字段、正文与子目录写入 3 项全部通过。
- 首轮查找用例未包含档案子目录文件，查询时已纳入档案内容，保留内部元数据过滤。

最终集成回归 21 项和专用 P7 3 项全部通过。未将期间重复执行的用例累加。Windows 上每次只运行一项验证，内存和 C、D 卷余量符合仓库要求，NTFS 不提供 inode 使用率。

```text
pnpm exec playwright test tests/e2e/workflows/u04-notes.spec.ts tests/e2e/workflows/archives-tabs.spec.ts tests/e2e/workflows/alignment-workbench.spec.ts tests/e2e/knowledge/notes-ux.spec.ts tests/e2e/knowledge/editor-compact-commands.spec.ts tests/e2e/knowledge/editor-parity-assets-template.spec.ts tests/e2e/shell.spec.ts tests/e2e/knowledge/journey.spec.ts tests/e2e/workflows/acceptance.spec.ts -g "U04 |E04 |E04：|档案双栏|新建自定义档案|OP-D18|Notes 新建|从导入的本地模板|树菜单只显示|任务与档案|知识库：新建笔记|用户完整路径|MO08 档案列表|AR-16 随包" --workers=1
pnpm exec playwright test tests/e2e/workflows/p7-knowledge.spec.ts -g "P7 U04 新建|P7 U04 档案" --workers=1
```

## 命令面板复验

首个候选提交 `007e5145d` 的 [Linux 分支检查](https://github.com/NAMEWTA/huhu/actions/runs/50611579836/job/156169019705) 有 2 项速记用例失败。本机 `pnpm exec vitest run packages/workbench/test/command-palette-search.test.tsx` 复现 15 项通过、2 项失败。测试将所有查询模拟为权限对象，导致模板列表无法遍历。实际引擎返回字符串数组，工作台端到端用例已正常创建笔记。

按能力分别提供资料库、时区、模板路径三类结果。增加跨日日期前缀、无正文输入、资料库模板提交与失败回显断言。复跑 18 项全部通过。定向 oxlint 与 `pnpm --filter @huhu/workbench typecheck` 通过。本次修正只涉及用例和验收记录，应用源码不变。
