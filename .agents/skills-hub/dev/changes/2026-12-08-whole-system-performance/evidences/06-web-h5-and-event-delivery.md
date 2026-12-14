# 06 · Windows Web 首访与事件分发

## 回环分解及授权事件诊断 · 交回待验

[原票](../tasks/06-web-h5-and-event-delivery.md) · [Windows 实施回执](../../../../tools/herdr-core/2026-12-14-alignment-win/t1dc/report01.md)

2026-12-14。已核对派遣、提交范围和 git show --check。945bd75de 已补 Windows 两个入口与事件投影脚本，待整合测量。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### Windows P06 两端实跑 · 2026-12-14

合并树 5e2d5a76841b9b386fc4c38dfb3f1ec533da953d。Lead 的 merge-wiki5/events 事件 3/3、loopback-list 2。06-web-h5-and-event-delivery 下 win-first-726b03082 的触摸屏笔记本鼠标主指针被误判，H5 通过。按主指针、悬停和实际输入核验，另存接触点数。win-input-726b03082 2/2，Web 1280 实际 10 点、细指针支持悬停，390 仿真 1 点、粗指针无悬停。win-preload-4d272f794 2/2，均完成登录、任务和笔记写入与异端核实及再访。列表非空时预载编辑器，Web 首次任务可编辑阶段 386→650 ms、2,113,664→4,610,538 B，390 为 154→452 ms、778,404→4,567,375 B。网络活动可跨阶段，单对样本不能估计分布。未解决 V01，撤销产品预载。
