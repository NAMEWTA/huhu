# 离线原型与验证记录

[打开总览](prototype/index.html) · [建议顺序](README.md) · [组合验收](spec.md) · [任务依赖](plan.md)

2026-12-27 在 Windows 当前工作区走查。七个目录为同一批候选，均待用户确认。点击示例内的批准、发布、撤销或完成只改变该页样本。所有跨页跳转重新初始化，页面不访问真实资料库、设备或远程服务。

| 入口 | 候选 | 资源目录 SHA-256 | 定位 |
| --- | --- | --- | --- |
| C0 [实机反馈](../2026-12-25-issue-2026-12-23-fixes/prototype/index.html) | v5 | `1200920c59aabe87742d4a8f98d34fa7f657880435ddabc0fd928277fd0d33b5` | [场景与范围](../2026-12-25-issue-2026-12-23-fixes/prototype-review.md) |
| C1 [HomeCLI](../2026-12-27-homecli-unified-ai-herdr-substrate/prototype/index.html) | P1 | `bf37c9462091e5d1855a43b16c18813a3a183c32539d4c1874ed47bbfa53673d` | [场景与范围](../2026-12-27-homecli-unified-ai-herdr-substrate/prototype-review.md) |
| C2 [AI 网关](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/prototype/index.html) | P1 | `d03817201a1a03b4ed825e97ec103bcab5481afebbaf3f452c943fec03a56133` | [场景与范围](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/prototype-review.md) |
| C3 [长期记忆](../2026-12-27-standalone-long-term-memory-plugin/prototype/index.html) | P1 | `f0baa0f37206d200285f4a77809e76d35e42118ed28c2f7ee4d53c9f3dbc3817` | [场景与范围](../2026-12-27-standalone-long-term-memory-plugin/prototype-review.md) |
| C4 [任务](../2026-12-27-tasks-omni-inbox-issue-console-refactor/prototype/index.html) | P1 | `393046c68c0773275876563f9abddd733862a90515f66936bd80ac46b111f69a` | [场景与范围](../2026-12-27-tasks-omni-inbox-issue-console-refactor/prototype-review.md) |
| C5 [远程访问](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/prototype/index.html) | P1 | `175404cb399f14a4da1cc11b2efc4f2c25067b62e92a8e06b8e9d10db068ba80` | [场景与范围](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/prototype-review.md) |
| 总览 [总编排](prototype/index.html) | P1 | `781c438d824d50f73a33a3b5e9287aeb0b60d7586f97cea19fa55ce7a0d71742` | 见下方 |

## 本地复核

- 工作区基于 `1b0c84e2c`，只打开本批 HTML。无头 Chromium 以 1366 × 850 运行 7 组桌面走查，390 × 844 运行 7 组窄屏走查。末轮通过 14 组，失败 0，跳过 0，无页面异常和 HTTP(S) 请求。已退出浏览器。
- 首轮 13 组中 11 组通过。总览测试重复定位收起后隐藏的按钮，改为分别点击收起、展开。C0 导入对话框无法响应 Esc，改为原生 `dialog` 后验证焦点返回，复验 13 组通过。随后补窄屏账单与设置、宽窄导航回焦和设备移除验证。检查截图后修正标题拥挤、抽屉入口和切换主题时按钮颜色短暂不清晰。
- [总览脚本](prototype/view.js)验证六个链接数量、工作台和跨端筛选、收放和切换明暗。[公共脚本](prototype/shell.js)与[样式](prototype/ui.css)用于总览和 C1 至 C5，走查覆盖主导航、深色窄屏和切换到 Notion 触控密度。未逐一组合全部主题、密度和辅助技术。C0 独立样式保留对照场景。
- 按 Modern Web Guidance 核对原生对话框、焦点、响应式布局和减少动态效果。参考项目 `dev-ui-motion` 折叠示例，单独开合一次后 `aria-expanded` 返回 false。这里只验证文档原型。未执行产品单测、产品 E2E、构建、Android 测试或设备实测。其他平台按约放行，未实跑。
- 实际命令为在仓库根执行 `node temp/skills-hub/dev/2026-12-27-huhu-next-architecture-program/plan-check/check.cjs`。脚本及演示截图是本机临时证据，使用现有 Playwright 无头浏览器。场景和结果分别记录在上表链接中，不依赖脚本也可人工走查。

## 固定与恢复

本机快照保存在 `temp/skills-hub/dev/2026-12-27-huhu-next-architecture-program/prototype-candidate-01/`。快照按七个同级目录保存，已逐个核对摘要。恢复时在独立目录保持这些相对路径，打开总览。手工复核使用 `node .agents/skills/dev-prototype/scripts/fingerprint.mjs <成员目录>/prototype --expect <上表摘要>`。以后如替换共用脚本或样式，重新核对所有受影响的页面。工作区原件、验证脚本与快照均未提交或推送。

仅用户明确认可的版本和场景可标记确认。后续在对应成员记录日期、具体反馈来源、范围及资源版本，保留旧确认依据。未确认的体验不进入对应产品界面实施。
