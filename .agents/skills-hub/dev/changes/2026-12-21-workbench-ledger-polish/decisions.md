# 取舍与复用

- HUHU 现有 CrossfadeSwitch 自带 instant 与挂载、焦点管理。工作台切换时壳层先重排，再把旧插件套进新的布局做双层透明过渡，造成旧页位移与叠字。工作台及账本整页改为直接提交最终布局，局部选中标记继续反馈，插件内部的独立控件不一刀切禁动效。移除不再使用的缩放路径。
- 复用已装 ECharts、主题、金额格式、Disclosure 及现有工作台控件。temp/sources 的 orca 不解决这些问题。依据 [ECharts 柱图手册](https://github.com/apache/echarts-handbook/blob/27e5d82c72bfe0ee5ec6e1cb9c3cee8971f9da50/contents/en/how-to/chart-types/bar/basic-bar.md) 限制柱宽，参看 [BarSeries](https://github.com/apache/echarts/blob/51b1f214ab522b2737f2833b43a55b42fa219dc2/src/chart/bar/BarSeries.ts) 与 [Datawrapper 折线图建议](https://www.datawrapper.de/blog/line-charts)，金额按真实时点绘制，折线连接圆滑，不推演不存在的走势。仅在有比较意义时加载对应画布。
- 对照 [GOV.UK 文件上传](https://design-system.service.gov.uk/components/file-upload/)，选择动作与文件状态使用同一语言。保留真实输入，不替换文件访问机制。使用 Modern Web Guidance 的动态效果、键盘、文件表单、颜色及布局建议，Web 按 Baseline Widely available，桌面核对浏览器实测版本。
- 不改存储、旧数据、权限、外部 API、账本业务日与计算，不引入额外依赖或兼容分支。
