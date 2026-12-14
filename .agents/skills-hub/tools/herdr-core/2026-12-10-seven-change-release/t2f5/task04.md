# U1 窄屏 Web 日期选中与键盘开合回归

Lead t2dd，本机 Core 执行者 t2f5。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-compact-cpu。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。在临时分支以主检出包含 8b37229a3 和 DateFields 的最新整合头为基线，保留既有工作提交。visual-template-second.log 中 U1 已过桌面，独立 Web 的 task-editor 在 fillDate 2028-02-29、expectDate 通过后，Enter 重新打开日历，查选中 gridcell 未找到。请先阅读主检出的运行原件，与 React Aria cell DOM、退出动画/重开时机、值提交、本地化等逐项核对，修实际故障。仅 packages/ui DateFields 及其测试、U1 的相关日期步骤/诊断。只在有证据的情况下修改控件或断言，保留真实键盘、原闰日、日历选中、两次清除和原焦点。可以补只读失败附件（calendar DOM、值、activeElement、当前月）；Lead 串行实跑。t2f4 当前转到部署，t2f6 独写 IME 不会并写此文件。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2f5/report04.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
