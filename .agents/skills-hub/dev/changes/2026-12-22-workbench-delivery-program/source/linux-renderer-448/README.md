# A14：准确产品源的 Linux 三投影和 CSS 归属回执

**结论：生产构建与三个实际 renderer 目录通过结构和归属检查，初始必要 CSS 仍未达标。** 这替代先前在同叶中断的构建，不代表模拟产物、浏览器首用或全票通过。

[Actions #448](https://github.com/NAMEWTA/huhu/actions/runs/51703912341) / [Linux job 159831642215](https://github.com/NAMEWTA/huhu/actions/runs/51703912341/job/159831642215) 已成功结束，仅此 ubuntu-22.04 job 实跑；其余3项按 ref 条件跳过。产品源 [d7889f244](https://github.com/NAMEWTA/huhu/commit/d7889f244c45f0e81d02344efd393dc1488a7103)，CI wrapper [7955a9137](https://github.com/NAMEWTA/huhu/commit/7955a9137b3a436f55d555ef2c1817f45f3a2ec6) 的唯一父即产品，差异严格限五项 CI。构建元数据诚实记录 wrapper，没有回填产品 SHA。Node 24.24.0、Linux x64、仓库版本0.0.23。从冻结依赖、生产双宿主构建、独立 Web 构建到结构摘要，再到原生文件系统 CSS spec，五阶段串行均 exit 0。

| 实际投影 | 文件总数 / 必需 | 共享 | 必需 CSS 原字节 | 必需 JS 分文件 gzip9 和 |
| --- | ---: | ---: | ---: | ---: |
| 桌面 | 804 / 185 | 801 | 209,436 | 478,392 |
| 双构建的 Web | 804 / 183 | 801 | 210,881 | 477,575 |
| 独立 Web | 777 / 157 | 0 | 210,866 | 468,262 |

- [正式产物摘要](renderer-structure.json) 记录精确两张图的 SHA、609/579 实际节点，以及三个 manifest 摘要。逐文件长度和 SHA、入口完整性、静/动态依赖、共享两侧标志/摘要、稀疏桌面打包目录均实际检查，不把稀疏目录误数成第四投影。
- [原CSS逐例结果](feature-widgets-css-cases.json)：1/1，0跳过，393ms，覆盖校验为真。原 `feature-widgets-css.spec.ts:9` 的六项私有样式和四项公共样式判定保留。
- [官方归档](https://github.com/NAMEWTA/huhu/actions/runs/51703912341/artifacts/17816406056)：18,530 bytes，SHA-256 `2d29b66f0ea9641c46b3451f9a8caad968b0dd611e1c598c9f734397a481f3c6`，15个成员通过CRC。仓库保存上列两个官方结构报告的原始字节，不重复存构建二进制或调试输出。
- 原阈值600KB JS /120KB CSS 按十进制比较，三图必要CSS仍高出89,436/90,881/90,866字节。图内数字不是 HTTP 传输、首次可用或真交互延时；不能据此断言惰性编辑器资源已消失，也不能把全部超额归咎于特定供应商。后续在新产品 SHA 按真实消费者拆分，保持主题、通用控件和可用编辑器样式，再同口径复验三投影、真实四入口网络和可用性。不得重复同源构建以替代新结果。
