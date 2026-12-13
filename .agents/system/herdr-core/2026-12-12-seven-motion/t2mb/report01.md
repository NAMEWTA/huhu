## t2mb · task01 回执

**实施完成，待 Lead 代交和运行验证。**

基线 `28fb491d502957dad9a0a81428ab0c5917f04f3b`，工作目录 `/home/wta/projects/huhu-scroll-proof`。

**交付文件**

- `tests/e2e/helpers/ux-motion-trace.ts`
- `tests/e2e/helpers/ux-motion-wheel-trace.ts`
- `scripts/ux-motion-wheel.test.mjs`

已实现滚轮独立合成呈现解析，保留原主线程有效呈现路径、64 位标识原文和证据下标。新增 49 个回归用例，覆盖正反原件、轨道复用、错误关联、部分呈现和缺失证据。

未修改页面、采样、验收门槛、20 次要求及原始证据。

**提交状态**　沙箱拒绝创建 Git `index.lock`，三个文件均保留在工作区，尚未提交。

**未运行的验证**　按授权全部交 Lead 执行。

- `node --test scripts/ux-motion-wheel.test.mjs`
- Node 24 比较脚本加载及冻结原件复算。
- `tests/e2e/workflows/ux-motion-extra.spec.ts` 中的「UX12 Electron · 知识库图片头图滚动收起和恢复」。

本次仅完成静态复核，未运行测试、构建、服务或安装，未再派发。UX12 验收结论待 Lead 实测。