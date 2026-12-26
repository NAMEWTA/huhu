# Linux 验证回执 452–454

三次独立 CI 只覆盖各自产品与测试范围，不是 A24 签收，也不是新的主线。资源阈值只用于本批非发行验证。

## [#452](https://github.com/NAMEWTA/huhu/actions/runs/51706635728)

CI `408b5a0859e9cfcfda8d5c337b2a21c8a3ce682e`；[GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51706635728/artifacts/17816189262) · [同字节 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-452-454/452.zip) · 50,345 字节 · SHA-256 `af31540a00d7d078c23f267b1c20440fcb20336a65bd345c3cf6b26c145be9c9`。

产品 `fc768a97b8115a5ec7a77fc828f012cf2797a347`。定向用例 281/281；产物 CSS 验证 2/2；双入口和独立 Web 构建与三个产物图完成。必要 CSS（原始字节）和 JS（gzip -9）：

| 投影 | CSS | JS |
| --- | ---: | ---: |
| desktop | 195785 | 397578 |
| dual-web | 197230 | 396708 |
| standalone-web | 197215 | 387444 |

三份必要 CSS 均未达到 120 KB。格式、lint、typecheck 退出 1；本制品无具体诊断，不猜报错文件。产物图不能证明四条用户首可用。

## [#453](https://github.com/NAMEWTA/huhu/actions/runs/51707054055)

CI `6921bf05a041c3577960a36372248a3a66d1d91b`；[GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51707054055/artifacts/17816983215) · [同字节 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-452-454/453.zip) · 59,128 字节 · SHA-256 `f7f1ca02b1c0d870a534b44924bedc7ef7cb1ca81b0b8ef4c65b240fe6e561fb`。

A `7b9f59ce3aa776e408bda7600a2ec6224415156a`、B `de2478550586b0e8396e98651f52a128c255b4ad`。旧源码出现预期的统计反例，A、B 限定功能套件与进程回收检查通过。不包含 10k 性能、watch 或完整权限矩阵。

## [#454](https://github.com/NAMEWTA/huhu/actions/runs/51707315497)

CI `3a2664de7c7e9ba2ff3a5cc72fdc33979134c023`；[GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51707315497/artifacts/17818080340) · [同字节 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-452-454/454.zip) · 63,240 字节 · SHA-256 `7509a14919df47e442b7d47bd8b5ff18e15ca22327411b80502aadda7f47c89d`。

同一运行器、同输入摘要、原 10k dispatcher 一组 A/B：各 255/255 成功，无失败、超时或跳过。性能门槛失败，不是监督器失败。A/B 为 #453 相同产品。

| 可见比例 | A 热 p95（ms） | B 热 p95（ms） |
| ---: | ---: | ---: |
| 0% | 33.80 | 34.52 |
| 1% | 43.70 | 40.36 |
| 10% | 95.73 | 79.67 |
| 50% | 235.22 | 223.93 |
| 100% | 436.27 | 424.68 |

五档都未达到 25 ms；只有一组 A/B，不能替代全部轮次，也不能代表文件监听阻塞。
