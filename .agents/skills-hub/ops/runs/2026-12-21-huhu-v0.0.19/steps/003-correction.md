---
format: ops-step-v1
run_id: 2026-12-21-huhu-v0.0.19
step_id: 003-correction
recorded_at: 2026-12-21T03:07:00.612Z
writer: codex
---

# 修复启动用例与重发候选

[首轮发行](https://github.com/NAMEWTA/huhu/actions/runs/50712484925) 在 Linux 全仓单测失败，草稿创建被跳过。Windows、macOS 与服务器作业成功，旧桌面打包报告各 6 项通过、1 项仅限 Linux 的跳过。它们都属于第一候选，不能证明第二候选可发布。

首轮检查批注指向 clipboard-ipc 的三个用例。本地重现 `app.getPath is not a function`，在处理程序注册前中断。给测试独立的配置路径，在载入主进程前隔离 HUHU_VAULT。保持原剪贴板断言，未改应用代码。原文件复验 3 项、启动记录 2 项通过。桌面类型检查、全仓格式和 lint 通过。测试提交 `c84231b838206300540fcfab38547c07d596a3f1`，主分支远端合并 `f101e870677b3adac6892815c5e6d457b1d24b8c`，树 `0b2d60dd6d1244f32366f21b110b1885f4dc9251`。

用户明确授权调整尚未发布的 v0.0.19 并继续交付。调整前检查最新版本为 v0.0.18，未见 v0.0.19 草稿或公开版，主分支已是修复提交。逐次检查远端，使用指定原附注对象的 force-with-lease 仅更新 v0.0.19。原对象 `5c66a1f9b1294a0c97f6be1b907314ebeb352219` 指向 `01ff4784e3e9791b70e8e1bd7299572599c446fa`。新对象 `fe38ec111406a3b298f8f32c5498985c75525b26` 解引用为 `f101e870677b3adac6892815c5e6d457b1d24b8c`。网络读写遇 TLS 断连时先回读再重试，主线始终普通推送。

[第二轮发行](https://github.com/NAMEWTA/huhu/actions/runs/50718630594) 与[标签 CI](https://github.com/NAMEWTA/huhu/actions/runs/50718630595) 于 03:05:06 UTC 创建。[分支 CI](https://github.com/NAMEWTA/huhu/actions/runs/50716101544) 使用同一个修复提交。后续摘要和报告仅取第二轮制品。
