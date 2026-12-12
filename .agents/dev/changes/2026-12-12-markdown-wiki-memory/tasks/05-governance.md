# 05 让撤权与遗忘覆盖同一 Wiki 的全部副本

**待实施。** [S7](../spec.md#s7-安全权限和遗忘) · [D5](../decisions.md#d5-归档审核与遗忘) · [跨模块入口](../reuse.md)

**直接依赖**　[03](03-wiki-pages.md) 的文档身份、分区、可信修订与输入检查。交付文档级授权、失效、墓碑与恢复策略。用受控导航和暂存样本验证，不等待实际归档程序。04 负责在查询与缓存中调用同一授权策略，07 负责在发布时复核。

**代码入口**　`packages/kernel/src/knowledge-access.ts`、Notes 的 `knowledge/{access,forget,tombstones,package,vault-purpose}.ts`、`wiki/{restore,sync-policy}.ts`、`plugins/versioning/src/engine/sync.ts`。更新根与受管内容判定、目录链接、派生页面、会话段、候选、暂存、历史、导出、Git 及 Skills 的失效和清理条件。原本排除在同步之外的私有记忆不能因移入 Wiki 被默认发出。

## 验收

- [ ] 两个主体只获不同范围，分别核验受管文件入口、历史、批注、导出和同步。索引不可泄露私有页的标题、链接或计数，不能裁剪时整份拒绝。改 YAML 或把文件移到公开目录均不能提权。旧库缺治理时拒绝外发，普通笔记仍可读。
- [ ] 撤回来源用途后，旧 URI 与派生页失效。执行遗忘预览再应用，清理失败可重试，恢复旧备份、系统回收站文件及旧修订均不复活。仅归档的历史仍可按权限追溯。
- [ ] 隐藏控制符、伪造角色标签和模拟密钥不得出现在活动页、索引、日志、导出或出站请求。用正常中英文和含合法组合字符的样本防止误伤。

**验证入口**　`packages/kernel/test/knowledge-access.test.ts`、`plugins/notes/test/knowledge-{authorization,forget}.engine.test.ts`、`plugins/versioning/test/knowledge-history-probe.test.ts`。编写或更新 `tests/e2e/knowledge/{governance,memory-lifecycle,knowledge-combined}.spec.ts` 中撤权、墓碑和恢复用例。
