# 通知主题与字体交付验收

[目标](brief.md) · [规格](spec.md) · [原型](prototype/index.html) · [原型评审](prototype-review.md) · [工作台图解](../../../../../../../docs/workbench.md#通知灵动岛)

2026-12-20，针对用户在 v0.0.14 的反馈独立建立 Change。用户委托设计，授权发布、校验五份制品及覆盖更新本机。未使用用户资料库作为测试数据。

## 合入与产品

- 起点 067fa2988，任务分支 fix/2026-12-20-island-theme-typography。产品提交 [313b183c3](https://github.com/NAMEWTA/huhu/commit/313b183c346ca47aeff964abdcb4bba90bfe75ba)，双亲合入 [684866484](https://github.com/NAMEWTA/huhu/commit/684866484f76bf57d25dbb8f91e831fe60d15232)，验证文件树 `5b3a35208d82383efe65057d2e0f25dded44feb9`。主检出、独立任务树和集成树的文件树相同，原子推送 main 和 v0.0.15，远端标签解引用一致。
- [通知及读写](evidences/01-notification.md)与[字体及编辑器](evidences/02-typography.md)共 96 项定向单测通过，Web 旅程复验通过。版本、lint、格式、类型、knip、桌面构建和编辑器样式冲突检查通过。首两次浏览器断言和修正均在对应报告内。
- [发行作业](https://github.com/NAMEWTA/huhu/actions/runs/50587061700) 5 项成功。Linux 全仓单测 4,530 通过，48 跳过。Windows、macOS、Linux 打包应用均为 6 通过，1 跳过，通知用例全部通过。服务端 1 通过，1 跳过。对照 Linux 打包图与原型，面板宽度均为 432，标题、未读标记、层次和底栏一致。实际工作台使用模块原生图标与包含日期的真实时间，键盘聚焦时才出现焦点环。三端均显示中文。
- 常规 CI 在原标签上发现上游目录文档与固定清单相差一行。48cf84c33 经 [08589e695](https://github.com/NAMEWTA/huhu/commit/08589e6958d22f3d0e0d92ee8c93eaf16c4652ca) 双亲合入主线，仅修改三份 Markdown。修正后 [test-vendor](https://github.com/NAMEWTA/huhu/actions/runs/50589688894/job/156100770452) 通过，9,159 项通过且 2 项跳过。保留产品标签，普通跨平台 CI 与发行分开记录。未在 Windows 用户桌面运行有界面测试。
- [v0.0.15](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.15) 已公开，发布前后五份制品与校验和一致。[发行记录](../../../../../ops/runs/2026-12-20-huhu-v0.0.15/summary.md) 含实际提交、作业、附件及本机状态。

## 复盘

触屏点击会留下悬停状态，换色过渡也有中间值。入口宜在展开前采样，终态颜色等过渡结束后再读。检查字体实际来源需采集渲染字形，以便发现缺字回退。宿主样式适配记录放在本项目的生成器和 Change，避免改变受固定来源清单约束的上游目录。没有新的兼容层或迁移。

## 本机更新

Windows 已完成原目录覆盖更新。应用、注册表和 CLI 均为 0.0.15，提交与正式标签一致。[现场记录](../../../../../ops/runs/2026-12-20-huhu-v0.0.15/steps/004-installed.md)。
