# #25 04 外部包发现与安装预览的只读清单

Lead t2cw，worker t2d2，共享检出 /home/wta/projects/huhu，当前基线 2528c51244b3e442256bbcab20950f226f866dcd。按 [04 票第一项](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/tasks/04-external-install-and-trust.md) 实施实际发现/检查接口的数据部分。已交接 #25 01 的 8edc33d4（清单 schema 和期望值函数），当前 `ExternalPlugins.inspect` 已读到 `defaultEnabled` 和 `activation`，`plugins.inspect` 和 `plugins.examples` 的返回 DTO 却都遗漏这两项。

只写 `packages/kernel/src/capabilities/external-plugins.ts`、`apps/engine/test/external-plugins.test.ts`。两个实际读入口应提供相同的预览投影，按已确定清单规则默认缺省为 false，激活时机保留 actual manifest（缺省 vault-open）。保留原有字段和权限细节。尽量复用 contracts 已导出的函数/字段规则；检查已有示例、启动夹具和 ZIP 处理。通过真实 Engine HTTP 回归覆盖默认 true、显式 false、未声明、on-demand、vault-open、目录及 ZIP，以及非法值被拒（如已有则复用）。展示/检查本身不产生安装、偏好或执行。用可信良性测试包，单测不要改写真实仓库示例，在临时文件夹造需要的对照。以最少改动替换重复的返回投影。

实际十一项内置默认值、安装事务/信任、管理启停及新发现页交互属于各自后续项。此项只交已经确定的作者清单事实。不改 boot、external.ts 或前端。先用低成本定向用例记录现状，改完复跑。只用 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one apps/engine/test/external-plugins.test.ts` 串行，一次一个文件。确认后将改动和命令、结果、未运行项写入同目录 report01.md，在本地检出留给 Lead 提交。不另开会话或检出。完成仅 hc 交回完整回执路径。
