# 12　判断插件与网关是否可用

**P7 已确认，待实施。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J13 · C07–C10、[设计细则](../design.md)和[项目约束](../plan.md)。[用户确认记录](../prototype-review.md#用户反馈与决定)覆盖本票。

区分已安装、启用、可运行和获授权，从目录找到阻塞项并回到同一能力。

## 开工条件和范围

- 直接依赖[01](01-controls.md) 的公共控件、表面、字级和密度定义，供本页实际布局。
- 负责插件中心与能力网关的状态、分组、详情和确认。保留宿主边界、敏感值处理及权限，不扩大外部可见范围。
- 按[整合基线](../decisions.md#d20-跨-change-的体验与功能)核对开工日入口。[packages/workbench/src/plugins](../../../../../../../../packages/workbench/src/plugins) · [packages/workbench/src/gateway](../../../../../../../../packages/workbench/src/gateway)

## 体验基准

按 [P7 资源版本与确认范围](../prototype-review.md)打开 [plugins](../prototype/index.html#plugins)、[plugins-permissions](../prototype/index.html#plugins-permissions)、[gateway](../prototype/index.html#gateway)、[gateway-config](../prototype/index.html#gateway-config)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[plugin-center.js](../prototype/js/plugins/plugin-center.js)、[gateway.js](../prototype/js/plugins/gateway.js)、[shell.css](../prototype/css/shell.css)，定位到 `pages.plugins`、`pages.gateway`、`pluginDetails`、`actions.mcp` 与 `.setting`。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 在真实新库和显式启用时核对插件、宿主入口和外部授权。按[知识工具表](../../feature_2026-12-12-markdown-wiki-memory/tools.md)比较切换后的发现与调用，撤下的向量工具不得残留在目录或授权面板。
- [ ] 按[M03、M05](../motion.md)复核已确认的交互。在原权限下停用再启用相关插件，功能栏与工作台加号同步移除、恢复相应项。验证旧菜单不再可点，入口顺序、授权与失败提示仍正确。
- [ ] 切换来源、过滤和插件详情，核对依赖、运行时与权限。试用可恢复的本地插件启停，确认导航与已打开页按原规则更新。
- [ ] 在未启用与端口错误下分别查看目录、修改和取消配置。保留错误及恢复入口，不能将外部不可达解释为没有能力。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [plugin-center-layout](../../../../../../../../tests/e2e/workflows/plugin-center-layout.spec.ts)、[gateway-package-boundaries](../../../../../../../../tests/e2e/workflows/gateway-package-boundaries.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
