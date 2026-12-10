# UI07 自动化、首页与设置作者入口

Lead t2dd，本机 Core 执行者 t2dw。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-ux-perf。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。复用现有检出，保留上票分支后从 13079afe 接续。单写 plugins/automations/src/ui、packages/workbench/src/home、settings/AppearancePage.tsx、settings/appearance.css、settings/StoragePage.tsx、launch 以及各自对应单测和业务 CSS。根据 ui08-scope-latest.log 及正式票消除实际私有控件/动效，同时保持首页参数卡可从卡体或唯一键盘入口翻面、编辑视图可用、存储文件读取、UX09/工作台真实回执和外观主题预览；必要时复用已有共享动效或具名控件。不要改 shell.css 或 core.css/tw.css，自有历史壳层选择器精确位置告诉我，我负责移除或接键盘/几何。保持唯一业务写者，不修改锁文件和公共 UI API 未协调的其他部分。除定向单测外都由我验证；可分段交付。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dw/report09.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
