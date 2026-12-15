---
format: ops-step-v1
run_id: 2026-12-15-huhu-v0.0.7
step_id: ci
recorded_at: 2026-12-15T12:55:40Z
writer: release-lead
---

# 定向发行

本次限定范围经用户明确指定。普通 push 会启动全量套件，因此使用带 [skip ci] 的提交，在 main 手动触发 release.yml 的本次定向入口。保持 lint、类型检查、三平台桌面构建和包内旅程、Linux 服务包验证，跳过全量单测和全量 E2E。临时入口随收尾提交移除。

| 候选 | 运行 | 结果 |
| --- | --- | --- |
| 818a3e5e7 | [49535737647](https://github.com/NAMEWTA/huhu/actions/runs/49535737647) | 定向回归失败，档案事务路径、Git 字面路径、SSH 校验与抽屉操作需修正，未发布 |
| fe79b36ef | [49537830064](https://github.com/NAMEWTA/huhu/actions/runs/49537830064) | 22 个文件共 437 项通过。AW2 在详情退出时输入搜索词未得到预期空结果，未发布 |
| 5021ab2b2 | [49540149651](https://github.com/NAMEWTA/huhu/actions/runs/49540149651) | [25 份文件与 7 条旅程](https://github.com/NAMEWTA/huhu/actions/runs/49540149651/job/152530745971)通过。打包与发行作业成功 |

Windows、macOS、Linux 桌面包各有 5 项通过，另有 1 项隔离凭据联合验收未开启。Linux 服务包首登和重启 1 项通过，另 1 项受控派遣未配置。Linux 定向单测 459 项通过、14 项由筛选排除。
