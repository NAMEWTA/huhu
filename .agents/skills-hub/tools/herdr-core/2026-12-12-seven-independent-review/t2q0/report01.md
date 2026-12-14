# t2q0 / task01 / dates 返工回执

**P1-02 同源风险已完成独立返工，产品和测试已分别提交，待 Lead 集中复验。**

## 本票身份

- 分支 `batch/close-dates`
- 原候选 `c4c015bd8`
- 派发单指定 GPT 6.3 Astra xhigh
- 工作目录 `/home/wta/projects/huhu-qa7/.agents/dev/worktree/close-dates`

## 执行结果

已读取指定审查报告及规格，执行 zh-modern-web-guidance 的 search 与 retrieve 流程。

源码审查确认 Notes 日期按钮原最小高度为 30px，共享 DateFields 日期为 32px，翻月按钮为 28px，Ledger 日历也存在紧凑控件及单元格空间不足的问题。

已完成以下修改。

- **Notes MonthCalendar** 调整日期、翻月及今天按钮的触控区域，适配抽屉和窄栏。
- **共享 DateFields** 调整日期网格、日期分段、翻月、清除及期间选择操作，支持双月布局换行。
- **Ledger 日历** 调整日期及流水入口的触控区域，复用现有表格局部滚动容器。

在 `any-pointer: coarse` 下采用至少 44×44px 的触控尺寸。容器不足以容纳七列日期时，仅日期网格局部横滚，月份导航和外围操作保留原位。

未修改 `content-controls.css`、其他控件或已有 E2E。

## 独立提交

| 提交 | 内容 |
|---|---|
| `7b1048fe5385aab9fe0397f2deab899a6a7fa403` | 日记、日期字段和账本月历的独立触控区域与局部滚动 |
| `01fa5fc4d717ba6b8f0f740c97fa762c34077841` | 定向单测及独立日历触控 E2E |

共修改 9 个文件，均通过 `git commit --only` 明确提交。当前工作树干净。

## 待 Lead 执行的验证

以下命令均**未运行**，请串行执行。

```bash
pnpm exec vitest run packages/ui/test/date-fields.test.tsx
pnpm exec vitest run plugins/ledger/test/motion-adoption.test.tsx
pnpm e2e tests/e2e/workflows/ui09-calendar-targets.spec.ts
```

新增 E2E 共 5 个用例，覆盖 H5 320px、390px，Web 820px、1280px，以及 Electron 1280px。用例检查逐日触控尺寸与命中位置、局部横滑、页面溢出、键盘焦点、闰日选择、当日流水及跨月报表期间选择。

## 验证缺口

依授权未启动任何验证、安装或构建。实际渲染尺寸、触控命中、窄栏滚动和页面无溢出仍待 Lead 实机复验，暂不记为通过。

未派发其他任务，未操作远端，未读取真实凭据，未执行全局暂存或清理。

**交付状态为独立提交完成，可进入集中复验。**