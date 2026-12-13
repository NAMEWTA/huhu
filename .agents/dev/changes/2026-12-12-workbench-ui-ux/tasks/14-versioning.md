# 14　查看历史差异并安全返回

**待确认，未实施。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J15 · C12、C13、[设计细则](../design.md)和[项目约束](../plan.md)。仅在[用户确认](../prototype-review.md)覆盖本项所需的页面及状态后实施。

能区分当前文件、快照、Git 变化与同步目标，在预览和取消间保持文件不变。

## 开工条件和范围

- 直接依赖[01](01-controls.md) 的公共控件、表面、字级和密度定义，供本页实际布局。
- 负责版本、比较、提交列表和同步 UI。保留对比区的专业坐标、恢复与冲突保护。只在临时仓库验证。
- 现有入口以 4b3e1ad5c 为查询起点，实施时复核最新代码。[plugins/versioning/src/ui](../../../../../plugins/versioning/src/ui)

## 体验基准

按 [P5 资源版本与确认范围](../prototype-review.md)打开 [versioning](../prototype/index.html#versioning)、[versioning-diff](../prototype/index.html#versioning-diff)、[versioning-git](../prototype/index.html#versioning-git)、[versioning-sync](../prototype/index.html#versioning-sync)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[versioning.js](../prototype/js/plugins/versioning.js)、[widgets.js](../prototype/js/core/widgets.js)、[workspaces.css](../prototype/css/workspaces.css)，定位到 `pages.versioning`、`addVersion`、`actions.restoreVersion` 与 `.diff`。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 按[M04](../motion.md)复核已确认的交互。连续切换比较方式和文件，选中标识与当前差异来源一致。返回或取消后焦点回到原目标。局部切换不改变代码区滚动或触发恢复。
- [ ] 从无历史的文件创建两版，切换比较方式，核对版本名、路径和差异内容。打开当前文件回到实际可编辑对象。
- [ ] 取消恢复后正文未改。长路径、横滚、无远端和无凭据时仍可读到状态和操作。不能对真实开发仓库写入。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [versioning-ux11](../../../../../tests/e2e/workflows/versioning-ux11.spec.ts)、[write-and-restore](../../../../../tests/e2e/workflows/write-and-restore.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
