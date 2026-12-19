# 七项工作台改进验收

2026-12-19 · [批注](brief.md) · [规格与固定版本来源](spec.md) · [复盘](retrospective.md) · [正式发布记录](../../../../../ops/runs/2026-12-19-huhu-v0.0.11/summary.md)

[产品提交 4cd008ba8](https://github.com/NAMEWTA/huhu/commit/4cd008ba846afe98fb79a273b45229e89c05b762) 随 [v0.0.11](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.11) 发布。[发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/50469287497) 成功，发布前后核对 5 项制品摘要。后续提交按下文单列。

## 操作与结果

| 场景 | 核对结果 |
| --- | --- |
| 文件树 | 去除顶部不完整统计，区分文件类型底色。保留隐藏操作和底部总数。目录列出直属文件数，分页未完显示加号。 |
| 文件标签 | 真实树组件加载夹具。按唯一路径计算，选择属性标签后 11 项变为 3 项，包含空目录。清除后恢复 11 项和原展开状态。保留「标签列表」。 |
| 新建会话 | 按 Orca 的程序切换、模型检索和启动设置组织界面。验证 Tab、回车、无匹配时不启动，切到 Shell 再返回时恢复当前程序的模型和提示词，收起选项后提交仍带参数。 |
| 机器与 Space | 核对本机、远端、连接状态、新建入口、会话数量和折叠层级。 |
| 计划详情 | 检查受阻原因、来源、整理条件和触发入口。摘要按整小时显示，展开可核对真实秒数与锁定原因。 |
| 插件中心 | 列表开关可用键盘直接操作，当前详情不跳转。只读、限制和授权继续走原流程。 |
| 模板笔记 | 模板、保存目录和正文可独立填写，预览路径只保留一个扩展名。页面不再重复提示后缀。 |

## 本机与远端验证

- 8 个定向测试文件共 140 项通过。HomeCLI 72、自动化 22、插件中心 9、笔记依赖 14、文件树 7、资源入口 3、知识归档排期 10、知识任务 3。
- 通过全仓类型检查、lint、格式、knip、版本和开发证据检查。Open Knowledge 补丁按固定提交重放，1,545 个文件逐字节一致。
- 按 Modern Web Guidance 检索并读取表单、布局、选择及键盘交互指导。桌面目标 Electron 44.9.1 内置 Chromium 152，Web 按 Baseline Widely available 检查。无头 Chromium 158 检查 900px 浅色、320px 深色、宽屏及窄屏面板。预览使用真实组件与测试数据。本机保存 `temp/skills-hub/dev/2026-12-19-explorer-launch/HUHU-0.0.11.html` 和分项日志。
- 发行任务完成 Linux 全仓单测和类型检查、Windows x64、macOS arm64 与 Linux x64 的安装包 E2E 子集、Linux amd64 服务端核验。详见[制品记录](../../../../../ops/runs/2026-12-19-huhu-v0.0.11/steps/002-release.md)。

## 发布后在 main 验证

- [3cfd62036](https://github.com/NAMEWTA/huhu/commit/3cfd62036bdd07477657f147ef359698f903f2ab) 让插件列表使用窄屏抽屉的全部可用高度。390 × 840 夹具可见 10 个开关，320px 没有横向溢出。补充触摸密度下第六个开关可见的断言。复跑插件中心 9 项、lint 和格式通过。正式版含行开关，未含本次高度调整。
- 常规[标签 CI](https://github.com/NAMEWTA/huhu/actions/runs/50469287518) 的 macOS 单测首次出现待办输入修订变化和 SSH 隧道恢复超时。[原分支 CI](https://github.com/NAMEWTA/huhu/actions/runs/50469287504) Linux 的 AU18 首组终端查询多一次。两项 macOS 失败用例在 Windows 独立复测通过。
- [889999004](https://github.com/NAMEWTA/huhu/commit/889999004dc288b0c9c22f1f062a28bfde7d18bc) 仅调整测试时序。待办在重开后放行真实核对，SSH 在实际断开后把日期推进至下次排程，AU18 等待订阅后的首次终端核对再采样。保留真实网络读写和原性能断言。Windows 复跑前两项通过，三个涉及包类型检查、全仓 lint 与格式通过。[后续 CI](https://github.com/NAMEWTA/huhu/actions/runs/50473404201) 截至归档仍待完成。

## 未执行或未确认

本机没有运行全量单测、桌面 E2E、打包、依赖 Linux 和 Herdr Core 的 AU18、Linux 桌面与 Orca 逐页并排视觉比较，也未对百万用户负载做测试。常规 CI 与发行工作流各自独立，未将常规 CI 记作全部通过。
