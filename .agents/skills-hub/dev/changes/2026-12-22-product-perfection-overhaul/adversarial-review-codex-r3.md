# HUHU 第三轮终局复审

**NO-GO。** 暂不满足回收审核 worker 后立即制作全套离线确认原型的条件。P6-B 仍只要求展示无桥接恢复页，P6-A 的任务保存约定会改变既有操作，Q3-B 与两处浮层的材质要求冲突。Q8-C 已纳入完整对照。登记示例和行数勘误不单独阻断原型。

| 第二轮留项 | Closed | Partial | Open |
| --- | ---: | ---: | ---: |
| Blocker | 5 | 1 | 0 |
| Major | 8 | 2 | 0 |
| Minor | 0 | 1 | 0 |
| 问题合计 | **13** | **4** | **0** |
| 事实微调另计 | **8** | **1** | **0** |

## 剩余最小修订

本轮把同一项修订引入的矛盾计入原编号。前三项影响原型行为，后两项是文档勘误。

1. **K08 · Partial · [路线图](roadmap-and-prototype-plan.md) 第 5、16、24 行。** 第 4、18–25 行已补 Q1–Q7、独立 Q3-Mono、Q8 三案、864/576 口径与外置版本记录。但第 24 行仍是“恢复页边界示意”，缺少[二审报告](adversarial-review-codex-r2.md)第 79 行要求的可操作出口。把该短语换成“模拟启动失败或渲染崩溃，进入无桥接恢复页，点击‘重新加载工作台’，成功回原目标，失败仍能再试。关窗时提供‘保留窗口’‘重新加载工作台’‘未确认保存，仍关闭’三个选项”。`apps/desktop/src/main/window-error-page.ts:31–36`、`index.ts:180–193,306–319` 和 `tests/e2e/window-chrome.spec.ts:314–342` 有独立路径。设置中的重启引擎按钮依赖宿主回调，无法覆盖此场景。

2. **M05 · Partial · [插件蓝图](plugin-experience-blueprint.md) 第 18、39 行及路线图第 18、23 行。** 计划审批、失权与冲突抢救已补。蓝图第 18 行同时限制了新建与已有任务的保存。应拆成两条。新任务须主动确认才创建。已有任务保留失焦、切换及离开时的受控保存，拟改为仅手动保存时须单列待确认差异。`plugins/tasks/src/ui/TaskEditor.tsx:390–437,1020–1024` 和 `tests/e2e/workflows/alignment-workbench.spec.ts:137–144,177–195` 明确失焦写回和撤权拒写。将 `.huhu/local/task-drafts/` 限于拟议桌面暂存，Web 沿用库与身份隔离的浏览器草稿。P6-A 补演断线留稿、离线重开、换身份后旧稿不可见。原身份恢复连接后，按原意图键查回未决写入的结果，再对照最新版本。依据 `TaskEditor.tsx:180–181,446–453,466–495`、`packages/workbench/src/state/browser-drafts.ts:7–22,42–55`。原型只模拟这些读写。

3. **M10 · Partial · [决策](decisions.md) 第 39、45–46、69 行，[设计系统](design-system-v2.md) 第 39–44、75 行及 [动效](motion-and-microinteractions.md) 第 26 行。** 候选色待验、两案链接对比度及启动背景已对齐。交叉抽检仍见 Q3-B 要求无毛玻璃，Q2-A 和 Q6-A 却指定玻璃。补一句“面板位置、模态与展开方式由 Q2、Q6 决定，材质服从 Q3。Q3-B 下居中面板与悬浮栏都用不透明底，Q3-A 按主题及能力回退”。不替用户选分支。

4. **N04 · Partial · [架构审计](architecture-and-code-audit.md) 第 40、46、58、77–85 行。** 已分层并标示意，但标题仍称可类型检查，示例直接导入 Safe 得不到所需的 `default`。`plugins/safe/package.json:6–9` 指向 `plugins/safe/src/ui/index.tsx:8–27`，仅以具名方式导出 `contributions`。标题改为“分层接口示意”，示例按 `id === "safe"` 从 `contributions.modules` 取组件，缺项走加载失败，成功才返回 `{ default: entry.component }`。第 58、85 行统一 `builtin-engine-registry.ts` 和 `builtin-registry.ts` 两种写法。

5. **F53 · Partial · 插件蓝图第 52、56 行。** 架构审计第 92–96 行的 28 个路径、逐项 LF 和 7/15/6 分组全部相符。另有 4 个较小文件本轮各少计 1 LF。第 52 行 `Records.tsx`、`Budgets.tsx`、`ledger.css` 依次改为 **837、645、637**，第 56 行 `MailComposer.tsx` 改为 **820**。工作区与产品提交的原始 LF 计数一致。

## 已关闭项核对索引

下表只列定位，不追加修订要求。

| 类别 | Closed 项与定位 |
| --- | --- |
| Blocker | K05 四槽与拒绝结算 [性能](performance-engineering.md) 32–34、路线图 20。K06 分域回查及开关回读 [规格](spec.md) 31、动效 41–42、路线图 23–24。K07 壳层入口、宿主和交叉选择 设计系统 57–68、决策 61–79。K09 先订阅与缺证重建 性能 47/55、[实验方案](breakthrough.md) 60。K12 准入与写前校验排除简单缓存 决策 16、性能 63。 |
| Major | M03 来源许可与重授 插件蓝图 20、路线图 24。M06 前缀与按键优先级 决策 34–40。M07 受管示例生命周期 决策 51–58。M08 书签范围、续传与还原 插件蓝图 47–48/68。M09 登记分层及回收 架构审计 44–78/86、路线图 46。M12 把手关闭与正文滚动 动效 27、[界面审计](ui-audit.md) 40。M13 测量口径 规格 43–49、实验方案 29–32/77。M14 首拆前重算基线 架构审计 92、路线图 46/60。 |
| 事实 | F05 门控路径 [总览](README.md) 19、性能 56。F10 帧预算与寿命 性能 85。F20 大信跳过条件 [简报](brief.md) 24、插件蓝图 12。F29 已保存且精确匹配 插件蓝图 28。F31 清单与 UI 命令 路线图 46。F37 底栏职责 界面审计 36。F38 现有搜索反馈 简报 20、界面审计 42。F56 倍数与缩减幅度待测 实验方案 17–18/38。 |

另核 K11，路线图第 48 行与性能第 12 行均已列出桌面入口和 Web 公开目录映射。

Windows · main · HEAD `85b92d71173942c8f0127d5af38023515f997a15`。12 份修订稿合并 SHA-256 为 `f5f18356f465cb31ea1779cdb6c8d4767b6ef6f52606a0632d4e04638e96facf`，与 task03 一致。通过 `git status --short --branch`、`git diff --stat`、`git ls-files`、`git show 81ed9dc1d:<路径>`、`rg -n` 和 Node 只读复算核验。引用的测试仅阅读源文件，未执行构建、测试或原型走查。
