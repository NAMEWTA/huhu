# W05 · 逐页授权、失效和遗忘

[原票](../tasks/05-governance.md) · [第一批源码](../../../../system/herdr-core/2026-12-13-alignment/t2rm/report04.md)

2026-12-13 核对 `alignment/wiki` 的 16 份更改。初始差异副本在开工原件 `W05-handback.patch`。Kernel 按主体、用途和修订绑定文档，Notes 判定依赖和副本，Versioning 核对历史。回收站移走文件后仅允许所有者用可信版本遗忘，旧用例曾返回 NOT_FOUND，仍需复验。未完成双凭据、备份恢复和跨端撤权 E2E。

W03 首次联合执行 knowledge-wiki.engine.test.ts 仅 1/9。五个 notes.save 失败并回滚，一个返回 NOT_FOUND，两次轮询不符。需先分离 W05 在途改动取对照，再检查提交中和回执时的实时权限。不得以放宽外部访问解决。
