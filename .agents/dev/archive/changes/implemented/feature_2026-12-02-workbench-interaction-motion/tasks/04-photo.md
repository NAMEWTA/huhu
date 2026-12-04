# 知识库图片展开与折叠阅读

对应请求 02、16。状态为待实施。[行为规格](../spec.md) · [确认范围](../prototype-review.md) · [本票验收记录](../evidences/04-photo.md)

**交付行为**　已有可读取图片提供缩略图入口并关联同一文件的头图。视觉连续、方向反转、紧凑栏和返回原卡片都在同一路程内完成。

**直接依赖**　无。

**代码入口与归属**　plugins/notes/src/ui/viewers/FileViewer.tsx、ImageAndUnknown.tsx、dispatch.ts 及实际产出文件入口的插件。跨模块打开仍沿现有请求。

**界面依据**　[图片查看器候选](../prototype/library.js) 中 openPhoto / photoSwap / foldCover / backPhoto。可见行为以用户实际确认的候选版本为准。

**验收路径**　两张图轮流打开，切库/关标签时旧读图结果不串图。窄屏滚到底仍能返回。无缩略图、缺 API、超限和缺失文件均有稳定终态。合法图片可继续按原方式看全图。

**生产验证入口**　tests/e2e/workflows/viewers.spec.ts、tests/e2e/knowledge/attachments.spec.ts。桌面和独立 Web 同路径。
