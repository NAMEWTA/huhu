# UI09 核心值传播与三处真实控件验收入口

Lead t2dd，本机 Core 执行者 t2f6。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-visual-matrix。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。按 UI09 与 AC1，为 Lead 补一个可复用的独立 Playwright spec，先查现有 t3-ui-01-controls/06-modules/固定主题用例以避免重复。仅测试文件、独立 helper，使用真实桌面与 Chromium Web 的 Tasks/Mail/Settings 导航，验证同角色控件键盘焦点的计算样式，在测试中临时修改同一个真实核心 token 并恢复原样，断言值跨三处传播，保存原始/更改/恢复的具体证据。不得改产品或仅对三个元素注入自己的样式。取证用临时 Vault 启用最少必要模块，关闭与清理同其它 spec。若已有等价测试请直接复核、解决已失效的真实选择器并给 Lead 精确入口。顺便核对 CI 为何所有视觉构图未实际运行时如何区分，保持报告事实。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2f6/report02.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
