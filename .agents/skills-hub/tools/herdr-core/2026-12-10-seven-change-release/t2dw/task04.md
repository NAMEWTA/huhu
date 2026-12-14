# UX06 长任务列表的真实滚动与键盘回归

Lead t2dd，本机 Core 执行者 t2dw。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-ux-perf。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。集成版 a113f68f 已开始同口径性能取样，稍后发送数据。先补 b8ecef30 实际消费的 E2E：用与 UX12 相同的千条任务夹具，三密度真实滚动到远处，焦点 Tab/Shift+Tab 跨原屏边界、打开尾项、返回列表后能继续导航；选中、批选和行高度不出现偏移。复用既有 UX12 夹具，避免改变正在复测的性能用例或重复整套采样。能读到的 Chromium 可访问性树与真实读屏器区别记录。仅写该独立 spec，E2E 由 Lead 运行。性能如仍超预算，按实测继续诊断；在本检出复用通过单测的原实现，不碰 UI02 菜单写集。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dw/report04.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
