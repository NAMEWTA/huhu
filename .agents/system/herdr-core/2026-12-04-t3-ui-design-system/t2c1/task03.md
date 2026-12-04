# task03.md 小修：程序化聚焦的页面标题不显示焦点框

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；terminal_address — t2c1；当前任务 — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c1/task03.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c1/report03.md
- 前序 — task02 / report02（Lead 验收段）；范围、禁止项和验证约束同 task01
- 回告 — 发布回执后终端输出 `DONE t2c1 task03`

## 要求

1. 切换场景后 `app.js:558` 的 `title.focus()` 让目标侧页面标题（工作台、外观、SSH、运行记录与账本流水等）出现蓝色焦点框（见 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/lead-review/r2/home-pair.png`、`settings-pair.png`、`ssh-pair.png`）。保留把焦点移到标题的无障碍行为，但 `tabindex="-1"` 的标题不画焦点环（如 `[tabindex="-1"]:focus { outline: none }`，不影响可 Tab 到达元素的 focus-visible）。在 design.md / spec.md 中若有“程序化焦点目标不显示焦点环”的规则缺失，补一句到组件焦点规则。
2. 重跑自检（加锁），确认 console/资源错误 0、Tab 键盘焦点环仍正常。
3. 重算指纹，更新 `prototype-review.md` 的版本行（保留旧指纹记录）与实际走查一句。
4. 回执同前格式。
