# 本批 Linux 原生与入口检查 455–462（不含 Windows #456）

这些是范围受限的独立非发行验证，不是 A24，也不等于三份 Change 验收通过。相同内容发布到 GitHub 后逐项对照 Actions 的 SHA-256、字节数和 ZIP CRC。下列制品仅含公开结构化回执（JSON/JSONL），不含原始日志。

## [#455](https://github.com/NAMEWTA/huhu/actions/runs/51708330734)

A15 产品 ccb734a4d。主题、终端和模式定向 84/84；生成主题不漂移。真实宿主布局及 38/38 材质行成功。原控件夹具在 tests/e2e/workflows/a15-theme-controls.spec.ts:64 禁用前景与浏览器参考色不一致。未据此认可整票。

CI `6fdb784ad9049352a0e987f3ff7148b8e546baa3`；[GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51708330734/artifacts/17818556075) · [同字节 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-455-462/455.zip) · 54735 B · SHA-256 `8f950f072680e22b81ec8641ffb2bd32fa4d0d0593b3019a99cb6af6261f5c7f`。

## [#457](https://github.com/NAMEWTA/huhu/actions/runs/51708986853)

A01 旧产品 f5f3dffdc50ebf0f5f20c0ab55171cbfc08716b5。在同一标准 Linux 实测中，原 10k 资料库、50KB 长编辑、20 次输入和 89 秒观察完成，一次保存，UI/API/磁盘一致。输入到变化 p95 5.20 ms，帧后 23.90 ms，roundtrip 43.81 ms。Web Notes 虽确认真实 Worker 启动，但响应体/时序未能配对（1 个未归属事件），E1 不具资格；不能报道加载预算，也非 Windows/Mac 或完整新旧对照。

CI `e5e7bf05ed870f7b3c3e55bfa228c57502a37977`；[GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51708986853/artifacts/17818701483) · [同字节 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-455-462/457.zip) · 49203 B · SHA-256 `2b170fa9c72a880a608e540888dba9eb319b3d4056e2460e4eff6fb29609a803`。

## [#458](https://github.com/NAMEWTA/huhu/actions/runs/51709037665)

IMAP 比较包装首败。资源准入通过；create-product 的独有进程监督器阻止未列入白名单的版本，退出 125，无产品进程根退出码。两组测试均未运行。已保留失败后另开 #462；它不是一次产品测试红。

CI `93bc5a35c4eae673e4b656931888f84332b2c36f`；[GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51709037665/artifacts/17817814861) · [同字节 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-455-462/458.zip) · 5504 B · SHA-256 `9b293256edf696c9cb75da6e72b441f9795025f362829da4e2f445616f552472`。

## [#459](https://github.com/NAMEWTA/huhu/actions/runs/51709127764)

A14 产品 4f86d2e146bf63c513ad229fbd73a044c1d0ee75。定向 281/281、产物 2/2、57 份格式、三投影构建及桌面四系统页首次/往返（1/1）通过。desktop / dual-web / standalone-web 的必要 CSS 原始字节分别 187128 / 188573 / 188558，相对 #452 各实减 8657，均未达 120000。对应 JS gzip-9 为 397600 / 396729 / 387460。整库 lint 与 typecheck 仍退出 1；本原件不足以完整定位错误。产物图和四个系统页不能代替全部真实首屏流量。

CI `f8ae15761cdecfedeec23b9cc90dfd1a907b3a0a`；[GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51709127764/artifacts/17818358257) · [同字节 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-455-462/459.zip) · 55140 B · SHA-256 `2982d6495681ad305d9c383cf864a8ccbc5392a9bfba2112e25a9ff3044d1bd9`。

## [#460](https://github.com/NAMEWTA/huhu/actions/runs/51709470339)

计划表单退出新旧对照包装首败。准入通过，但 create-product 的独有进程监督器拒绝旧白名单以外的有效候选，退出 125；两组产品测试均未执行。禁止将其当作旧产品的已观察反例。

CI `53e4656248eacbea67641cf44f9fab7c4bdd4c96`；[GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51709470339/artifacts/17819085580) · [同字节 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-455-462/460.zip) · 5498 B · SHA-256 `704d94dbf60b916775f75f6907aa955e26368757b28a7d5370ab4541788a572b`。

## [#461](https://github.com/NAMEWTA/huhu/actions/runs/51709484048)

A15 控件对照的专项归因，与 #455 相同产品/原 React 夹具和 Chromium。5 个控件 × 4 个主题/系统设置共 20 行，切换当下 7 行与参考色有差异，状态稳定后 20/20 符合。未更改原断言，也不以等待代替原断言；产品修复和回归另行记录。

CI `9ba30383258242ee57cb09d1967738d9703cff18`；[GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51709484048/artifacts/17818667407) · [同字节 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-455-462/461.zip) · 22542 B · SHA-256 `2093beb39cc640340029a39ca8734a9b8dedca1e5fc990965d724d23e3611adf`。

## [#462](https://github.com/NAMEWTA/huhu/actions/runs/51709691826)

A04 IMAP 同一个完整文件、同一原生 loopback 登录与 MIME 数据。旧 tests-only 287f837befc69de0579f02de37907d681275d803 为 6/7，目标断言 709、调用 734；产品 a4db63b956bf297419d9f76275f8580c0f0c7298 为 7/7。两次运行均 0 skipped/todo/未处理异常。新增见证确认同一批暂缺 Date 的占位行共用入库时刻、UID 45/44 次序，以及后来真实 MIME 自带日期未被改写。仅此 Linux 修复切片；不猜测 #449 原故障的原因，不替代 Windows 回归。

CI `64a6c89a7eb56438945d7111d152e99c11edce25`；[GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51709691826/artifacts/17817704294) · [同字节 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-455-462/462.zip) · 28290 B · SHA-256 `276d62a2910d6ff49837e2524b27297b06fa801b9619785f5b85959b5057bb02`。
