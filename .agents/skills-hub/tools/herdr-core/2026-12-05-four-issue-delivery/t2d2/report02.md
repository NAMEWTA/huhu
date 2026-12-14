# #21 07 普通 HTTP 的 Notes 附图显示

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2d2`
- task — `task02.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2d2/task02.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2d2/report02.md`
- 业务验收报告 — [07 普通 HTTP 浏览器能力](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/evidences/07-http-lan-browser-capabilities.md) 由 Lead 更新
- 执行结果 — `done`

## 成果与运行指针

- 之前目录内已经保存中文笔记和 PNG，但普通 Web 工作台不能从工作台资源地址装入 Vault 附图。Notes 提供实际文档路径，Web 会话通过现有的可取消、按版本校验的 `vault.readRange` 读取附件。共享 `BareImg` 复用上游路径解析并通过 Blob URL 显示。编辑和阅读共用该渲染路径，Markdown URL 正常解码，Wiki 路径保留字面百分号。 [LAN 失败日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-module-operations-visual.log) · [Notes 文档宿主](../../../../../../plugins/notes/src/ui/documents/NoteEditorSurface.tsx) · [共享图片组件](../../../../../../packages/editor/src/vendor/open-knowledge/app/src/editor/components/Image.tsx) · [上游固定版本](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/editor/components/Image.tsx)
- 读取失败复用原有错误反馈与替代文字。附件、文档或连接切换及卸载取消读取、忽略迟到结果并释放 Blob URL。受宿主管理的本地图片以受权读取的 `src` 显示，浏览器只在原有直载路径使用作者的 `srcset`。Electron 原生协议与无宿主组件继续使用原地址，外部 HTTPS 和协议相对图片仍交给浏览器。 [组件差异登记](../../../../../../packages/editor/src/vendor/open-knowledge/PATCHES.md)
- 使用 Modern Web Guidance 的 HTML 与 JS 指南核对原生图像反馈与取消组合。对象 URL 与 AbortController 属于 Baseline Widely available。本机 Electron 44.9.1 自报 Chromium 152.0.7977.167，Lead 的 LAN 复现为 Chromium 158.0.8127.18、`isSecureContext=false`。 [指南日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-note-image-web-guidance.log) · [对象 URL](https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static) · [URL 释放](https://developer.mozilla.org/en-US/docs/Web/API/URL/revokeObjectURL_static) · [取消](https://developer.mozilla.org/en-US/docs/Web/API/AbortController)
- 工作目录 `/home/wta/projects/huhu`，基线 `ed71590151db39407099682affb511ebaf8ec426`。编辑器与 Notes 宿主文件、vendor 登记及定向用例留在共享检出，待 Lead 提交。目标文件的 `git diff --check` 通过。

## 验证

- 串行运行 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one packages/editor/test/document-images.test.tsx`。修复前 3 项失败，首个用例观察到实际编辑器输出目录图片路径而未获得 Blob URL。首轮修复后图片和生命周期断言通过，路径断言依赖了并发请求次序。改按每次打开时的路径集合核对后最终 3 项通过，退出码 0。 [回归文件](../../../../../../packages/editor/test/document-images.test.tsx) · [修复前](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_editor_test_document-images.test.tsx.1796484130488374935.log) · [最终结果](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_editor_test_document-images.test.tsx.1796484358256630371.log)
- JSDOM 用真实编辑器挂载和重开 Markdown、参考式及 Wiki 图片，覆盖已授权字节、缺失、拒绝、越界、连接与文档切换、迟到结果和释放。附件传输与浏览器解码在该用例中使用替身。未运行真实 LAN 验收、Electron 附件 Playwright、静态检查、类型检查、构建、打包或全量套件。真实 LAN 继续使用 Lead 原操作脚本，修复后核对 PNG 解码、页面可见和重开阅读。 [复验脚本](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-module-operations.mjs)

## 阻碍与接续

无实施阻碍。定向测试均已退出。

## Lead 验收

Lead 提交 `09aa92f4cf8e83bc550432f57751be0e4f4736ad`。新增的宿主测试纳入编辑器现有的严格宿主类型项目。编辑器、Notes 的类型检查以及 vendor 固定上游重放、来源目录和清单检查通过。Linux Chromium 已从 `85858721` 的独立产物验证中文笔记、PNG 解码与阅读重开。[实际 LAN 与截图](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/evidences/07-http-lan-browser-capabilities.md)
