# 15　从检查结果定位设置

**P7 已确认，待实施。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J16 · C14–C16、[设计细则](../design.md)和[项目约束](../plan.md)。[用户确认记录](../prototype-review.md#用户反馈与决定)覆盖本票。

未检查、检查中、完成及失败分别可辨，可从通知和日志找到可处理问题与设置。

## 开工条件和范围

- 直接依赖[01](01-controls.md) 的公共控件、表面、字级和密度定义，供本页实际布局。
- 负责健康、通知、日志、设置导航及外观以外各页的框架，保留插件贡献与危险动作的现有保护。01 负责主题配置。
- 按[整合基线](../decisions.md#d20-跨-change-的体验与功能)核对开工日入口。[packages/workbench/src/health](../../../../../../../../packages/workbench/src/health) · [packages/workbench/src/settings](../../../../../../../../packages/workbench/src/settings)

## 体验基准

按 [P7 资源版本与确认范围](../prototype-review.md)打开 [health](../prototype/index.html#health)、[health-logs](../prototype/index.html#health-logs)、[health-notifications](../prototype/index.html#health-notifications)、[settings-host-access](../prototype/index.html#settings-host-access)、[settings-data](../prototype/index.html#settings-data)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[health.js](../prototype/js/plugins/health.js)、[settings.js](../prototype/js/plugins/settings.js)、[workspaces.css](../prototype/css/workspaces.css)，定位到 `pages.health`、`actions.healthRun`、`settingsContent`、`appearance` 和 `.theme-card`。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 设置与检查结果沿用 [Wiki 01](../../feature_2026-12-12-markdown-wiki-memory/tasks/01-local-search.md) 切换后的字段。核对[存储页](../../../../../../../../packages/workbench/src/settings/StoragePage.tsx)通用全文重建和取消、生成模型设置仍可用，不复原向量选项。
- [ ] 按[M01、M02](../motion.md)复核已确认的交互。[运行诊断](../prototype/index.html#health-report)时核对分支、辅助行、真实结果和定位。立即取消后不回写完成。断连和锁定有各自文案，减少动效时仍能辨认状态和重新运行。
- [ ] 在新资料库运行检查，逐项查看状态和建议，核对日志、通知、过滤与空结果。重复启动不能把前次结果显示成新结论。
- [ ] 访问快捷键、存储、网络和插件设置，改变宽度后仍能找到长路径、来源和取消。受限或失败时不捏造导出与授权成功。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [ux-system-settings](../../../../../../../../tests/e2e/workflows/ux-system-settings.spec.ts)、[ops-ux11](../../../../../../../../tests/e2e/workflows/ops-ux11.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
