# task05.md 抽屉限定在模拟设备框内；当前侧保留旧设置

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；terminal_address — t2c1；当前任务 — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c1/task05.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c1/report05.md
- 前序 — task04 / report04（Lead 验收段）；范围、禁止项和验证约束同 task01
- 回告 — 发布回执后终端输出 `DONE t2c1 task05`

## 要求

1. **抽屉在模拟设备内**：视口预设为 320/390/819（以及并排模式里窄于 820 的预览）时，左侧抽屉和遮罩必须限定在对应的模拟工作台框（`#workbench` 或该预览实例的容器）内：从该框左边缘滑入，高度为该框高度，遮罩只盖住该框；演示条与另一侧预览不被遮挡、仍可操作。现状见 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/lead-review/r4-settings-390-drawer.png`：抽屉从浏览器顶部出现、遮罩盖住演示条。保留模态语义（焦点限定、背景 inert、Esc、点遮罩、选择后关闭、回焦），如果顶层 `<dialog>.showModal()` 无法限定在框内，改用框内定位的元素 + 对该预览实例设置 inert 实现，并在 design.md 写明：产品中抽屉覆盖整个视口，原型因模拟设备框而限定在框内。homecli、SSH、设置与工作台导航抽屉都要符合。
2. **当前 huhu 侧保留现状**：并排/“当前 huhu”模式下，设置 → 外观应显示现有的“紧凑列表”开关（及其现有排布），目标侧才显示“界面密度：默认/紧凑/触摸”；其它场景的“当前”侧同样只展示现状，不出现本次新增的控件或抽屉（窄屏当前侧按现状的排布呈现，若现状本身无抽屉则如实显示现状）。检查变化清单与两侧一致。
3. 重跑自检（加锁），新增断言：抽屉 boundingBox 落在对应预览框内、演示条可点击、当前侧无“界面密度”控件；console/资源错误 0。重算指纹，更新 prototype-review.md（新指纹、走查一句），确认结论仍留空。
4. 回执同前格式。
