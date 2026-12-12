# 04 让 Agent 从短索引找到准确页面和原句

**待实施。** [S3](../spec.md#s3-找页读正文和核对原句) · [S4](../spec.md#s4-会话上下文与按需选择) · [取舍](../decisions.md#d3-本地选择按需展开)

**直接依赖**　[01](01-local-search.md) 的本地文本匹配与新响应契约、[03](03-wiki-pages.md) 的按修订读页与写入通知。交付知识库搜索、核心导航、客户端复用和按需展开全过程。

**代码入口**　Notes 的 `knowledge/{core-navigation,recall,search,read-section}.ts`、`wiki/{read,store}.ts`，`packages/contracts/src/knowledge-read.ts`、`packages/kernel/src/mcp.ts`、`apps/cli/examples/knowledge-context.mjs`、`skills/huhu-guide/references/cli.md` 及知识库搜索、来源反查和 Agent 接入入口。短导航和完整目录共用已授权页面清单，提供发布器可调用的确定性生成函数。接入方自动展开先取本地选页结果再按引用读小节，模型无需自行扫描文件。明确外部客户端的接入边界。

## 验收

- [ ] 授权用户在同次 auto 查询中能找到主题和记忆，原文只经显式请求打开。验证繁简、别名、标签、小节、链接循环、同根去重、缺页和过期覆盖。第 201 页可查到，显式列表可翻页。
- [ ] 测 159、160、200、201 行及 19,999、20,000、25,000、25,001 字节，包含多字节字符。启动只给短导航，预算更小时整条省略。自动选择为 0–5 页，用户主动打开第六页仍可用。
- [ ] 在桌面、CLI 和真实 MCP SDK 查同一修订及原句。复用稳定内容时对比投影哈希，改变主体、用途、文件或权限后检查失效。拒绝用返回的任意文件名跨出授权范围。

**验证入口**　扩展 `plugins/notes/test/knowledge-recall.engine.test.ts`、`knowledge-context-client.engine.test.ts` 和 `knowledge-source-passages.engine.test.ts`。更新 `tests/e2e/knowledge/unified-recall.spec.ts` 的 CLI/MCP 场景及 `remembered-passages.spec.ts`。
