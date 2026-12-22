# HUHU 第四轮终检

**GO。5 项全部关闭，部分关闭 0 项，未关闭 0 项。** 对照[第三轮报告](adversarial-review-codex-r3.md)逐项核验，并在 12 份修订稿中交叉检索，未发现这 5 项引入新的矛盾。Lead 验收后可回收审核 worker，进入 `dev-prototype` 全套离线交互确认原型制作。各方案仍待用户确认。

## 逐项核验

### K08 · Closed · 无桥接恢复

[路线图](roadmap-and-prototype-plan.md)第 24 行 P6-B 已将桌面恢复页与设置中的重启引擎分开。启动失败或渲染崩溃后可点击“重新加载工作台”，成功回原目标，失败仍可重试。恢复页关窗提供“保留窗口”“重新加载工作台”“未确认保存，仍关闭”。与 `apps/desktop/src/main/window-error-page.ts:31–36`、`apps/desktop/src/main/index.ts:180–193,306–319` 和 `tests/e2e/window-chrome.spec.ts:314–342` 一致。

### M05 · Closed · 任务保存与草稿恢复

[规格](spec.md)第 15、31 行、[插件蓝图](plugin-experience-blueprint.md)第 18 行与路线图第 23 行 P6-A 一致。新任务主动提交才创建，已有任务保留失焦、切换、离开时的受控保存，撤权后拒写。桌面拟用 `.huhu/local/task-drafts/` 暂存，Web 浏览器草稿按库与身份隔离。原型覆盖断线留稿、离线重开、换身份不可见。原身份重连后，先用原 `intentKey` 查未决写入，再对照最新版本。

对照 `plugins/tasks/src/ui/TaskEditor.tsx:390–437,466–495,636–648,1020–1024,1185–1194`、`packages/workbench/src/state/browser-drafts.ts:7–22,42–55` 及 `tests/e2e/workflows/alignment-workbench.spec.ts:137–144,177–195`。离线重开是原型演示要求，桌面暂存路径仍属提案。

### M10 · Closed · 面板与侧栏材质

[决策](decisions.md)第 39–41、46–47、70 行和[设计系统](design-system-v2.md)第 42、46、83 行明确由 Q2、Q6 决定位置、模态和展开方式，Q3 决定材质。Q3-B 与 Q2-A、Q6-A 组合时，居中面板和悬浮栏均用不透明底。Q3-A 按主题与能力回退。[动效](motion-and-microinteractions.md)第 26 行和[界面审计](ui-audit.md)第 39 行一致。

### N04 · Closed · Safe 登记示例

[架构审计](architecture-and-code-audit.md)第 40、46 行已标明分层接口示意，第 58、95 行统一为 `builtin-engine-registry.ts`。第 77–91 行读取具名导出 `contributions`，按 `id === "safe"` 查找模块，缺项抛错，成功返回 `{ default: entry.component }`。与 `plugins/safe/package.json:6–9`、`plugins/safe/src/ui/index.tsx:8–27`、`packages/workbench/src/contributions.ts:23–32` 的导出和组件类型一致。

### F53 · Closed · 4 处 LF 计数

按原始字节中的 `0x0A` 计数，工作区与 `git show 81ed9dc1d:<路径>` 结果均与插件蓝图相符。

| 文件 | 蓝图行号 | 文档 LF | 工作区 LF | 产品提交 LF |
| --- | ---: | ---: | ---: | ---: |
| `plugins/ledger/src/ui/Records.tsx` | 52 | 837 | 837 | 837 |
| `plugins/ledger/src/ui/Budgets.tsx` | 52 | 645 | 645 | 645 |
| `plugins/ledger/src/ui/ledger.css` | 52 | 637 | 637 | 637 |
| `plugins/mail/src/ui/MailComposer.tsx` | 56 | 820 | 820 | 820 |

## 核验范围

Windows 主检出 `main`，HEAD `85b92d71173942c8f0127d5af38023515f997a15`。12 份修订稿合并 SHA-256 为 `200be7bec7ee5217cd97df806479b7b49afa27d6a2c3c215c79e4f1bf1b30d74`，与 task04 一致。使用 `git status --short --branch`、`git ls-files`、`git show` 和 Node 只读核对。仅复核上述 5 项及相关跨文档约定。测试文件只作源码证据，未运行构建、测试或原型走查。
