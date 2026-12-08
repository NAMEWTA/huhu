# 07 · 工作项、群组、委派与项目接管

**依赖**　01、03；Tasks 拥有正式 Task/Delivery/验收，Personal 持有独立 Bot 工作项、活动和待人决定的投影，HomeCLI/HC 拥有实际项目执行。

## 实施

1. 实现 Item 生命周期、评论、链接、转派、needs_you、waiting 与联动首页。Task、Run、Request、Response、Dispatch attempt、worker、gate 和产物使用各自 ID。question、handoff 和无需回件的 status 各自路由。
2. 本地群/多主题的一次提及绑定目标、来源帖子和成员版本；跨机组的限制与 09 联验。A 同时请求 B/C；B 派 HC D，C 在 H5 等待人。独立分支支持拒绝、阻塞、取消、重试和迟到。绑定宿主项目/工作区、记录工作区交给 Bot 的确认与拒绝后的归属回滚。内部 HC 子任务保留在其上游关联。

## 签收

接手、改派、人工决策和结案需权威记录。实际进入项目看到获准的文件/PR/diff；远端路径不能解析、分支晚报、曾投递收据丢失、目标暂停各自可重现。重连用稳定引用对账。

P12、P13、P14、P18；T11、T12、T13。记录两种主体间每条边、请求/正式受理/报告/最终验收；另依 T13 同 08 验证主人仅能对一笔明确未启动的自动化运行再发一次原卡片输入。

[工程计划](../plan.md) · [产品场景](../spec.md) · [验证步骤](../validation.md) · [上游逐项对照](../orca-parity.md) · [模块所有权](../coordination.md)

实施后将实际结果写入 `evidences/07-collaboration-and-work.md`（相对本 Change 根目录），标明候选版本、环境、复现步骤、证据位置及剩余缺口。
