# Claude Code 与 Anthropic 的定时 Wiki 示例

2026-12-12 取样。要回答两个问题。短索引如何让文件容易编辑和回读？谁唤醒整理，什么情况下可以记作成功？

## 能从当前官方材料确认什么

对照用户提到的 [v2.1.337](https://github.com/anthropics/claude-code/blob/b7726e05be241ee866a4f396997003165854854e/CHANGELOG.md#L1-L6)，取样时 [最新发布 v2.1.346](https://github.com/anthropics/claude-code/releases/tag/v2.1.346) 和 [main 的版本记录](https://github.com/anthropics/claude-code/blob/893f3ddb7d81e4f69d56404760e73ce9845cf182/CHANGELOG.md#L1-L8) 都指向 `893f3ddb7d81`。核对[官方仓库文件树](https://github.com/anthropics/claude-code/tree/893f3ddb7d81e4f69d56404760e73ce9845cf182)和变更记录，未见该版本 CLI 的选择、提取与整合模块源码。以下分开列出能确认的产品行为、旧实现线索和另一个产品的公开示例。

- **读取。** [Auto memory 文档](https://code.claude.com/docs/en/memory#how-it-works)写明启用后启动载入索引 `MEMORY.md` 的前 200 行或 25 KB，先到者为准。接近限制提醒压缩，超限仍写入，下次加载会截断。主题文件按需通过文件工具读取，用户可以直接编辑和删除。这里的上限只针对自动记忆索引。文档没有给出 80% 的固定比例，也无法据此排除其他读取路径。
- **权限变化。** [2.1.345 变更记录](https://github.com/anthropics/claude-code/blob/893f3ddb7d81e4f69d56404760e73ce9845cf182/CHANGELOG.md#L125-L151)涉及在打开的会话中关闭自动记忆后仍保存的问题，也调整了对已记住授权的处理。Huhu 采用前一项的撤销语义，始终由宿主授权决定能否执行操作。
- **缓存。** [Claude Code 的前缀规则](https://code.claude.com/docs/en/prompt-caching#subagents-and-the-cache)区分普通子 Agent 和继承父请求的 fork。模型、工具、系统提示、历史的顺序和有效期都会影响复用。复用目标是保持允许发送的前缀稳定，命中率要看真实用量。[缓存有效期](https://code.claude.com/docs/en/prompt-caching#cache-lifetime)
- **记忆组织。** [Anthropic 的研究](https://www.anthropic.com/research/components-of-agent-memory)把事件、笔记、组织后的 Wiki 与预装上下文分层，整理时可以纠错和决定下次预装什么。[官方 Knowledge Wiki](https://github.com/anthropics/claude-quickstarts/blob/e8af19b80b483eb805b54e1559a3498a32006535/managed-agents/knowledge-wiki/README.md#L1-L12)把出处留在事实旁，保留矛盾和替代关系。Huhu 已有类似编译器，优先改它。

## 与用户描述对照的历史实现

以下仅用于理解机制。第三方[快照说明](https://github.com/razakiau/claude-code/blob/4b9d30f7953273e567a18eb819f4eddd45fcc877/README.md#L1-L8)将来源追溯到 2026-03-31，不能用它证明 2.1.337 或 2.1.346 的内部参数。没有运行这些发行版，也没有把快照代码引入 Huhu。

| 问题 | 逐处核对的结果 | Huhu 的取舍 |
| --- | --- | --- |
| 选哪些页 | [扫描](https://github.com/razakiau/claude-code/blob/4b9d30f7953273e567a18eb819f4eddd45fcc877/src/memdir/memoryScan.ts#L20-L74)读文件头，按修改时间取最多 200 份。[选择器](https://github.com/razakiau/claude-code/blob/4b9d30f7953273e567a18eb819f4eddd45fcc877/src/memdir/findRelevantMemories.ts#L18-L24)提示最多 5 份，[实际请求和解析](https://github.com/razakiau/claude-code/blob/4b9d30f7953273e567a18eb819f4eddd45fcc877/src/memdir/findRelevantMemories.ts#L98-L133)将问题与清单放在一起发出，结果按候选名过滤。 | 区分候选上限、自动读页上限和显式检索分页。强制限额由程序实现。没有证据支持所有版本都保持多轮选择会话或全程命中缓存。 |
| 哪些回合提取 | [回合结束钩子](https://github.com/razakiau/claude-code/blob/4b9d30f7953273e567a18eb819f4eddd45fcc877/src/query/stopHooks.ts#L133-L156)按条件异步调用。[提取器](https://github.com/razakiau/claude-code/blob/4b9d30f7953273e567a18eb819f4eddd45fcc877/src/services/extractMemories/extractMemories.ts#L329-L439)跳过主线程已写的区间，有节流和共享前缀的 fork，成功才推进消息游标。此快照的上限为 5 轮。 | 不假定当前产品每轮都跑、固定两轮或一定同步文件缓存。Huhu 从已授权的增量证据生成候选，按修订失效快照。 |
| 何时整理 | [默认参数和校验](https://github.com/razakiau/claude-code/blob/4b9d30f7953273e567a18eb819f4eddd45fcc877/src/services/autoDream/autoDream.ts#L54-L100)有 24 小时、5 会话和 10 分钟扫描节流。[执行路径](https://github.com/razakiau/claude-code/blob/4b9d30f7953273e567a18eb819f4eddd45fcc877/src/services/autoDream/autoDream.ts#L125-L195)先看时间，再数上次整理后变动的会话，排除当前会话，再取锁。 | 这是被唤起后的资格判断。Huhu 用 Automations 保证运行机会，按来源身份与变更记录计数。 |
| 如何收尾 | [整理提示](https://github.com/razakiau/claude-code/blob/4b9d30f7953273e567a18eb819f4eddd45fcc877/src/services/autoDream/consolidationPrompt.ts#L10-L64)先读现状、查增量、合并，再精简索引。[锁文件](https://github.com/razakiau/claude-code/blob/4b9d30f7953273e567a18eb819f4eddd45fcc877/src/services/autoDream/consolidationLock.ts#L25-L99)记录进程与时间，[失败处理](https://github.com/razakiau/claude-code/blob/4b9d30f7953273e567a18eb819f4eddd45fcc877/src/services/autoDream/autoDream.ts#L256-L272)回退时间。 | Huhu 沿用已有租约和发布事务，失败前不移动成功标记。 |
| 哪些输入可信 | [团队记忆写入检查](https://github.com/razakiau/claude-code/blob/4b9d30f7953273e567a18eb819f4eddd45fcc877/src/services/teamMemorySync/teamMemSecretGuard.ts#L4-L38)针对特定路径检测疑似密钥。 | 不能将团队路径的检查外推为所有个人记忆的保障。隐藏字符、伪造标签和凭据的检查写成 Huhu 自有的验收要求。 |

## 真正由定时器驱动的官方实现

Anthropic 的 [Dreaming with a dynamic workflow](https://platform.claude.com/cookbook/managed-agents-cma-dreaming-with-a-dynamic-workflow) 是 **Managed Agents** 示例。GitHub 取样提交 `5484c267fba9`，其调度代码可以逐行核对。

1. [Notebook 的计划与限制](https://github.com/anthropics/claude-cookbooks/blob/5484c267fba9131143ec5490643ad424faba18b4/managed_agents/CMA_dreaming_with_a_dynamic_workflow.ipynb#L1091-L1108)用外部 cron 每天 01:00 启动。先导出已结束或闲置会话，逐份分析，再统一整理链接、重复条目和 `_index.md`。后续会话[只读挂载](https://github.com/anthropics/claude-cookbooks/blob/5484c267fba9131143ec5490643ad424faba18b4/managed_agents/CMA_dreaming_with_a_dynamic_workflow.ipynb#L1062-L1085)。
2. [夜间脚本](https://github.com/anthropics/claude-cookbooks/blob/5484c267fba9131143ec5490643ad424faba18b4/managed_agents/dreaming_nightly.py#L35-L48)绑定 Agent 与存储，首次默认回看 24 小时，后续从上次成功运行的开始时刻取材。[结果处理](https://github.com/anthropics/claude-cookbooks/blob/5484c267fba9131143ec5490643ad424faba18b4/managed_agents/dreaming_nightly.py#L61-L87)在全部完成或明确没有材料时推进窗口，失败保留原起点。这里的 24 小时是首次回看范围，未规定 5 个会话。
3. 示例按创建时间筛选，运行中跨过窗口的会话和晚到的新回合可能漏掉，默认也没有审核。Huhu 改按每个来源的完成记录取材，区分无变化、未就绪和失败。审核前不把候选交给下一会话。复用的是调度和提交思路，Huhu 不增加 cron、云端存储或外部凭据。

[返回决策](../decisions.md) · [对照 OpenAI Codex](openai-codex.md)
