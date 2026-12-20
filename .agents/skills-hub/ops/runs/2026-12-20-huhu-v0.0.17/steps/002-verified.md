---
format: ops-step-v1
run_id: 2026-12-20-huhu-v0.0.17
step_id: 002-verified
recorded_at: 2026-12-20T11:09:04.690Z
writer: codex
---

# 最终产品与未发布标签

第二次候选的 [macOS 分支测试](https://github.com/NAMEWTA/huhu/actions/runs/50613896855/job/156176322509) 通过 4496 项，跳过 83 项，另有一次未处理的 MCP 进程组退出拒绝。命令面板 18 项已通过。修正退出路径并补充权限不足、进程组不存在和仍有后代的覆盖。[处理与复验](../../../../dev/archive/changes/implemented/feature_2026-12-20-archive-tree-note-creation/evidences/02-process-cleanup.md) 中记录本机首轮失败与最终结果。重新运行 pnpm lint、format:check 和根 pnpm build，通过，两份样式产物 A、B、C 均为 0。

停止[已被替换的打包](https://github.com/NAMEWTA/huhu/actions/runs/50615649452)，确认不存在 v0.0.17 的公开版、预发布或草稿。按用户对未公开标签的授权核对旧对象 `228f1a6f5d852eaa8b402b2d0b6deb5b2e5c3398`，以该对象为租约，原子更新 main 和 v0.0.17。任务提交 `cc2f9f3206823730547299f4d7c4e3c62a775bbd`，产品提交 `352b3c92b992a71b456591a8696da4b758e7f80f`，树 `ac28d79e47ee0fca9d3cbc436c2a64d4532d97a7`。最终附注标签对象 `a9c26f0b5be13883654ae30d8f9bbfc3b5e62cac`，解引用与产品提交一致。未改动任何已公开标签。

只核验本次[发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/50617303299) 的制品。另查 [main CI](https://github.com/NAMEWTA/huhu/actions/runs/50617303171) 和 [标签 CI](https://github.com/NAMEWTA/huhu/actions/runs/50617303343)。
