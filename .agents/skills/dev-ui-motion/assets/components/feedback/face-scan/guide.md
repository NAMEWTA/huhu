# 面容扫描识别反馈

分类｜提示与反馈
用途｜四角取景框内橙色扫描线往复扫过表示校验中，异步验证兑现后转青绿、轻弹缩放并浮现笑脸确认。
检索｜面容识别 Face ID 人脸识别 扫描线 识别反馈 笑脸 验证状态 生物认证 face scan
画幅｜3/2
适配｜仅负责视觉状态反馈（无摄像头或认证实现），传入 run(signal) 绑定宿主 WebAuthn/校验结果。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| face-scan | 面容扫描识别反馈 面容识别 Face ID | - | 挂载 const ui = mountFaceScan(el, { run: signal => verifyPasskey({ signal }) })，卸载调用 ui.destroy()。 |

## 参数与复用说明

验证拒绝时自动切换警示红并播报重试状态；减少动效时保留清晰色态与笑脸图标。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
