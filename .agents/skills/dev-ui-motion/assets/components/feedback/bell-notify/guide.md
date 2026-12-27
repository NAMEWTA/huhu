# 铃铛摇晃角标

分类｜提示与反馈
用途｜触发通知时铃身围绕顶轴阻尼摇摆、铃舌反向甩动、两侧声波闪现，右上角弹出未读数字角标。
检索｜消息提醒 通知 铃铛 红点 角标 摇晃提示 bell notify notification badge
画幅｜3/2
适配｜传未读总量 count。新增才响动，清零时收起角标。onOpen(count) 由宿主接管通知面板。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| bell-notify | 铃铛摇晃角标 notify notification badge | - | 挂载 const ui = mountBellNotify(el, { count: 0, onOpen })，外部同步调用 ui.set(count)，卸载调用 ui.destroy()。 |

## 参数与复用说明

铃舌偏移量与铃身转角反向耦合（`-angle * 0.55`），角标在摇晃后半段弹出形成节奏层次。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
