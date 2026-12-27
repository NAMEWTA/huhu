# 四位验证码联动输入

分类｜输入与表单
用途｜单一原生输入框叠加四格视口，支持全角转半角粘贴、退格选区、一次性短信自动填充，每格输入轻弹确认。
检索｜验证码 OTP 四位数字 验证码输入 粘贴 自动填充 退格 表单输入 otp entry pin
画幅｜3/2
适配｜保留单 input 避免多框切焦断链；onComplete(code) 仅在四位填满时触发，绿色描边只代表填满而非校验通过。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| otp-entry | 四位验证码联动输入 验证码 OTP 四位数字 | - | 挂载 const ui = mountOtpEntry(el, { onChange, onComplete })，支持 ui.set(code) 静默同步，卸载调用 ui.destroy()。 |

## 参数与复用说明

扩展为 6 位验证码只需增加两个 `<span>`；自动兼容全角数字（如 `０７-０５`）粘贴与原生退格选区。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
