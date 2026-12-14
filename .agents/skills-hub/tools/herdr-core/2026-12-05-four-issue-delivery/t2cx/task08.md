# #25 02 硬依赖不得绕过已经关闭的意图

#25 01 的通用期望和共享状态 `8edc33d4631e62c8af10a0fdc22a87e04ee283a6`、02 的真实 Vault 偏好 `ac85bc5e284d37a20415d223bd7d267600ae8435`、#24 完成的作用域/PluginManager 写入 `1be283079e0ccffa370c592e56f0314a7cde7d47` 已交接。K2 和十一项内置包尚待用户确认。本项只修复[02](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/tasks/02-preferences-and-startup-reconcile.md)早已确定的 P04、P16 里与具体十一项取值无关、可用已登记任意清单验证的部分。当前 `doEnable` 无条件递归启用依赖，即使当前 Vault 已明确关掉依赖，父项仍可能开启它。

从现有 PluginManager 的真实入口入手，以已登记的测试插件与 PluginPreferences/desiredEnabled 的实际结果作为选择。覆盖被明确关闭或缺失的依赖不会被 apply、父插件不运行、不会写入偏好；同一个获准依赖可先于父项正常启动。复核不同登记顺序以及同一插件重复协调不会重复创建资源。优先替换 doEnable 的越权递归和已有的顺序逻辑，避免增设第二套运行器或临时兼容接口。若通用状态/依赖判定可直接复用到随后 K2 确认后的 reconcile 或 status(id)，请给出正常调用点。不要把十一项默认值写死在实现或断言中。真实 repo 矩阵、boot 的两段装配、外部安装/管理及其共享入口仍等直接交接，不改这几处。本项落实可独立证明的判据；不可独立的部分说明具体硬依赖。

现授权写入 packages/kernel/src/plugin-manager.ts 中该依赖/协调逻辑和相应 Kernel 定向测试，包括针对性的新测试文件。如需修改其他生产调用点请先回报实际路径和影响。保持 #24 已验收的作用域和生命周期契约。一次一个用例文件走 runs/unit-one，不运行 E2E/构建、不操作 Git 或再派发。共享根 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery，回执 t2cx/report08.md。
