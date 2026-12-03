# t297 补充报告｜ef18 随包技能同步

本报告更新 [report01.md](report01.md) 中 ef18 的交付结论。main 的 `9489bc4d4182fe4b3386dfc2e748a67d94383f02` 已移除 `plugins/agent-guide`，随包技能同步转入 Vault 和 Engine。阶段一基线与阶段二最终候选均以 Lead 合入该提交后的版本为准。ef08、ef09、ef19 的既有记录按其原基线解释，尤其是 ef08 的 Guide apply 耗时与 ef09 的安装包尺寸。旧 Guide 的 A/B 保留为历史记录。

## 已执行

- 核对工作树 diff 后手工恢复 `plugins/agent-guide/src/engine/service.ts` 与 `plugins/agent-guide/test/guide.test.ts`，撤回的 hunks 全部属于 t297。用 `git diff --exit-code HEAD` 和两个文件的 Git blob 逐一比对，均与 HEAD 一致。
- 共享的 `VaultFiles.read(path, "sha256")` 继续服务于 Safe 的备份和 Git 同步。调用点在 `plugins/safe/src/engine/store.ts:338`、`:346`。本次只编辑了指定的两个生产树文件和 ef18 验收记录。
- 旧插件删除、替代路径和调用点已从 Git 对象核对。外部插件在合入前的 `d9b3eb9a` 通过 19 项定向单测，三份示例直接命令成功，启停和子进程释放有实测记录。每日回顾经桌面代理调用的 `PERMISSION_DENIED` 仍需在整合候选复核。原始证据及复跑命令见 report01 的「外部插件」小节。

```bash
git show --stat 9489bc4d -- plugins/agent-guide packages/vault/src/bundled-skills.ts apps/engine/src/bundled-skills.ts
git ls-tree -r 9489bc4d -- plugins/agent-guide
git diff --exit-code HEAD -- plugins/agent-guide/src/engine/service.ts plugins/agent-guide/test/guide.test.ts
```

## 新实现静态检查

- `apps/engine/src/bundled-skills.ts:7–23` 对只读 Vault 返回，对内容相同的文件跳过写入事务。它先调用 `VaultFiles.read` 计算目标版本，再比较字节。可测量已安装且内容未变的启动路径，评估是否能在同一次带路径守卫的读取中先比较字节，只在构造写入步骤时从同一快照计算版本。写入的 expectedVersion、并发冲突、普通文件路径检查与事务发布重验均需保留。
- `packages/vault/src/bundled-skills.ts:89–105` 的开发源码发现会先为 frontmatter 读取 `SKILL.md`，再为链接和清单摘要读取它。`:112–125` 的默认源码路径还会重新读取并散列清单文件。可先测开发启动和打包清单生成的占比，再评估同一次发现调用内复用受检字节。显式目录的发行清单摘要校验及错误边界应作为独立对照。
- `apps/engine/src/boot.ts:228–242` 已合并重叠的同步请求，并在写锁下恢复事务后等待同步。后续比较应分别记录只读、已安装未变、内容变化及并发请求，观察读盘、哈希、事务次数与 Engine 可用时间。

本次验证为精确回退检查和提交源码审阅。合入候选的新同步性能、外部入口与视觉验收待 Lead。
