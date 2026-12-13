# 02 同窗成本与实包重现

用 `node scripts/ux-motion-compare.mjs --recompute <原件目录>` 核对原始 trace。再用该命令的两个目录参数比较 4dd548fe3 与最终候选。更早的 f6c41e22 只有部分可追溯任务路径。逐项标出采样频率、布局和样式变化、缺标记及原因，保留不可比边界。

AppImage package 模式首次在 packaged.spec.ts 的 SSH 工作区「代次 1」等待超时，同包连续两轮各 6/6。记录工作区创建回执、代次、导航完成和 DOM，查清是否遗漏刷新。回放使用固定 Codex 路径和对应 AppImage 摘要，不输出密钥。
