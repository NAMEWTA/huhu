# #25 06 插件中心桌面页首动作裁切

Lead t2dd，本机 Core 执行者 t2dr。工作目录 /home/wta/projects/huhu。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。Lead 在 1360×840 Claude 主题、三档密度和明暗对照时，真实插件中心的右上三项按钮堆成一列，仅露出图标，页面右缘切掉了「固定卡片、发现插件、刷新」的文字。签收原型与实拍都在 temp/dev/2026-12-10-seven-release/plugin-desktop-5026/，脚本 plugin-capture.spec.ts。以 #25 06 的产品局部组件及 CSS 完成修复，保护四个系统页签、分页、桌面与窄屏入口；确认 PageHead/父容器实际尺寸与控件组合，不改其他工作台或无关布局。请补真实几何命中/完整按钮边界的 Playwright 断言（可用独立 plugin-center-layout.spec.ts），只写 E2E，Lead 负责真实取图与复验。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dr/report04.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
