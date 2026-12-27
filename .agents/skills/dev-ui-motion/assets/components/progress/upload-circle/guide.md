# 环形上传进度确认

分类｜加载与进度
用途｜环形弧线随真实上传百分比推进，达到 100% 后等待服务端确认，兑现后转青绿并弹入对勾，拒绝可原位重试。
检索｜上传进度 Upload 环形进度 上传圆环 百分比 完成勾 异步反馈 upload circle progress
画幅｜3/2
适配｜run(signal, report) 接收 0–100 百分比并在实际上传完成后 resolve；取消使旧进度与迟到结果立即失效。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| upload-circle | 环形上传进度确认 上传进度 Upload 环形进度 | - | 挂载 const ui = mountUploadCircle(el, { run: (signal, report) => sendFile(file, { signal, onProgress: report }) })。 |

## 参数与复用说明

传输总量未知时不建议虚构进度百分比，应改用 progress/bounce-loader 或 progress/rolling-logo-loader。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
