# t1hq · A01 旧侧 Web Notes 专用 Worker

**建议停在 D6。** 已能确认 D6 这一次入口请求在窗内完成。两轮都没有取得 Worker 响应体或已解析源码，均保留 `asset-accounting / incomplete-loaded-assets`，各成功 0、失败 1、超时 0，`eligible=false`。无需为确认完成或重试取体再跑。

## 请求与数值

两轮路径键均为 `8882f5919f6f7a74`。同页同 frame、空 loader，各见一个 GET、一个 Worker、一个匹配父请求 ID 和目标 URL 的子目标、一条页面 RT。Playwright 同一请求均有开始、200 和完成。下表时间单位为 ms，取自各自 `samples[0].assets.coverage.offDocument[0]` 和 `trace.entry`。

| 观测 | D5 | D6 |
|---|---|---|
| CDP 父发起 / 子完成 / 入口结束 | 3809.664 / 未见 / 4024.864 | 3558.529 / 3570.300 / 4047.622 |
| 页面 RT 的 responseEnd / Worker 时间原点偏移 / RT start | 3816.200 / 3819.500 / 3821.900 | 3564.800 / 3567.600 / 3570.000 |
| RT duration / 同页结束标记 | −5.700 / 7084.200 | −5.200 / 7119.800 |
| 子目标事件及封窗证据 | 无事件，未记录完成回调与封窗的先后 | 同 ID 的 dataReceived、loadingFinished，且 Playwright 封窗前已完成 |

- **逐体核准的入口子集**每轮 63 条，48 JS 原始 8,821,784 B、逐文件 gzip 9 合计 2,772,110 B，4 CSS 共 918,165 B，11 字体共 612,220 B。未归属 1 和未配对 RT 1 对应同一个候选，只另列一次。
- **Worker 单列**。两轮 RT 均为 200，transfer 479 B，encoded / decoded 各 179 B。D6 子 CDP 的 encodedDataLength 为 355 B，父发起至子完成的 CDP 事件间隔为 11.771 ms。两者只按原字段报告，不能当作实际线路字节和纯下载耗时。D5 无对应 CDP 数值。保留负 RT，不跨时钟拼接。
- **构建参考**。据 [t1hm](../t1hm/report01.md)，该路径的静态脚本为 179 B，离线 gzip 9 为 149 B。等长不足以核准内容。两轮均不加回入口总量。响应体相等、解析源码相等、窗内执行量、Worker 解析与执行耗时、运行时依赖覆盖均未知。

## 最可能的因果

两轮均为响应结束早于 Worker 时间原点，随后才有 RT 起点，符合小响应先完成、Worker 后接手的时序。D4 条件回算只失败于 `positiveDuration`。D5 强证明另要求子响应和逐体匹配，负时长本身不阻断该分支（D5 `assets.mjs:296–326`）。不暂停启动，附着后才启用 Network，最可能 D5 错过全部事件，D6 只赶上末段。不能据此断定浏览器内部原因或请求失败。

D6 `assets.mjs:112–161,360–384` 中 Network 已启用，完成事件触发 `getResponseBody`，未留下体，`bodyMatch=null`。最可能是取体报错，共用的 `!detail.errors` 门槛又拦住了窗后核对。缺 `responseReceived` 直接影响逐体判定，源码分支没有要求它。计数 1 混合发送失败、命令错误和回包配对异常，未保存方法、错误码及当时的 pending 等条件，不能认定唯一原因。`responseURL=false` 仅表示未证实，缺 `post` 表示未核对。

## 仅在必须证明源码时

可由 Lead 另做一次同构建、同模拟库、同窗诊断。保留 D4/D5 原判，分记取体与会话错误，只有能隔离为取体不可用且身份、定窗及通道均可靠时才独立核对。实收体不符、未决命令或配对异常均阻断。按 [t1hp](../t1hp/report02.md) 和 D6 第 163–199、294–304、456–466 行，在 trace、RSS 封存后，仅核对原目标唯一上下文、精确 URL 的唯一外部模块，按原 scriptId 将源码 UTF-8 字节与构建严格比较。只留摘要和数值。匹配也仅另列窗后已解析源码及离线 gzip，不证明窗内执行，不改变覆盖或回填旧轮。不延窗、不补请求、不暂停、不改产品。

Windows 主检出，已核对 t1hq、task01 active、topic、根指令及指定技能，已离线 search / retrieve performance。只读上述两份回执和 D5、D6 的 assets.mjs、脱敏 diagnostic result.json。两份原件均记载 `5f5fa7f6c`、Web `f03737336840`、L1 200 篇、Chromium 158.0.8127.18，驱动依次为 `5f9a6149ebdd`、`bbfb78931678`。未读 scratch、真实资料或会话，未派发、验证、采样、启动服务、接入浏览器或调试。仅新建本回执，无本单在途任务。
