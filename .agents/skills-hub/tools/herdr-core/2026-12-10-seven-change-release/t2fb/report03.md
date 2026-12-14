# task03 执行回执

本机默认 Core，Lead t2dd，执行者 t2fb。实施已交付，待 Lead 验收。

从 60e0b7237 在指定工作树创建分支 batch/seven-ledger-month-fields，提交 948e610428f1715e3036657fe50e10e66a336f4c。仅修改 plugins/ledger/src/ui/Budgets.tsx 和 tests/e2e/workflows/ledger.spec.ts。提交后工作树干净。

## 实施与验证范围

- 当前 @huhu/ui 的 CalendarDateField 使用 day 粒度，MonthCalendar 选择具体日期。跨月复制沿用本域预算筛选现有的四位年份输入与 @huhu/ui Select，两处共用同一套 12 个月选项。独立源月和目标月各用具名字段组，显式必填，支持键盘选月。
- 日期值沿用 YYYY-MM。每组的命名表单字段提交完整月份，保留一个 source 和按界面顺序的全部 target。写入仍经过原 ledger.budgets.copy、版本检查与重复目标拦截，目标默认值和跨年计算继续用原 nextMonth。
- L6 预算 E2E 改为操作真实年份和月份输入，新增年份为空时的焦点、两个相同目标月的错误、修正后的 FormData 顺序、完成后返回“跨月复制”按钮的断言。沿用真实写入、再次复制跳过同名预算和预算页回读。
- Modern Web Guidance 已执行 search/retrieve，年月按与时区无关的部分日期处理。两文件 oxfmt --check、git diff --check 通过。

## 未运行

依派发要求未运行测试。候选 scoped oxlint 和真实应用焦点、验证反馈及写入行为待 Lead 定向复验。

```sh
pnpm exec oxlint -c oxlint.json plugins/ledger/src/ui/Budgets.tsx
pnpm e2e tests/e2e/workflows/ledger.spec.ts -g 'L6 预算页依同一筛选分页、批量编辑并显示逐月复制冲突'
```
