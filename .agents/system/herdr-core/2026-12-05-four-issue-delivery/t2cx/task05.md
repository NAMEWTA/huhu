# #24 02 作用域服务、动作登记和清单

本机 t2cx，Lead t2cw，主检出 /home/wta/projects/huhu，共享根 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery。#24 01 已合入 `8bfa7eef0ac67682e8931f26eaa317787086f4cc`。#25 01 的共享清单已在 `8edc33d4631e62c8af10a0fdc22a87e04ee283a6` 交接。读 [#24 02 原票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md) 和对应 spec、design、decisions，交付独立于 D10 存储选择的作用域服务与注册表。

在现有 createHuhuContext / Cordis 的作用域上提供 provideScoped / useService，真实宿主绑定 consumer 和 provider 的身份与代次，覆盖两种启停顺序、重新启用、释放/重复注册、在途 setup 的清理。实现 ActionRegistry 的真实作用域登记、移除与对象/动作归属，消费 01 的类型和登记校验。落实插件清单 contributes.automationActions 的严格解析和同 owner 命令的阶段、读写、重复冲突检查，登记 automations.register 注册权限。用同一个可安装声明式测试扩展与包外收据夹具交接后续整合。新清单动作的依赖从实际领域子模块导入，防止与 PlanPrincipal 的清单 ID 校验形成循环。对现存插件保持同版本实际运行行为。

你的写入范围为本票的 Kernel 作用域门面与权限、清单契约、Automations 注册表、受影响测试与夹具及必要导出。同一检出的 Kernel server 目录由 t2cy 负责，保持边界。真实启动、外部扩展装配与 Dispatcher 的写者顺序遵循 #25 交接；存储、包排除及 D10 产品选项待确认。本次不要改 boot.ts、external.ts、dispatcher.ts 或 SQLite 路径，不建立临时存储后端。真实测试使用 runs/unit-one 单文件串行，不运行其他验证、不操作 Git、不创建新会话/检出。回执 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report05.md，完成后告知 t2cw。
