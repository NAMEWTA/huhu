# 09 工具插件实施与验收

2026-12-29，Windows，Node 24.21.0。验证对象为 [plugins/tools](../../../../../../plugins/tools/)、Engine 与工作台注册、插件排序、标签生命周期及其定向测试。开始于 `bf578cf4598e5ee4362c6c7c909195cfc6ac57e8`，期间其他任务推进到 `b0790a4039c42104a82d0764293f06b592cb4752`。对应[工具实现提交 `43da770f5`](https://github.com/NAMEWTA/huhu/commit/43da770f57be83411d8c90b70c7bd349e4249c89)。本次只验证工具相关差异，未做发版验收。财务原型独立验证，见[原型走查](../prototype-review.md)。

## 影响范围

| 入口 | 输入 | 输出和副作用 |
| --- | --- | --- |
| 插件中心、侧栏 | 当前资料库启停选择 | 默认关闭。按现有机制登记和延迟加载工具模块。关闭标签释放密钥与结果。 |
| OCR | 本页密钥、文件、文件名、识别模式 | 工作台分块传输，明确提交后由引擎向 DeepSeek 发送一次 multipart。逐页输出，复制或另存 TXT 需主动操作。 |
| WebSearch | 本页密钥、查询、条数、正文选项 | 明确提交后发送一次 JSON。结果按文本显示，用户主动打开链接或复制内容。 |
| 权限 | 工作台身份、会话主体、操作 ID | 禁止网关开放。工具不发布跨插件服务，不写账务和知识库，不把服务商结果存入持久操作回执。 |

## 定向复验

按文件串行复验，共 12 项通过，0 项失败。按用例名称过滤的另 4 项未运行。Windows 的 pnpm 12.10.1 自动切换启动器无法识别本机无扩展名的 pnpm 文件，直接执行和默认安装检查均在测试开始前退出。未重装工作区。使用现有 node_modules 本地依赖和工作区链接，在本次进程设置 `pnpm_config_verify_deps_before_run=false`，用 `pnpm.cmd --pm-on-fail=ignore exec vitest run <文件> --maxWorkers=1` 运行。所有临时写入指向 D 盘，NTFS 未报告 inode 使用率。

| 测试文件 | 核对内容 | 结果 |
| --- | --- | --- |
| plugins/tools/test/deepseek.test.ts | 内置及外部拒绝、主体隔离、片段期限和拼接、边界、异常响应及不额外抓取 | 5 通过 |
| apps/engine/test/deepseek-tools.test.ts | 真实 HUHU 引擎和回环 HTTP、模拟供应商、拒绝网关开放和 CLI、精确的 multipart 与 JSON、重复调用和错误脱敏 | 1 通过 |
| plugins/tools/test/workspace.test.tsx | 输入验证、选文件不外发、分页、清除密钥、正文、危险链接、断开及防重复 | 2 通过 |
| packages/workbench/test/plugin-order.test.ts | 内置排序和已保存顺序 | 2 通过 |
| packages/workbench-app/test/builtin-ui-code-loading.test.tsx | 注册和启用只加载元数据，进入指定模块才加载对应界面 | 1 通过 |
| apps/engine/test/capability-catalog.test.ts | 仅 `-t "全内置模块启动" --testTimeout=30000`，覆盖所有内置模块及首次写入不占资料库根目录 | 1 通过，另 4 项按过滤条件跳过 |

`node scripts/check-plugin-manifests.mjs` 检查 11 个内置插件、688 项能力，无声明偏差。工作台的模块加载用例在原 30 秒限制下通过。使用 `checkUiAuthors` 检查工具页入口和注册组件，没有报告问题。

以下定向检查通过。类型检查分别运行 `node node_modules/typescript/lib/tsc.js --noEmit --pretty false -p <目录>/tsconfig.json`，目录为 `plugins/tools`、`packages/workbench-app` 和 `apps/engine`。oxlint 检查工具插件、引擎测试及两端注册表，Stylelint 检查 `plugins/tools/src/ui/tools.css`。已核对 Change 中的本地文件链接。`git diff --check` 核对本次涉及的跟踪文件，未发现空白问题。

## 可视操作

[OCR 分页与截断提示](https://github.com/NAMEWTA/huhu/blob/7d82f8f45a46e205af25a90a4c8371661325af4c/.agents/skills-hub/dev/changes/2026-12-28-accounting-firm-books/evidences/tools-result.png) · [WebSearch 窄屏展开正文](https://github.com/NAMEWTA/huhu/blob/7d82f8f45a46e205af25a90a4c8371661325af4c/.agents/skills-hub/dev/changes/2026-12-28-accounting-firm-books/evidences/tools-search.png)

图片链接固定到原始提交。两份截图原件在 `temp/skills-hub/dev/2026-12-28-accounting-firm-books/deepseek-tools/`，文件名为 `tools-result.png` 和 `tools-search.png`。

用本机 `temp/skills-hub/dev/2026-12-28-accounting-firm-books/deepseek-tools/visual.mjs` 临时装载实际 ToolsModule、HUHU 组件、主题及 EngineProvider。仅模拟引擎响应，拦截浏览器外部网络。无头 Chromium 151.0.7922.34，合成 PDF 数据为 3 MiB 加 2 字节。选择后无调用，提交后收到两次分块和一次识别，第二页有截断标志。手动复制降级、翻页、下载、搜索框 Enter、正文展开和清除密钥均走查。1080 与 360 像素窗口未见整页溢出。取证是组件演示，并非桌面或安装包实机图。

## 首次失败与处理

- 初次页面测试发现密码格式校验排除了小写字母，统一了界面与引擎的规则。jsdom 缺少 ResizeObserver，测试补入观察器替身。无头浏览器没有可写剪贴板，改为检查手动复制对话框和关闭后继续操作。
- 首次按需加载测试两次超过 30 秒。临时逐个跟踪模块，确认各模块按需装入，撤销诊断代码后以原 30 秒限制通过。首次根目录用例的过滤参数不适用于 Vitest，改用 `-t`。该用例首次触及默认 5 秒限制，复验仅在命令行指定 30 秒，仓库超时配置不变。
- 首次 oxlint 指出文件名正则包含显式控制字符。改用 Unicode 控制字符类并复验。初次截图中页码选择器占据整行，收窄到工具栏内后复查。

未接入任何真实密钥或客户材料，未向 DeepSeek 发起收费请求。未验证服务可用性、实际计费、识别准确率、100 MiB 满载或供应商延迟。未运行全仓套件、真实 Electron 窗口、安装包和发布。
