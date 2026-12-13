# 03　一屏继续工作并编辑卡片

**待确认，未实施。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J03、J04 · A03–A11、[设计细则](../design.md)和[项目约束](../plan.md)。仅在[用户确认](../prototype-review.md)覆盖本项所需的页面及状态后实施。

从卡片看见足够记录并直接操作，在编辑模式修改布局、取消、恢复和保存。

## 开工条件和范围

- 直接依赖[01](01-controls.md)、[02](02-shell.md) 的控件及外壳尺寸，尤其是可用内容宽度、控件实际点击范围和窄屏切换条件。
- 只改工作台及卡片贡献视图。用真实网格和卡片宽度布局，保留六列定义、持久化、碰撞、拖柄、触摸和键盘。与知识库、任务模块共用的文件由所属票整合。
- 现有入口以 4b3e1ad5c 为查询起点，实施时复核最新代码。[packages/workbench/src/home](../../../../../packages/workbench/src/home) · [plugins/notes/src/ui](../../../../../plugins/notes/src/ui) · [plugins/tasks/src/ui](../../../../../plugins/tasks/src/ui)

## 体验基准

按 [P5 资源版本与确认范围](../prototype-review.md)打开 [home](../prototype/index.html#home)、[home-edit](../prototype/index.html#home-edit)、[home-catalog](../prototype/index.html#home-catalog)、[home-config](../prototype/index.html#home-config)、[home-params](../prototype/index.html#home-params)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[cards.js](../prototype/js/workbench/cards.js)、[widgets.js](../prototype/js/core/widgets.js)、[home.css](../prototype/css/home.css)、[layout.js](../prototype/js/workbench/layout.js)，定位到 `pages.home`、`renderCard`、`.metrics`、`.home-entry` 和 `.card-center`、`openCatalog`、`actions.config`、`moveCard`、`checkedLayout`、`beforeLeave.home` 与 `.flip-face`。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 按[M02–M04](../motion.md)复核已确认的交互。重放[加号](../prototype/index.html#home-quick)的亮滴、展宽、显字、反白与逆向收回。四个入口走原命令，工作台「新建」仍到知识库。核对相邻卡片边光、切换范围、完成撤销和数量更新。编辑中保留全部卡片工具。
- [ ] 1440 × 900 下量主动作、五条任务、四篇笔记与页脚。勾选、筛选、计时、暂停、重置，确认目标更新。空资料和长标题也有可达动作。
- [ ] 进入编辑、目录搜索、翻面、添加、调整尺寸、隐藏再恢复。先取消整次编辑核对无写入，再保存并重开。损坏文件、冲突、只读应保留原失败和重试路径。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [ux-shell-workbench](../../../../../tests/e2e/workflows/ux-shell-workbench.spec.ts)、[dashboard-appearance-package](../../../../../tests/e2e/workflows/dashboard-appearance-package.spec.ts)、[workbench-pages](../../../../../tests/e2e/workflows/workbench-pages.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
