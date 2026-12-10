# UI09 AC3 真实 Linux 中文输入法的任务快速创建

Lead t2dd，本机 Core 执行者 t2f6。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-visual-matrix。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。在专属新 spec/helpers 中补可由 Lead 串行运行的 Linux Electron 实际中文输入法与一次失败重试验收。宿主有 ibus-daemon、ibus-libpinyin、fcitx5、libX11/libXtst，无 xdotool。使用全隔离 Xvfb 临时 DBus、HOME、XDG，绝不向用户桌面发送按键或修改用户输入法配置；对该隔离显示器上已经聚焦且身份已确认的 Electron 窗口发实际按键。观测真实 compositionstart/update/end、中文候选确认后未误提、独立失败和修正后单次提交到原任务。先看已有 IME 夹具和工程依赖，尽量复用；CDP imeSetComposition 或手造 CompositionEvent 不能当真输入法。按票只写不运行，给出隔离环境运行命令与前提，用户真机手机豁免仍沿用。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2f6/report03.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
