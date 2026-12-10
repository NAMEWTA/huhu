# UI06 实际贡献接入核心控件，清理仍在用的普通按钮和选择框

Lead t2dd，本机 Core 执行者 t2dx。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-homecli-environment。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。从 760caa60 新建后续分支，旧票已交。主检出 temp/dev/2026-12-10-seven-release/ui08-production-audit.log 是合入你 UX11 前的生产审计（全仓 539 条，HomeCLI/SSH/Safe 在内）。请仅在 plugins/{homecli,ssh,safe}/src/ui 与直接消费测试内，按 UI06 逐个核实实际剩余诊断，真实普通按钮/选框/菜单迁核心，必要的通用样式通过现有公共部件。按可验证子切片提交，先处理真实原生控件，再处理外围 CSS 和挂载。不改其他域、根启用或检测器，不做规则规避，不更改既有权限、凭据和终端数据行为。若命中合法业务几何、专用 xterm 区或通用状态等误报，列精确位置和语义交 Lead 修机制；共享接口缺口交 Lead。已集成的 UX11 后续实跑反馈可并入独立提交。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dx/report10.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
