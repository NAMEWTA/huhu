# 02 · 字体与主题验收

2026-12-20，Windows x64，基线 067fa2988 上的 v0.0.15 工作区。以下定向测试按文件逐次运行。

| `pnpm exec vitest run` 的参数 | 通过 | 失败 | 跳过 |
| --- | ---: | ---: | ---: |
| packages/ui/test/theme.test.ts | 54 | 0 | 0 |
| packages/ui/test/terminal-view.test.tsx | 3 | 0 | 0 |
| packages/editor/test/plain-text.test.tsx | 17 | 0 | 0 |

主题用例覆盖八套配色、文字对比度、动态字号及主题不再改写字族。Web 的真实通知场景通过 Chromium 字形接口确认未读数、中文标题、混合数字的正文和时间均来自随包的 Noto Sans SC，各角色使用同一个字族，字重和字号可按层级调整。编辑器的上游样式由生成器统一映射。终端数据保留固定列宽及自选项。

已执行主题、编辑器样式和第三方声明再生成。根 `pnpm build` 通过，生成 Web、桌面与 CLI。Web 产物包含 98 份 Noto Sans SC 字体分片，合计 4,491,296 字节。桌面渲染产物的编辑器样式冲突计数 A/B/C 均为 0。未对每一个插件逐屏截图，未在本机执行完整桌面旅程。
