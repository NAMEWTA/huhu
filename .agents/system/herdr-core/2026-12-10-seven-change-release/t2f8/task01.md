# UX12 收件箱宽度实际打断与列表几何

Lead t2dd，本机 Core 执行者 t2f8。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-inbox-interruption。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。限定 UX12 收件箱 1280→390px 在 100ms 时的切换原体验与既有 <5% 慢帧门槛。读主检出 temp/dev/2026-12-10-seven-release/window-presence-browser-metrics 两主题 inbox-width-interruption trace 和中心回归。已从数千 DOM 改为 VirtualRowGroups，无长任务但仍 13.33/10.5% 慢帧，主容器首次 layout 约 16ms，随后主从改成 stack 而再布局。检查首轮跨输入和跨断点的每一个慢帧，减少实际重排，尽量用已有容器查询和原语，产出一个可实测的独立产品修复。保留焦点、触摸返回与源节点、样式密度、Web/H5 三密度、实际滚动。不得削弱采样、改预算、加长过渡、模拟已就绪或取消任一交互。只写相关 master-detail、inbox 模块或样式，以及狭窄测试；不改 Tasks。先交可信第一切片。不要运行 pnpm 安装或建立共享 node_modules 链接；定向测试由主检出执行。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2f8/report01.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
