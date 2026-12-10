# task06 · UI08 作者规则与真实夹具

- 执行者 `t2dv`，指定检出 `/home/wta/projects/huhu/.agents/dev/worktree/seven-ux-motion`。
- 分支 `batch/seven-ui08-author-rules`，基线 `0ecfe599fc566327d59ee8c0c1bae66fc34cc89d`，交付头 `7a06f82e57356e4ea2c87d4992bd7cfda1bb62e2`。

## 作者检查

- `scripts/check-ui-authors.mjs` 从实际桌面渲染器和独立 Web 入口遍历工作区导出、静态与字面动态导入、CSS 导入。夹具证明桌面独立入口、异步辅助代码、核心 CSS 均进入闭包，孤立代码和引擎样例不进入。
- `scripts/lint-ui-authors.mjs` 复用 Oxlint 和既有页面骨架规则。对原生普通控件、非语义点击、仿核心类、底层导入及转出、JS 内联 / DOM 样式 / WAAPI 和 SVG 着色给出位置及公共替代。
- PostCSS 与选择器 AST 核对核心 Token、主题分支、共享控件覆盖、私有视觉别名和动效。核心通过插件 ID、类或标题改共享控件也会报错。普通表单、业务栅格、拖动后的列宽与有界 ECharts 用法通过。ECharts 授权落到具名的账本图表适配器和真实绘图调用，图外工具栏仍接受同一套作者检查。
- 导入闭包以可静态解析的生产入口及引用为依据。动态生成的 URL、任意运行时表达式及最终十插件存量收口属于后续启用阶段。实现参考 Modern Web Guidance 的原生语义和组件样式边界。

## 验证

- 共享锁单文件 `/tmp/huhu-seven-run 12 node --test scripts/ui-author-fixtures.test.mjs` PASS 2/2。原规则在 22 个位置命中 3 个并发出 4 条诊断，保持原测量。新规则恰好命中 22/22，每项核对文件、行、列与替代。增补反证覆盖嵌套反向样式、画布硬编码色、在普通共享模块中调用 ECharts 绘制。结果 `/tmp/huhu-t2dv-ui08-author-rules.log`，原始基线 `temp/dev/2026-12-10-seven-release/ui08-c4cd-fixtures.log`。
- `git diff --check 0ecfe599..7a06f82e` 通过。根 lint、根配置和 CI 启用等待 #24 07 → #28 06、UI06/UI07 的实际合入。实施者的验证范围为上述夹具单文件。

## 并行验收修补

- 在 UX12 独立分支提交 `be6d1da947ef704fa67e9de71126861b363740dc`。图片详情已被暗色重载恢复时直接采样，首次展开通过实际文件树。滚轮输入、原预算与样本数按原协议。Lead 复跑暗色入口，实测记录已补 `report05.md`。三模块真实慢帧与长任务按预算失败记录。账本拖拽已通过。
