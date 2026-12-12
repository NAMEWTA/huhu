<a id="skeleton-loading-pattern"></a>
# 骨架屏加载模式

骨架屏是加载内容时显示的简化占位图形，可以缩短用户感受到的等待时间，减少布局偏移。

直接给真实的语义元素设置样式，无须插入占位用的 `<div>`。只在容器上设置一个标记（`aria-busy="true"`，用 `.skeleton` 等类限定范围），就能按元素类型分别处理。文字变成圆角条，媒体和头像变成实心块，按钮、输入框和标签片保留原形并填色。无须为骨架屏修改标记，项目可以为空，也可以包含真实文字。

用 `clip-path` 配合 `shape()` 绘制文字条。每条都是同一个 `shape()` 中的一条闭合子路径，因此两端可以做成圆角，长度也可以各不相同。`text-decoration` 和渐变技巧无法同时做到这些。

如果布局未知且进度不确定，参见 `spinner`（通过 `npx -y modern-web-guidance@latest retrieve "spinner"` 获取）。进度确定的加载参见 `progress`（通过 `npx -y modern-web-guidance@latest retrieve "progress"` 获取）。

<a id="1-loading-state"></a>
## 1. 加载状态

必须在容器上设置 `aria-busy="true"`，并以此限定所有骨架屏样式的作用范围，移除该属性即可恢复真实内容。

```html
<!-- 只播报一次加载消息，对辅助技术隐藏占位图形。状态元素初始为空并保留在页面上，由脚本设置文字。 -->
<p class="loading-status" role="status"></p>
<section class="cards skeleton" aria-busy="true" inert aria-hidden="true">
  <article>
    <img src="/images/launch-event.jpg" alt="Crowd at the product launch event" width="160" height="100">
    <h2></h2>
    <p></p>
    <a href="/more"></a>
    <button type="button">Subscribe</button>
  </article>
</section>
```

- `inert` 阻止交互。`aria-hidden="true"` 防止屏幕阅读器读出过期或空白文本。改用视觉上隐藏的 `role="status"` 消息统一播报一次。
- 必须在骨架屏出现前将空的状态元素放在页面上，之后再设置其文字。实时区域只播报变化，随元素一同出现的文字不会播报。每个独立加载区域各用一个状态元素，放在骨架屏容器外，以便切换状态时继续保留。
- 不要依赖仅为骨架屏存在的 `<figure>` 等标记。
- 加载完成后，同时切换 `aria-busy`、`inert` 和 `aria-hidden`，并清空状态文字，避免稍后读出过期消息。
- **播报重复消息。** 同一区域的消息与上一条完全相同时，即使中间清空过区域，VoiceOver 也会跳过。记录每个状态元素的上一条消息。遇到重复时，追加一个不换行空格（`\u00A0`）来区分。它不会被读出。

```js
const status = document.querySelector('.loading-status');
let lastMessage = ''; // 每个状态元素各保存一个值
// 区域存在后再设置文字，100ms 延迟仅作示例
const startLoading = (message) => setTimeout(() => {
  if (message === lastMessage) message += '\u00A0'; // 与上条消息不同，VoiceOver 就会再次播报
  lastMessage = message;
  status.textContent = message;
}, 100);
const finishLoading = () => { status.textContent = ''; };
```

<a id="2-colors"></a>
## 2. 颜色

骨架屏颜色由所在表面决定。在容器上定义 `--skeleton-tone`，用 `color-mix(in oklab, …)` 在表面色中混入少量文字色。这样表面越暗，骨架屏也越暗。用同样的方法得到较亮的 `--skeleton-highlight` 作为流光。使用 `oklab` 混色，避免 `srgb` 混色不均。使用容器实际的背景色和文字色令牌。

必须处理强制颜色模式。它会替换文字色和背景色，让透明文字显现，条形和色块的填色消失。仅对占位元素设置 `forced-color-adjust: none`，让它们退出强制调整。该属性会继承，如果设在容器上，卡片自身的边框和背景也会保留页面配色，几乎看不见。用系统色作为基调，让占位图形跟随用户主题。

```css
@media (forced-colors: active) {
  .skeleton[aria-busy="true"] {
    --skeleton-tone: GrayText;
    --skeleton-highlight: GrayText; /* 与基调色相同，因此没有流光 */
  }

  /* 只应用于占位元素，避免卡片边框继承该属性 */
  .skeleton[aria-busy="true"] :is(p, h2, li, a, input, button, img, video, canvas) {
    forced-color-adjust: none;
  }
}
```

<a id="3-text"></a>
## 3. 文字

文字、独立链接和列表项共用一条规则来隐藏内容并填色。每个元素用小型 CSS 函数 `--skeleton-bar()` 构造自定义属性 `--bars`，设置自己的条形。标题、段落和链接只在条数和长度上有区别，规则相同。段落、列表项或标题内的链接随周围文字一起隐藏，无须单独设置样式，因此选择器将其排除。`:where()` 使选择器优先级保持不变。

```css
/* 绘制一条圆角条。--i 是行索引，--end 是终点，--start 控制偏移。从使用该函数的元素读取 --bar-height、--bar-gap 和 --bar-radius。 */
@function --skeleton-bar(--i <number>: 0, --end <length-percentage>: 100%, --start <length>: 0px) {
  --y: calc(var(--i) * (var(--bar-height) + var(--bar-gap)) + var(--bar-gap) / 2);
  result: move to calc(var(--start) + var(--bar-radius)) var(--y),
    hline to calc(var(--end) - var(--bar-radius)),
    arc to var(--end) calc(var(--y) + var(--bar-radius)) of var(--bar-radius) var(--bar-radius) cw,
    vline to calc(var(--y) + var(--bar-height) - var(--bar-radius)),
    arc to calc(var(--end) - var(--bar-radius)) calc(var(--y) + var(--bar-height)) of var(--bar-radius) var(--bar-radius) cw,
    hline to calc(var(--start) + var(--bar-radius)),
    arc to var(--start) calc(var(--y) + var(--bar-height) - var(--bar-radius)) of var(--bar-radius) var(--bar-radius) cw,
    vline to calc(var(--y) + var(--bar-radius)),
    arc to calc(var(--start) + var(--bar-radius)) var(--y) of var(--bar-radius) var(--bar-radius) cw,
    close;
}

.skeleton[aria-busy="true"] :is(p, h2, li, a:where(:not(:is(p, li, h1, h2, h3) a))) {
  /* 条高跟随元素的字形，间隙填满行内剩余空间。无论字号和行间距如何，条形都与实际行距一致，无须逐个覆盖。 */
  --bar-height: 1.25cap; /* 真实文字看起来比单独的大写字母高度更高 */
  --bar-radius: calc(var(--bar-height) / 4); /* 取高度的一半可使两端成为完整半圆 */
  --bar-gap: calc(1lh - var(--bar-height));
  display: block;
  min-block-size: calc(var(--lines, 1) * 1lh); /* 预留真实文本行的高度 */
  line-clamp: var(--lines, 1); /* 将真实文字限制在条数以内（见回退方案） */
  overflow: hidden;      /* 裁掉行数限制或回退方案截去的内容 */
  user-select: none;
  color: transparent;
  text-decoration: none; /* 否则会露出链接下划线 */
  background-color: var(--skeleton-tone);
  clip-path: var(--bars); /* 下方每个元素都设置自己的 --bars */
}

/* 行内链接会保留自己的颜色和下划线，让它们继承隐藏的文字样式 */
.skeleton[aria-busy="true"] :is(p, h2, li) a { color: inherit; text-decoration: none; }

/* 每条使用 --skeleton-bar(行索引, 终点位置)，--lines 为条数，默认为 1 */
.skeleton[aria-busy="true"] h2 {
  --bars: shape(from 0 0, --skeleton-bar(0, 88%));
}

.skeleton[aria-busy="true"] p {
  --lines: 3;
  --bars: shape(from 0 0, --skeleton-bar(0, 100%), --skeleton-bar(1, 92%), --skeleton-bar(2, 68%));
}

.skeleton[aria-busy="true"] a:where(:not(:is(p, li, h1, h2, h3) a)) {
  --bars: shape(from 0 0, --skeleton-bar(0, 42%));
}
```

在 `--bars` 上设置形状，再用 `clip-path: var(--bars)` 读取。不要直接在 `clip-path: shape()` 声明内调用 `--skeleton-bar()`，否则一些浏览器会丢弃后续规则。

让元素决定条形尺寸，省去逐个调整。`cap` 随元素字号变化，标题条自然比正文条高，无须覆盖样式。`lh` 给出行距，让条形与真实文本行对齐，无论行间距如何，占位高度都与文本相同。不要只用 `lh` 设置条形尺寸，它跟随行高而非字形大小。也不要用每种元素都要另设数值的固定尺寸。

将 `--lines` 设为条数（默认 `1`）。`line-clamp` 把真实文字限制在这个行数内，它本身不会预留高度，因此要用基于 `lh` 的 `min-block-size` 预留空间。`min-block-size` 无法阻止多余文字撑大盒子，在不支持 `line-clamp` 的环境中使用下文的回退方案。

要绘制多条，按条分别调用 `--skeleton-bar()`，传入索引和终点位置。`shape()` 无法按数量重复路径，因此需要逐次写出调用。每条偏移 `n × 1lh`，`--lines` 设为条数，让 `min-block-size` 预留总高度。

多个元素复用的条形可在共享规则中缓存一次，按索引和终点位置命名，各元素只需列出所用条形。解析时仍使用每个元素自己的 `--bar-*` 值。

```css
.skeleton[aria-busy="true"] :is(p, h2, li, a:where(:not(:is(p, li, h1, h2, h3) a))) {
  --skeleton-bar-0: --skeleton-bar(0);
  --skeleton-bar-1-92p: --skeleton-bar(1, 92%);
}

.skeleton[aria-busy="true"] p {
  --bars: shape(from 0 0, var(--skeleton-bar-0), var(--skeleton-bar-1-92p), --skeleton-bar(2, 68%));
}
```

| 元素 | 处理方式 |
|---|---|
| `h1`–`h3` | 1 条，按标题自身字号确定尺寸，使层级与真实模板一致。通常会换行的标题再加一次 `--skeleton-bar()` 调用并设置 `--lines: 2` |
| `p` | 3 条，最后一条稍短，模拟真实段落。模板中只占一行的段落（署名或元数据行，例如 `p:has(> time)`）用 1 条短条并设置 `--lines: 1`，避免卡片看起来多出段落 |
| `li` | 每项 1 条，由 `li::after` 绘制，用 `li::before` 圆点替代原生标记（见列表一节）。各条宽度不同。保留列表内边距，让缩进与真实列表一致 |
| `a` | 独立链接（位于 `p`、`li` 或标题外）用 1 条短条（终点在 42%）。行内链接随周围文字一起隐藏 |

<a id="4-lists"></a>
## 4. 列表

列表项与文字一样只占一行，避免画成高块。`::marker` 的尺寸难以可靠控制，因此隐藏原生标记，用 `li::before` 绘制项目符号。设置 `list-style: none`，让列表项使用 `position: relative`，清除自身填色，再用 `li::after` 配合共享的 `--bar-height` 和 `--bar-radius` 绘制与其他条形一致的条形。用 `em` 定位圆点，使其随列表项文字缩放，填充纯色 `--skeleton-tone`。保留列表的 `padding-inline-start`，使缩进与加载后的列表一致，加载完成时不会偏移。设置 `clip-path: none` 和 `overflow: visible`，避免裁掉位于列表项外的圆点。编号列表也这样处理。

```css
.skeleton[aria-busy="true"] li {
  list-style: none;      /* 隐藏原生标记 */
  position: relative;
  background: none;      /* 由 ::after 绘制条形 */
  clip-path: none;       /* 否则会裁掉列表项外的圆点 */
  overflow: visible;     /* 让圆点可见 */

  &::before,
  &::after {
    content: "";
    position: absolute;
    background-color: var(--skeleton-tone);
  }

  &::before {
    inset-inline-start: -1.25em;
    inset-block-start: .5lh;
    translate: 0 -50%;
    inline-size: .6em;   /* 随列表项文字尺寸缩放 */
    block-size: .6em;
    border-radius: 50%;
  }

  &::after {
    inset-inline-start: 0;
    inset-block-start: calc(var(--bar-gap) / 2);
    inline-size: var(--line-one, 100%); /* 按项设置，使宽度各不相同 */
    block-size: var(--bar-height);
    border-radius: var(--bar-radius);
  }
}
```

<a id="5-media-and-avatars"></a>
## 5. 媒体和头像

直接给真正的 `<img>`、`<video>` 或 `<canvas>` 设置样式，不要换成占位 `<div>`。把画面移到盒子外露出底色，用 `aspect-ratio` 预留空间。为此需要明确的尺寸，所以还要设置 `inline-size`（或 `block-size`）。

```css
.skeleton[aria-busy="true"] :is(img, video, canvas) {
  background-color: var(--skeleton-tone);
  aspect-ratio: 16 / 10;
  object-position: -9999px 0; /* 用长度值而非百分比把图片移到盒子外，使其被裁掉 */
}

.skeleton[aria-busy="true"] .avatar {
  border-radius: 50%;
  aspect-ratio: 1;
}
```

- 为 `object-position` 使用长度值。百分比无法将画面移出盒子。
- 不要用 `content: linear-gradient()` 移除画面，各浏览器行为不一致，对 `<video>` 和 `<canvas>` 也无效。
- 两种方法都不适用于内联 `<svg>`。
- 移除骨架屏中 `<video>` 的 `controls` 属性，否则浏览器仍会在占位图形上绘制控件。

<a id="6-controls-and-chips"></a>
## 6. 控件和标签片

对于自身就是可见形状、且没有子元素需要独立骨架样式的元素（按钮、输入框、徽章和标签片），保留自身尺寸、内边距、边框宽度和 `border-radius`，只隐藏内容并应用骨架填色。不要将它们换成文字条或设定固定块向尺寸，否则真实控件出现时布局会偏移。

卡片、`<footer>` 或 `<nav>` 等容器保留实际背景和布局。给其中的文字、媒体和控件设置样式。

```css
.skeleton[aria-busy="true"] :is(button, input) { /* 在这里添加徽章和标签片选择器 */
  color: transparent;
  border-color: transparent; /* 保留边框宽度，盒子尺寸不变 */
  caret-color: transparent;
  background-image: none;    /* 移除原有渐变，流光会设置自己的渐变 */
  user-select: none;
  background-color: var(--skeleton-tone);
}

.skeleton[aria-busy="true"] input::placeholder {
  color: transparent;
}

.skeleton[aria-busy="true"] button > * { /* 这里也添加徽章和标签片选择器 */
  visibility: hidden; /* 图标和嵌套元素隐藏，但仍占据空间 */
}
```

像上例一样，在骨架屏标记中放入有代表性的标签，让控件取得自然尺寸。如果不清楚标签内容，用 `::before { content: "\200b" }` 给空按钮提供行盒，用 `ch` 或 `em` 设置行内轴尺寸，避免固定长度。

| 元素 | 处理方式 |
|---|---|
| `button` | 保留自身内边距、边框和圆角，填充基调色并隐藏标签 |
| `input` | 保留自身尺寸、内边距、边框和圆角，填充基调色，隐藏值和占位文字 |
| 徽章、标签片 | 保留自身内边距和圆角，填充基调色并隐藏文字 |

<a id="7-simplify"></a>
## 7. 简化

骨架屏只需勾勒轮廓。保留决定轮廓的内容（媒体、标题、几行正文和主要操作），隐藏其余部分。

- 长文最多画 3–4 条，相应地调用 3–4 次 `--skeleton-bar()`。用 `line-clamp`（或其回退方案）和 `overflow: hidden` 防止多余文字增加行数。按下述方法让集合只显示几项。
- 用固定的 `:nth-child(n + N)` 选择器配合 `display: none` 限制项数。如果数量必须取自自定义属性，用一小段脚本读取，因为 CSS 无法在 `:nth-child()` 内使用自定义属性。
- 用 `display: none` 移除整张卡片或整行。对卡片内部的项目用 `visibility: hidden`，避免真实内容出现时卡片高度改变。
- 判断隐藏哪些内容时，先考虑移除后是否会改变容器高度。如果会，就保留该项或为它预留空间。

<a id="8-shimmer"></a>
## 8. 流光

加上流光，让用户看出占位区域正在加载，页面运作正常。

在各占位形状自己的 `background` 上绘制流光，避免使用父级遮罩。这样每个元素都能独立工作，可以只给卡片中正在更新的部分应用骨架屏。以基调色作为 `background-color`，在 `background-image` 上加 110° 的 `linear-gradient`，依次从透明变到 `--skeleton-highlight`，再变回透明。用 `background-attachment: fixed` 让所有形状共享坐标系并同步扫过，用约 1.8 秒的 `background-position` 关键帧动画线性无限循环。不要使用 `mix-blend-mode`，它假定表面为浅色，而主题中的 `--skeleton-tone` 和 `--skeleton-highlight` 已能适应任何表面。

使用 `background-attachment: fixed` 时，扫过的范围取决于视口尺寸，小加载区每次只能短暂看到高光。对小区域缩短动画时长。

列表项在 `li::after` 条形上绘制流光，`li` 自身没有填色。

不要对 `clip-path` 形状或条形可见性做动画，否则会闪烁。对背景做动画。

必须仅在 `@media (prefers-reduced-motion: no-preference)` 下应用流光（渐变和动画）。其他情况下占位图形保持可见，用 `--skeleton-tone` 纯色填充。

<a id="fallbacks"></a>
## 回退方案

<a id="shape"></a>
### shape()

shape() 的 Baseline 状态为新近可用，自 2026-02-24 起达到 Baseline。
支持的浏览器有 Chrome 135（2025 年 4 月）、Edge 135（2025 年 4 月）、Firefox 148（2026 年 2 月）和 Safari 18.4（2025 年 3 月）。

如果目标 Baseline 不支持在 `clip-path` 中使用 `shape()`，让其他浏览器在相同元素上显示带 `border-radius` 的 `--skeleton-tone` 纯色填充块，尺寸由以 `lh` 为单位的 `min-block-size` 决定。多行条形和可变长度属于渐进增强。预留布局空间仍能避免偏移。

```css
@supports not (clip-path: shape(from 0 0, close)) {
  .skeleton[aria-busy="true"] :is(p, h2, li, a:where(:not(:is(p, li, h1, h2, h3) a))) {
    border-radius: var(--bar-radius);
  }
}
```

多行条形和可变长度依赖 `shape()` 增强。缺少支持时，每个元素显示为一个实心圆角块。列表项始终绘制一条并保留外侧项目符号。

<a id="function"></a>
### @function

@function 的浏览器支持有限。
支持的浏览器有 Chrome 139（2025 年 8 月）和 Edge 139（2025 年 8 月）。
Firefox 和 Safari 不支持。

如果目标 Baseline 不支持 `@function`，就完全不用自定义 CSS 函数。在 `--bars` 中逐条写出 `shape()` 子路径，对项目符号的两段圆弧也这样处理。否则，不支持 `@function` 的浏览器会丢弃 `--bars` 的值，只显示 `--skeleton-tone` 纯色填充，看不到条形。下面的单条在 42% 处结束。

```css
.skeleton[aria-busy="true"] a:where(:not(:is(p, li, h1, h2, h3) a)) {
  --bars: shape(from var(--bar-radius) 0,
    hline to calc(42% - var(--bar-radius)),
    arc to 42% var(--bar-radius) of var(--bar-radius) var(--bar-radius) cw,
    vline to calc(var(--bar-height) - var(--bar-radius)),
    arc to calc(42% - var(--bar-radius)) var(--bar-height) of var(--bar-radius) var(--bar-radius) cw,
    hline to var(--bar-radius),
    arc to 0 calc(var(--bar-height) - var(--bar-radius)) of var(--bar-radius) var(--bar-radius) cw,
    vline to var(--bar-radius),
    arc to var(--bar-radius) 0 of var(--bar-radius) var(--bar-radius) cw,
    close);
}
```

每增加一条，在同一个 `shape()` 内加一条 `move to` 和一个闭合圆角矩形，给每个 y 坐标加上 `n × (--bar-height + --bar-gap)`，并为该条指定自己的终点。

<a id="line-clamp"></a>
### line-clamp

目前还没有主流浏览器原生支持 line-clamp。

如果目标 Baseline 不支持 `line-clamp`，就限制高度。`overflow: hidden` 会裁掉超出的部分。高度上限等于按条数计算的高度，以 `lh` 为单位，因此布局保持不变。

```css
@supports not (line-clamp: 1) {
  .skeleton[aria-busy="true"] :is(p, h2, li, a:where(:not(:is(p, li, h1, h2, h3) a))) {
    max-block-size: calc(var(--lines, 1) * 1lh);
  }
}
```
