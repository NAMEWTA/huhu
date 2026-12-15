# 08 · 终端、SSH 与自动化负载

[原票](../tasks/08-terminal-ssh-and-automation.md)

2026-12-14，Windows x64。原件 temp/skills-hub/dev/2026-12-08-whole-system-performance/tasks/08-terminal-ssh-and-automation/win-pipe/。7151df64c 加用例，提交 620535ef8。Node 24.21.0，HC 0.1.23。以 HUHU_HOMECLI_HC_BIN 指向本机 hc.exe，HUHU_P08_REPORT 指向独立 frames.json，执行 pnpm exec vitest run packages/herdr-client/test/attach.windows.live.test.ts --reporter=verbose，1/1。

随机私有管道、临时目录与自有 Core。检查传递普通变量，调整到 120 列 40 行，暂缓 CREDIT 后收齐 512 条按序编号的输出，程序退出码 7 和 CLOSE 一致，最后确认 Core 已停止。8 次解码输入，DATA 回调 7 次，依次 294、17、17、17、8192、7680、16 字节，合计 16233。延迟检查 3 次。写入请求到轮询看到末行约 65 ms，含主动延迟和轮询。没有上一次遗留前缀引起的拼接。只说明这次本地 Windows ConPTY 的观察，暂不调整解码器。Linux 洪流专项依赖 /proc 和 /bin/sh，未运行。

[W08 引擎时间线](../../feature_2026-12-12-markdown-wiki-memory/evidences/08-automation.md)已复测 10/10，调度高峰和长时间空闲需另测。Windows 四跳脚本的 Linux 专用探针不在此处记通过。SSH 往返、传输和终止还要核对。

### 终端与传输补验

[组合 03](../../process_2026-12-13-program-system-alignment/evidences/03-sessions.md)已核对原 PID、取消与终止、回环 SFTP 文本以及端口释放。11-ctl 在 7ea92b923 的独立 Windows 桌面通过。没有跨网络吞吐结论。
