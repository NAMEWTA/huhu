# UI03 任务与收件箱的公共控件

任务采用共享完成按钮、内容行和分隔条，收件箱转换动作复用同一组控件。收紧公共类型后，作者夹具和 162 项定向用例通过。[实现、类型检查与测试分项](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dw/report08.md)

构建 `69c27e4b` 在千条收件中从真实鼠标命中记录进入，验证归档、撤销、转换及整理提醒退出后的焦点。构建 `ead3e4c0` 的千条任务按三种密度核对真实滚动、原生 Tab 与批选。公开端与冻结候选仍待验证。[收件箱实跑](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui07-nav-native.log) · [任务长列表实跑及性能结果](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/next-row-select.log)

构建 `84ae889e` 使用隔离 X11 桌面、系统 IBus/libpinyin 和原生键盘事件。输入 nihao 时工作台收到可信合成更新，空格选中「你好」后仍零写入。首次提交注入写入失败，草稿保留，服务端任务为零。重试在途再次按回车，最终只有两次写入请求（一次失败、一次成功）及一条实际任务。事件原件保留 Linux Chromium 报告的各事件可信标记。[输入与回读](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ime-desktop/test-final.log) · [事件与计数](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ime-desktop/results/ime-AC3-Linux-IBus-拼音选词后从任务快捷框提交一次/ibus-events.json) · [桌面候选窗](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ime-desktop/results/ime-AC3-Linux-IBus-拼音选词后从任务快捷框提交一次/ibus-candidate.png) · [复验启动脚本](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ime-desktop/run.sh)
