# t2pz / task01 回执

**P1-02 专业内分隔条返工已完成，等待 Lead 集中复验。**

- 分支 `batch/close-pro-tracks`
- 原候选 `c4c015bd8`
- 当前提交 `25b86cdf6`
- 工作区干净，全部改动已独立提交。

## 执行结果

已按要求完成 Modern Web Guidance 的 search 与 retrieve。

| 范围 | 实施内容 |
|---|---|
| HomeCLI | 嵌套分屏预留独立触控轨道，保留终端最小尺寸及键盘调节空间 |
| SSH | 调整自定义网格、连接面板、附属文件面板及文件列，隔离交叉命中与排序操作 |
| CommitGraph | 最窄图谱列保留完整调宽区域，限制多触点干扰 |

粗指针及混合输入采用 `any-pointer: coarse`，目标命中区域至少 44×44px。保留细指针原有尺寸，未修改公共分隔条及其他验收用例。

## 独立提交

| 提交 | 内容 |
|---|---|
| `8094d8f43` | 专业分隔条与必要布局 |
| `0a8ea5312` | 窄屏 SSH 分栏调节余量 |
| `25b86cdf6` | 针对性单测与独立 E2E |

按上述顺序集成。

## 未运行验证

依照任务书，本票未启动任何验证、安装或构建。以下命令交由 Lead 串行执行。

```bash
pnpm exec vitest run plugins/homecli/test/workspace-canvas.test.tsx
pnpm exec vitest run plugins/ssh/test/professional-tracks.test.tsx
pnpm exec vitest run packages/ui/test/commit-graph-resize.test.tsx
pnpm e2e tests/e2e/workflows/ui09-professional-tracks.spec.ts
```

独立 E2E 包含四条用例。

1. UI09 Web HomeCLI 嵌套分屏切换指针后可触摸与键盘调节，原终端继续输入
2. UI09 Electron 提交图谱最窄列仍可调宽并选择提交
3. UI09 Electron SSH 连接面板和双栏文件表可独立调宽与排序
4. UI09 Electron SSH 自定义网格与附属文件分栏保存比例并保留原会话

## 验收缺口

实际命中、布局、触摸事件、键盘焦点及会话保持均待执行验证。混合输入使用单测模拟，E2E 使用 CDP 触摸模拟，SSH 窄屏场景将网格父容器收窄至 320px。尚无实体混合输入设备验收证据。

未派发其他 Agent，未操作远端，未读取真实凭据。