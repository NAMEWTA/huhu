# 02 解除本机 PTY 耦合，交付有界的远程执行

移出 SSH 私有本机 Shell 后，用户在无 HC、无 Agent PTY 的环境仍可连接远程。工作台 Exec 面对大输出或断线能返回有界结果和准确终态。

- **规格范围**　S1，规格 §2，主验 A01、F05、G01。[本地规格](../spec.md) · [原 Issue](../source/issue-20.md)
- **直接依赖**　[01 冻结能力合同、来源和四节点基线](01-baseline.md) 提供连接身份、资源归属、输出及未知结果合同。
- **实施范围**　Engine SSH 装配、远程连接/租约、Exec 与作业输出。查清本机入口、descriptor 与消费方再移除。保留其他模块的本机 PTY。把无 HC、停用 homecli 的结果交给 #19 03，随后由 #19 删除随包链。

当前实现可从以下位置查阅。[装配](../../../../../../../../apps/engine/src/boot.ts) · [本机 PTY](../../../../../../../../plugins/ssh/src/engine/local-pty-herdr.ts) · [SshManager](../../../../../../../../plugins/ssh/src/engine/manager.ts) · [ExecOutput](../../../../../../../../plugins/ssh/src/engine/job-output.ts) · [公开作业](../../../../../../../../plugins/ssh/src/engine/public-jobs.ts)。

## 验收

- [x] 停用 Agent 模块、移除测试环境的 HC/原生 bridge，实际完成远程连接、打开 shell、运行只读测试命令。以一个连接打开独立资源后关闭其中一个，其他租约仍生效。完整无 HC 矩阵由 10 复验。
- [x] 持续输出、单行超长、中文跨块，stdout/stderr 分别返回正确内容与字节游标、跳过量、截断状态。工作台显示相应提示，内存随保留量受限。
- [x] 作业启动已送达但退出回执丢失时返回 unknown。取消申请与可信终态区分。按原意图查询不再执行。保留既有外部所有权。按 2026-11-30 用户决定，不为 homecli 开任何连接端口。

## 验证入口

定向扩展 [manager.test.ts](../../../../../../../../plugins/ssh/test/manager.test.ts) 与 [外部资源测试](../../../../../../../../plugins/ssh/test/public-resources.engine.test.ts)，逐文件运行。Lead 汇集无 HC 运行记录和大输出前后 RSS。

[本票验收报告](../evidences/02-independent-runtime.md)
