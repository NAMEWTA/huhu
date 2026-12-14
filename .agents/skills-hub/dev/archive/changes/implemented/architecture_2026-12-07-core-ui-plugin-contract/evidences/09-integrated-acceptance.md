# 核心 UI 整合验收

两种宿主都实测了修改与恢复焦点 token。任务、邮件和设置的计算样式随同一核心值变化。真实中文输入法在 Linux Electron 的私有 IBus/libpinyin 会话中确认候选，再使第一次任务提交失败并从原草稿重试。[两端计算样式](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui09-token-measurements.log) · [中文输入法与重试](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui09-ime-third.log)

四主题浅深模式分别检查 ECharts、OK 编辑器和 xterm 的实际图表、草稿与终端。十个模块、五个设置页、七张首页卡片在 Electron 1280px 和 Web 1280/390/320px 实拍 88 张图。[专业入口实跑](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui09-professional.log) · [四视口原图](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui09-contributions-drawer-results/) · [十插件贡献与核心控件](01-public-controls-and-author-contract.md)

作者规则的夹具和生产入口已接入根 lint，详情见 UI08。冻结候选仍需复核生产扫描、运行门禁、七项视觉叠加和正式发布。[作者检查](08-author-checks-and-cutover.md)
