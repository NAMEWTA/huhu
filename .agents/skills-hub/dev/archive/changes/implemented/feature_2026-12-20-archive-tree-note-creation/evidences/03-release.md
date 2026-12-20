# 交付

[正式发行版 v0.0.17](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.17) 的产品提交为 `98a5b3b659425bd16e7d4fc8056a6519ad9e6486`，附注标签对象 `8ec76a57fe9207c64989f04efb51c6f21df0e4ac`。发布前核对远端 main 和解引用后的标签一致。旧候选未公开，保留其失败与处理记录。公开后更新 README 和归档，不修改发布标签。

[发行流程](https://github.com/NAMEWTA/huhu/actions/runs/50617783060) 覆盖三个桌面平台、Linux 服务器和草稿生成。核对三个打包应用的内置提交、通知截图和回读测试。Windows、macOS、Linux 的 AppImage 和 deb、Linux 服务端共 5 份制品。公开前后核对文件名、大小、状态和清单摘要，逐项匹配 GitHub 的 SHA-256。Windows 安装程序下载后本地复算。详情见[发行记录](../../../../../../ops/runs/2026-12-20-huhu-v0.0.17/summary.md)。

[分支常规检查](https://github.com/NAMEWTA/huhu/actions/runs/50617782543)、[标签常规检查](https://github.com/NAMEWTA/huhu/actions/runs/50617782972) 与打包检查独立。记录时，main 的 Windows、macOS、Linux 已通过单测并进入端到端阶段。标签的 Windows、Linux 也进入端到端阶段。[标签 macOS 单测](https://github.com/NAMEWTA/huhu/actions/runs/50617782972/job/156188388211) 4498 项通过、83 项跳过、1 项失败。修改主机配置后启动之前的 SSH 作业，断言期待 VERSION_CONFLICT，实际获得成功回执。反查同一提交 main 的 macOS 单测已通过，Windows 本机 `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t "route edits and a second Vault"` 选中 1 项并通过。v0.0.16 到此版的 SSH 插件仅版本变化。未证明该差异已消除，常规工作流尚在运行时未能重跑该作业。三个打包平台均未启用 HUHU_PACKAGED_CREDENTIAL_ACCEPTANCE，相关的凭据专项均跳过。

Windows 全用户安装原位从 0.0.16 升级到 0.0.17。保留原安装目录，检查回退安装程序和 9 份示例文件备份。安装程序未签名，文件 SHA-256 为 `c9d70a30b40edf13c93538be1ca13c375fa9a0f35eb234b10b75ec653173e065`。经管理员确认后退出码 0。系统注册仅一项，程序和 CLI 均为 0.0.17，内置构建记录匹配 `98a5b3b659425bd16e7d4fc8056a6519ad9e6486`。公共桌面和开始菜单的快捷方式均指向当前应用，离线手册可以读取。Preferences 和 Local State 文件的摘要与安装前一致。

Windows 隔离桌面使用已安装的 HUHU.exe，指定临时用户目录和示例资料库。核对空白和模板选择、日期预填及光标位置、保存后进入笔记、档案编辑与取消、左右两栏下的双目录对照、880 像素窄窗折叠及深浅主题下斜杠菜单高亮。未打开用户正在使用的资料库。

## 补充验证

针对 v0.0.16 两条普通 CI 中分别出现的最近笔记和监控等待失败，在 Windows 的 v0.0.17 产品提交依次运行以下测试。每个命令只选中 1 项，2 项均通过。它们不能代替原平台全量 CI。

```sh
pnpm exec vitest run apps/cli/test/cli.test.ts -t ACC-PL-06
pnpm exec vitest run plugins/ssh/test/monitor.engine.test.ts -t "tool actions and dashboard sudo"
```

在无头 Chromium 下分别以 1280 像素浅色和 390 像素深色核对[交互原型](../prototype/index.html)。实际产品交互采用隔离的 Windows 桌面和 Web 浏览器，与原型验证分开记录。
