# 两个严格失败的原始收据：入口预算与历史仪器

## [#478 · A14 四种入口与同页返回](https://github.com/NAMEWTA/huhu/actions/runs/51716219977)

标准 Linux，产品 `49546ae8b10ca59adc036430969816720fa42e2f`。格式核查74文件、完整 lint/typecheck、361项定向单测、双构建、三份图及真实浏览均通过。14个实际阶段：前13通过，最后的合并预算失败。四个首次入口与返回各只观察一个页面和一个文档，资产无丢失。全部 CSS 按外部原始字节加实际注入样式；JS 为 gzip-9。

| 入口 | 外部 CSS | 注入 | CSS 合计 | JS gzip-9 |
| --- | ---: | ---: | ---: | ---: |
| no-vault | 166523 | 14916 | 181439 | 362860 |
| restored-home | 236007 | 14916 | 250923 | 415946 |
| login | 167968 | 14916 | 182884 | 361990 |
| direct-notes | 588159 | 16245 | 604404 | 2188901 |
| notes-to-home | 622220 | 16245 | 638465 | 2235132 |

门槛为 CSS≤120000B，JS≤600000B。四个首次入口 CSS 均超标，直接 Notes 的 JS 也超标。同页 Notes→Home 的11个新增资产只增加 CSS 34061B / JS 46231B，此增量达标不能冲抵此前已加载的内容。三份静态图 CSS 166523 / 167968 / 167953B，也均超标。[核验的完整 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-478-479/478.zip)。

## [#479 · A01 历史构建，双仪器实测](https://github.com/NAMEWTA/huhu/actions/runs/51717695773)

产品 `81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1`，0.0.23；同一真实构建、依赖与标准 Linux。两次都到达真实的 200 笔记 Web 文档，执行一次保存并核对回复、磁盘/API 字节一致。两种仪器均留有一个不完整的 Worker 资源，缺可校验的正时长/结束时钟。响应在窗口关闭前结束只用于诊断，不能替代原测量；两次均无合格指标。不用新事件时间、0 或估计值补位；不是 A01 基线或同机 A/B 性能通过。[核验的完整 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-478-479/479.zip)。

## 两个轻量产品切片与旧标题逐项核对

- [A23 Node 24 原生 CLI](a23-node24.json)：旧清单 26/26、扩充三项原 dashboard selector 的原模型23/26；实现后两组各26/26。没有运行打包或图形客户端。
- [B07 纯显示谓词](b07-node24.json)：原路径前缀四组中只有1组符合，新实现4/4；在200条规则与10000条已有样本上隐藏5000。不是 Vault 存储、真正 Web 菜单或整票验收。
- [#477 原报告的七个名字](477-title-readback.json)：从既存产物还原 Vitest 含引号的4个参数化用例，确认七个名字的摘要。原注册清单的逐名 gate 仍为失败，不能回填成绿。

ZIP 摘要、产品/QA 完整提交和阶段索引：[机器可读索引](index.json)。这些运行不替代最终候选跨平台、打包或 A24。
