# 验收结论

[桌面与默认顺序](evidences/01-desktop.md) · [插件与依赖](evidences/02-plugins.md) · [发布和本机](evidences/03-release.md)

产品提交 `8fa1646f16182b58caa01ad64b00c8e8978250d2` 已进入 main 并以 [v0.0.16](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.16) 发布。本次后续归档不改变标签。Windows 11 上定向单测通过 127，平台跳过 3，端到端通过 8。未在本机跑全量。常规 CI 状态按[发行记录](../../../../../ops/runs/2026-12-20-huhu-v0.0.16/summary.md)的记录时点列出。

## 复盘

浏览器合成点击不能验证无边框窗口的拖动区域，使用 WM_NCHITTEST 逐点复核。启动闪烁应结合选择资料库前后子进程的时间线，区分测试启动器自身与引擎额外的 shell。未据此推断启动耗时。移入核心插件目录的代码仍受清单、共享样式和依赖边界检查约束。
