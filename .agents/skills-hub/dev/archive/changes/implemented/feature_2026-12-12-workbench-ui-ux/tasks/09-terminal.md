# 09　终端布局和工作目录历史

**P7 已确认，[初测](../evidences/09-terminal.md)有六项交互失败，修正后单文件复测通过，待独立审查项与联验。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J10 · C01、C02、E03–E06、[设计细则](../design.md)和[项目约束](../plan.md)。[用户确认记录](../prototype-review.md#用户反馈与决定)覆盖本票。

同一机器的目录、工作树、会话和窗格各有独立身份。Agent 运行状态与历史互相可定位。

## 开工条件和范围

- 直接依赖[01](01-controls.md) 的公共控件、表面、字级和密度定义，供本页实际布局。
- 负责 HomeCLI 可见结构，保留已有终端尺寸计算、键盘序列与输入焦点。测试只使用独立 Core 和临时目录。
- 按[整合基线](../decisions.md#d20-跨-change-的体验与功能)核对开工日入口。[plugins/homecli/src/ui](../../../../../../../../plugins/homecli/src/ui)

## 体验基准

按 [P7 资源版本与确认范围](../prototype-review.md)打开 [homecli](../prototype/index.html#homecli)、[homecli-new](../prototype/index.html#homecli-new)、[homecli-files](../prototype/index.html#homecli-files)、[homecli-history](../prototype/index.html#homecli-history)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

详细走查见 [Agent 树](../prototype/index.html#homecli-agents)、[预览](../prototype/index.html#homecli-peek)、[分屏](../prototype/index.html#homecli-panes)、[恢复](../prototype/index.html#homecli-resume)、[分支](../prototype/index.html#homecli-fork)、[受限来源](../prototype/index.html#homecli-missing)。对应 [HomeCLI 页面](../prototype/js/plugins/homecli.js)、[状态和事件](../prototype/js/plugins/homecli/)、[布局](../prototype/css/homecli.css)、[终端](../prototype/css/terminal.css)和[历史](../prototype/css/history.css)。核心定位为 `hc.attach`、`hc.restoreAll`、`hc.listFor`、`hc.reopen` 和 `.hc-board`。外部参考与适配边界见[复用表](../reuse.md)。

## 验收

- [ ] 从[变更](../prototype/index.html#homecli-commits)或[审阅](../prototype/index.html#homecli-review)进入 [J10.5](../spec.md#j105-工作区变更)。点合并提交、换父节点与文件，宽屏图和详情并排，窄栏原位返回。确认相同路径不同机器、不同工作树之间不串读，返回仍保留已选文件、审阅状态和终端焦点。复用 [hc10](../../../../../../../../tests/e2e/agents/hc10-change-graph.spec.ts) 工作区图谱用例。
- [ ] 用 390px Web 和桌面验证同向嵌套分屏，每层仍可调。按[设计 06.2](../design.md)分开量可见线、命中与键盘步长。用超过当前一页的记录验证 P7 分段展示无漏重。解绑或撤权后不扩大可读根，不允许从缓存恢复会话。
- [ ] 按[M01、M04](../motion.md)复核已确认的交互。快速折叠再展开 [Agent 树](../prototype/index.html#homecli-agents)，检查子任务补位、人工等待与草稿。切换工作目录、项目、整机，再进入和退出详情，底片、键盘焦点和会话来源一致。
- [ ] 主目录、另一检出、相同前缀的兄弟目录、另一台机器同路径分别有记录。切换范围，按来源核对包含与排除。正式实现只调用已授权的历史能力。
- [ ] 标签内四向分屏、换位、调比例、缩放、收起、恢复和结束均限定在对应会话。验证滚动、草稿、焦点及非活动子任务的保留路径。
- [ ] 活动会话定位、无窗格预览、未归属会话分配、等待输入和未读完成有明确反馈。不重复创建原生会话。
- [ ] 恢复沿用原 ID 和目录，分支建立新 ID 并与原对话隔离。检查来源消失、目标离线、能力不支持和 Pi 的来源文件限制。Git 提交不混入对话。

- [ ] 在空态新建本地会话，使用无副作用的文本输出，收放工具侧栏后确认光标、字宽、滚动和输入正确。
- [ ] 退出新建或连接失败后仍能回到原空间。结束演示会话不影响其他会话。核对长路径下工具和退出均可见。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [web-terminal-widgets](../../../../../../../../tests/e2e/workflows/web-terminal-widgets.spec.ts)、[t3-ui-05-workspaces](../../../../../../../../tests/e2e/workflows/t3-ui-05-workspaces.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
