# 06　文本属性随排版行数增减高度

[实施记录](../evidences/06-properties.md) · [S2 规格](../spec.md#s2) · P1–P3。见[原始反馈](../brief.md)、[现状与复用依据](../baseline.md)及[统一约束](../plan.md#rules)。

直接依赖　无。

负责编辑器属性值的局部样式和必要回退。先测实际高度、行高、样式层和父布局。限定在文本属性，避免全局覆盖和无关 vendor 改动。同步编辑器说明。

可见交互按[用户确认的 v1](../prototype-review.md)实施。

## 计划验收场景

下列为规划时的场景。实际运行范围、观察结果与限制见本票[实施记录](../evidences/06-properties.md)与[整合报告](../evidence.md)。

- 空值和一行 title 在聚焦前后高度相当于单行控件。粘贴三行后增高，删除、撤销、切换文档后可缩回。记录各状态实际尺寸。
- 缩窄、放宽、输入连续长串和中文、输入法选词、显式换行、滚动至末尾，光标和按钮可达。强制走 Web 回退路径再测。
- Enter、失焦、撤销、URL 切换和重开保存符合原语义，标签、只读值和普通多行表单高度不受影响。

## 验证入口

- 在 `packages/editor/test/` 拟新增 `property-sizing.test.tsx` 验证文本值变更和回退逻辑。现有 `packages/editor/src/vendor/open-knowledge/app/src/components/PropertyWidgets.dom.test.tsx` 由独立 vendor 配置收集，只作为行为参考。真实高度由下述浏览器用例测量。
- 在 `tests/e2e/knowledge/editor-s3-properties.spec.ts` 补充或调整“短属性单行且随折行伸缩”，由 Lead 串行执行。以界面操作和实际副作用为准。
