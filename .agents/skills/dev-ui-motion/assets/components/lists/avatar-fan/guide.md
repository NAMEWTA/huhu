# 重叠头像扇形展开

分类｜列表与内容
用途｜紧凑堆叠的成员头像群点击时舒展间距并缩放显露余数徽章，再次点击优雅收拢。
检索｜头像展开 Avatars 头像堆叠 头像组 展开成员 重叠头像 协作列表 avatar fan stack
画幅｜3/2
适配｜通过 names 数组传入成员名列表，自动显示前四人及 +N 余数并同步完整可访问名称。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| avatar-fan | 重叠头像扇形展开 头像展开 Avatars 头像堆叠 | - | 挂载 const ui = mountAvatarFan(el, { names, value: false, onChange })，支持 ui.set(boolean)，卸载调用 ui.destroy()。 |

## 参数与复用说明

展开仅调整头像横向重叠与末项徽章缩放，不会打乱原成员顺序或页面流高度。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
