# UX12 剪贴板真实单测入口及供应源记录

Lead t2dd，本机 Core 执行者 t2f5。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-compact-cpu。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。根 vitest 已按 report01 在主检出实跑，compact-clipboard-state.test.ts 在收集时触发未转译 Lingui macro，日志 temp/dev/2026-12-10-seven-release/clipboard-singleton-unit.log。请修成仓库标准运行入口可执行且断言真实 parse/serialize 隔离；可沿用项目现有 Vite 配置或依赖边界，不添加无关 polyfill。另为本补丁按现有 OK replay 与 PATCHES.md 维护来源，避免收进无关 drift。仅改专属 editor 用例、必要的对应 replay/PATCHES。写回后 Lead 串行实测。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2f5/report02.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
