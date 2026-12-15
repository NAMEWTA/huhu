# W05 · 逐页授权、失效和遗忘

[原票](../tasks/05-governance.md) · [第一批源码](../../../../../../tools/herdr-core/2026-12-13-alignment/t2rm/report04.md)

2026-12-13 核对 `alignment/wiki` 的 16 份更改。初始差异副本在开工原件 `W05-handback.patch`。Kernel 按主体、用途和修订绑定文档，Notes 判定依赖和副本，Versioning 核对历史。回收站移走文件后仅允许所有者用可信版本遗忘，旧用例曾返回 NOT_FOUND，仍需复验。未完成双凭据、备份恢复和跨端撤权 E2E。

W03 首次联合执行 knowledge-wiki.engine.test.ts 仅 1/9。五个 notes.save 失败并回滚，一个返回 NOT_FOUND，两次轮询不符。需先分离 W05 在途改动取对照，再检查提交中和回执时的实时权限。不得以放宽外部访问解决。

## Windows 定向复验 · 2026-12-14

原件在 temp/skills-hub/dev/2026-12-12-markdown-wiki-memory/tasks/05-governance/，含 head、changes、argv、exit、run.log。首轮 win-auth 1/4，通过未登记文件不继承权限，另三例超过 5、5、20 秒。win-forget 2/3，回收站及共享目录的隔离通过，旧身份跨备份拒绝超过 30 秒。win-history 2/3，shadow-git 后端逐点重启超过 30 秒。保留首轮超时。

复验 a8ec368573b2bb72e44b587b247255fc424c38a8，在 af971b78c 和 a8ec36857 给相应多文件功能夹具 Windows 四倍时限，未改变业务等待、性能预算、重启阶段或权限断言。win-auth-r1 4/4，撤权后文件、历史、评论、导出及授权范围外引用均受限，独立页仍可读。win-forget-r1 3/3，旧身份跨备份用时 30756 ms。win-history-r1 3/3，两个存储后端在五个边界重启，shadow-git 用时 65148 ms。组合 01、两凭据和跨端撤权仍待整合候选验证。

2026-12-14。[第二批复核交回](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1db/report01.md)，见 W04 同名报告，遗忘草稿、授权链和进度一致性待验证。

### Windows 整合回查 · 2026-12-15

knowledge-authorization.engine 4/4，knowledge-forget.engine 4/4，knowledge-vault-purpose.engine 2/2，knowledge-history-probe 3/3。vault-purpose 回放无退出超时。混合范围 ZIP 先复现失败再修复，交叉验证见[组合 01](../../process_2026-12-13-program-system-alignment/evidences/01-knowledge.md)。memory-lifecycle 和 knowledge-combined 各一项依赖 XDG Trash，knowledge-catalog 一项需可替换文件符号链接，均未验证。

按[联合异常账](../../process_2026-12-13-seven-integrated-verification/evidences/03-acceptance.md)追到 integration/windows-1214/freeze-92ea5b2a9/08-audit/results.json 的文件和 refs，以及 mapping/rows.json 的完整标题、首次结果与复测。跨构建只沿用未受后续改动影响的断言。
