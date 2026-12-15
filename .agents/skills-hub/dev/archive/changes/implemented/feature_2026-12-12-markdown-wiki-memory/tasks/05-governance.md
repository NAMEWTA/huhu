# 05 让撤权与遗忘覆盖同一 Wiki 的全部副本

**[首批交回](../evidences/05-governance.md)，修正中。** 以 `cd83dd275` 的受管分区为基础，见 [派发](../../../../../../tools/herdr-core/2026-12-13-alignment/t2rm/task04.md)。 [S7](../spec.md#s7-安全权限和遗忘) · [D5](../decisions.md#d5-归档审核与遗忘) · [跨模块入口](../reuse.md)

**直接依赖**　[03](03-wiki-pages.md) 的文档身份、分区、可信修订与输入检查。交付文档级授权、失效、墓碑与恢复策略。用受控导航和暂存样本验证，不等待实际归档程序。04 在查询和快照中调用同一授权策略，07 在发布时复核，09 使用本票的授权与删除代次、可见成员及过期边界决定何时废弃索引。

本票用 03 的修订样本独立验策略并交出判定接口。下列各客户端真实联查由 04 接线，热表逐出由 09 接线。原场景结果回填到本票，后两者不阻塞策略交付。

**代码入口**　`packages/kernel/src/knowledge-access.ts`、Notes 的 `knowledge/{access,forget,tombstones,package,vault-purpose}.ts`、`wiki/{restore,sync-policy}.ts`、`plugins/versioning/src/engine/sync.ts`。更新根与受管内容判定、目录链接、派生页面、会话段、候选、暂存、历史、导出、Git 及 Skills 的失效和清理条件。原本排除在同步之外的私有记忆不能因移入 Wiki 被默认发出。联查按页核对依赖。范围选择、调用主体、真实用途与来源授权分别校验，不能从工具开放或路径已知推定可读。

## 验收

- [ ] 两个主体只获不同范围，分别核验受管文件入口、历史、批注、导出和同步。索引不可泄露私有页的标题、链接或计数，不能裁剪时整份拒绝。改 YAML 或把文件移到公开目录均不能提权。旧库缺治理时拒绝外发，普通笔记仍可读。
- [ ] 两个凭据开放相同工具，只给其中一个完整资料授权。对比 CLI、MCP、受邀 Web 和桌面的标题、链接、评分、数量、分页和直接 URI。一个隐藏页不能改变独立可见页的名次，也不能挡住整个集合。不可安全切分的页面整体拒绝。
- [ ] 撤回来源用途后，旧 URI 与派生页失效。延迟观察事件并在查询中途撤权，检查临时表、热索引、在途响应及 `index` 清理回执。执行遗忘预览再应用，清理失败可重试，恢复旧备份、系统回收站文件及旧修订均不复活。仅归档的历史仍可按权限追溯。
- [ ] 隐藏控制符、伪造角色标签和模拟密钥不得出现在活动页、索引、日志、导出或出站请求。用正常中英文和含合法组合字符的样本防止误伤。

**验证入口**　`packages/kernel/test/knowledge-access.test.ts`、`plugins/notes/test/knowledge-{authorization,forget}.engine.test.ts`、`plugins/versioning/test/knowledge-history-probe.test.ts`。编写或更新 `tests/e2e/knowledge/{governance,memory-lifecycle,knowledge-combined}.spec.ts` 中撤权、墓碑和恢复用例。
