# 输入校验错误抖动

分类｜输入与表单
用途｜校验失败时输入框水平阻尼抖动、描边转警示橙并播报具体错误文案，用户再次输入时即刻清除。
检索｜输错抖动 Shake 输入错误 密码 校验 错误提示 表单反馈 error shake
画幅｜3/2
适配｜接入已有表单时在校验失败后调用 ui.error(message)，无需重复绑定回车；需要独立回车校验可传同步 onCheck(value)。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| error-shake | 输入校验错误抖动 输错抖动 Shake 输入错误 | - | 挂载 const ui = mountErrorShake(el, { onCheck })，调用 ui.error(msg) 触发抖动，卸载调用 ui.destroy()。 |

## 参数与复用说明

重复触发错误时自动中断旧抖动并立即重播；仅靠抖动不足以传达原因，务必同步展示可读错误文案。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
