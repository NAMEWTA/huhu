<a id="star-rating"></a>
# 星级评分

构建支持半星的评分控件。在编写标记或 CSS 前，先根据任务选定以下一种形式。

* **只读型**（`<meter class="rating">`）用于展示已有评分。
* **交互型**（`<input type="range" class="rating">`）用于收集用户评分。用户编辑前，可用另一种填充色显示平均分。如果任务要求不够明确，默认选择这种形式。

不要用单选按钮、可点击的 `<span>` 或 ARIA `slider` 角色拼装评分控件。原生范围输入控件已经支持键盘、指针、触摸和辅助技术。

<a id="draw-the-stars-with-a-mask-and-a-gradient"></a>
## 用遮罩和渐变绘制星形

定义自定义属性 `--star-size`，至少取 `3rem`，这样每半颗星就有 `1.5rem`（`24px`）宽。仅在视口非常窄时用 `clamp()` 缩小尺寸。为浅色与深色方案分别定义已填充、平均分和空星的颜色。让 `--icon-star` 保存指向星形图标的 `url()`，可以使用 SVG 文件或数据 URI（参见 `icons`，通过 `npx -y modern-web-guidance@latest retrieve "icons"` 获取）。在 `.rating` 上用带类型的 `attr()` 读取 `--max` 和 `--control-value`。用 `--control-value` 控制 `linear-gradient` 的颜色突变位置，再用 `repeat-x` 横向重复 `--icon-star`，作为覆盖渐变的 `mask`。在强制颜色模式下，将实星颜色改为 `light-dark(CanvasText, Highlight)`，用 `color-mix()` 混合 `CanvasText` 与 `Canvas` 得到空星颜色，使其在各种配色下都能与 `Canvas` 保持对比，并关闭自动颜色调整（参见 `color`，通过 `npx -y modern-web-guidance@latest retrieve "color"` 获取）。

```css
:root {
  --color-star-filled: #fbbf24;
  --color-star-average: light-dark(#6366f1, #a5b4fc);
  --color-star-empty: light-dark(#c9c9d4, #4a4a58);
}

.rating {
  --max: attr(max type(<number>), 5);
  --control-value: attr(value type(<number>), 0);
  --_offset: 0px;
  --_dir: to right;
  --_edge: left;
  --_clip-left: var(--_offset);
  --_clip-right: 0px;
  --_display-value: var(--control-value);
  inline-size: calc(var(--star-size) * var(--max));
  block-size: var(--star-size);
  /* Hard stop at offset + display-value fills partial and half stars */
  --_stars-bg: linear-gradient(var(--_dir),
      var(--color-star-filled) calc(var(--_offset) + var(--_display-value) * var(--star-size)),
      var(--color-star-empty) 0);
  --_stars-mask: var(--icon-star) 0 0 / var(--star-size) var(--star-size) repeat-x;

  &:dir(rtl) {
    --_dir: to left;
    --_edge: right;
    --_clip-left: 0px;
    --_clip-right: var(--_offset);
  }

  @media (forced-colors: active) {
    --color-star-filled: light-dark(CanvasText, Highlight);
    --color-star-average: light-dark(CanvasText, Highlight);
    --color-star-empty: color-mix(in srgb, CanvasText 40%, Canvas);
    forced-color-adjust: none;

    &::-webkit-meter-bar,
    &::-webkit-slider-runnable-track,
    &::-webkit-slider-thumb {
      forced-color-adjust: none;
    }

    &::-moz-meter-bar,
    &::-moz-range-track,
    &::-moz-range-thumb {
      forced-color-adjust: none;
    }
  }
}
```

<a id="distinct-filled-and-empty-star-icons"></a>
### 为实星和空星使用不同图标

如果空星和实星使用不同图标（如描边星和实心星），为 `--icon-star-empty` 与 `--icon-star-filled` 设置外轮廓相同的图标。例如，使用相同的 `viewBox` 和 `stroke-width`，让半星的两部分准确对齐。单幅图像无法同时显示两种图标，因此要合成三层 `mask`。第一层将空星铺满整行，第二层用颜色突变的渐变在 `--_fill-stop` 处裁切，第三层是实星图标，经过裁切后只在填充区显示。

将来自 `attr()` 的值（`--_mask-clip` 中的 `--_fill-stop` 和 `mask-position` 中的 `--_offset`）与存放图标 `url()` 的自定义属性分开，否则 `attr()` 的污染标记会导致浏览器丢弃 `url()` 图层。将合成的 `mask` 直接应用到 `meter.rating` 和范围输入控件的轨道伪元素上。

```css
.rating {
  --_fill-stop: calc(var(--_offset) + var(--_display-value) * var(--star-size));
  --_stars-bg: linear-gradient(var(--_dir),
      var(--color-star-filled) var(--_fill-stop),
      var(--color-star-empty) 0);
  --_mask-empty: var(--icon-star-empty) 0 0 / var(--star-size) var(--star-size) repeat-x;
  --_mask-filled: var(--icon-star-filled) 0 0 / var(--star-size) var(--star-size) repeat-x;
  --_mask-clip: linear-gradient(var(--_dir), #000 var(--_fill-stop), transparent 0);
}

/* On meter.rating */
mask: var(--_mask-empty) add, var(--_mask-clip) intersect, var(--_mask-filled);
mask-position: var(--_edge) 0 top 0, 0 0, var(--_edge) 0 top 0;
/* On &::-webkit-slider-runnable-track and &::-moz-range-track */
mask: var(--_mask-empty) add, var(--_mask-clip) intersect, var(--_mask-filled);
/* Shift the star layers without tainting url() */
mask-position: var(--_edge) var(--_offset) top 0, 0 0, var(--_edge) var(--_offset) top 0;
```

**限制。** 所有星形共用同一元素上重复平铺的 `mask` 图层。如果只放大当前悬停的那颗星，实现起来会比较麻烦，还要额外增加一层遮罩。

如果要为填充效果添加过渡或动画，将 `--control-value` 的值同步到组件专用的 `@property`（`syntax: "<number>"`），不要直接注册 `--control-value`。当 `prefers-reduced-motion: reduce` 生效时，禁用所有过渡和按下动画。

<a id="read-only-rating-a-meter"></a>
## 用 meter 显示只读评分

显示平均分或不可编辑的评分时，使用 `<meter class="rating" min="0" max="5" value="3.5">`。通过 `aria-labelledby` 指向包含分数的可见文字（如 `Average rating: 3.5 out of 5`），为控件提供无障碍名称。直接显示数字对所有用户都有帮助。用 `aria-valuetext` 重复该分数（如 `3.5 out of 5`），避免屏幕阅读器读出“百分之七十”之类的百分比。在 `<meter>` 内放置说明分数的回退文本（如 `3.5 out of 5`）。分数变化时，同步更新可见文字、`aria-valuetext` 和 `value`。重置 `meter.rating` 的原生样式，应用 `--_stars-bg` 与 `--_stars-mask`，再清除 WebKit 和 Firefox 的原生 meter 伪元素样式。

```css
meter.rating {
  appearance: none;
  display: block;
  padding: 0;
  border: 0;
  background: var(--_stars-bg);
  mask: var(--_stars-mask);
  mask-position: var(--_edge) 0 top 0;

  &::-moz-meter-bar {
    appearance: none;
    border: 0;
    background: none;
  }

  &::-webkit-meter-bar,
  &::-webkit-meter-optimum-value,
  &::-webkit-meter-suboptimum-value,
  &::-webkit-meter-even-less-good-value {
    appearance: none;
    border: 0;
    background: none;
  }

  &::-webkit-meter-bar {
    block-size: 100%;
    inline-size: 100%;
  }
}
```

<a id="interactive-rating-a-styled-range-input"></a>
## 用自定义样式的范围输入控件收集评分

使用 `<input type="range" class="rating" min="0" max="5" step="0.5" value="0" aria-valuetext="Not rated">`。若评分范围不同或只允许整星，调整 `max` 和 `step`。为控件关联可见的 `<label>`，并用 `aria-valuetext` 说明分数与满分（如 `"2.5 out of 5 stars"`）。尚未编辑时使用 `"Not rated"`。交互后若评分为零，读出 `"0 out of 5 stars"`，除非明确规定 `0` 表示清除评分。如果显示了 `<output for="...">`，在其上设置 `aria-hidden="true"`，避免屏幕阅读器同时朗读它和 `aria-valuetext`，导致每次更改都播报两遍。

重置范围输入控件的原生样式，添加对比度至少为 3:1 的可见 `:focus-visible` 轮廓，并向外偏移以避开星形。将轨道长度设为 `(max - min + step) * star-size`，配上宽度为一个 `step` 的透明手柄（参见 `slider`，通过 `npx -y modern-web-guidance@latest retrieve "slider"` 获取）。这样，`0` 分区落在第一颗星的左侧，每一步都对准相应整星或半星的中心，无需 JS 即可通过原生点击选中正确的星。分别在 WebKit 和 Firefox 的轨道伪元素上绘制星形，裁去起始端 `0` 分区的偏移部分，保证输入控件上的焦点环不会被裁掉。

```css
input[type="range"].rating {
  --min: attr(min type(<number>), 0);
  --step: attr(step type(<number>), 1);
  --_offset: max(0px, calc((var(--step) - var(--min)) * var(--star-size)));
  --_raw-preview: calc(var(--min) - var(--step) / 2 + var(--pointer-x) * (var(--max) - var(--min) + var(--step)));
  --_preview-value: clamp(var(--min), round(nearest, var(--_raw-preview), var(--step)), var(--max));
  --_display-value: var(--_preview-value, var(--control-value));
  inline-size: calc(var(--_offset) + var(--max) * var(--star-size));
  appearance: none;
  margin: 0;
  border: 0;
  background: transparent;
  cursor: pointer;

  &::-webkit-slider-runnable-track {
    block-size: 100%;
    background: var(--_stars-bg);
    mask: var(--_stars-mask);
    mask-position: var(--_edge) var(--_offset) top 0;
    clip-path: inset(0 var(--_clip-right) 0 var(--_clip-left));
  }

  &::-moz-range-track {
    block-size: 100%;
    background: var(--_stars-bg);
    mask: var(--_stars-mask);
    mask-position: var(--_edge) var(--_offset) top 0;
    clip-path: inset(0 var(--_clip-right) 0 var(--_clip-left));
  }

  /* Step-wide thumb aligns native step snapping with star halves without JS */
  &::-webkit-slider-thumb {
    appearance: none;
    inline-size: calc(var(--step) * var(--star-size));
    block-size: 100%;
    border: 0;
    background: transparent;
    box-shadow: none;
  }

  &::-moz-range-thumb {
    inline-size: calc(var(--step) * var(--star-size));
    block-size: 100%;
    border: 0;
    background: transparent;
  }
}
```

`attr()` 只读取 HTML 的 `value` 属性。脚本或其他代码以编程方式修改 DOM 的 `.value` 属性时，这些更改不会反映到 HTML 属性上，也不会触发 `input` 事件。在加载时和收到 `input` 事件时，从 `.value` 设置 `--control-value`，并同步将 `aria-valuetext` 和可见的 `<output>`（如有）更新为易读的字符串，如 `"2.5 out of 5 stars"`。

```js
const range = document.querySelector('input[type="range"].rating');
const sync = () => {
  range.style.setProperty('--control-value', range.value);
  range.setAttribute('aria-valuetext', `${range.value} out of ${range.max} stars`);
};
sync();
range.addEventListener('input', sync);
```

要在指针悬停时预览评分，将 `--pointer-x` 设为指针沿输入控件的相对位置，归一化到 `0` 至 `1`，在从右向左排版（RTL）的页面中从右边算起。跳过触摸操作和已禁用的控件。收到 `input` 或 `blur` 事件时以及指针离开时，清除此属性，避免残留的预览遮住键盘操作产生的变化。

```js
const clear = () => range.style.removeProperty('--pointer-x');

range.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch' || range.disabled) return;
  const { left, right, width } = range.getBoundingClientRect();
  const x = getComputedStyle(range).direction === 'rtl' ? right - event.clientX : event.clientX - left;
  range.style.setProperty('--pointer-x', Math.min(1, Math.max(0, x / width)));
});

for (const type of ['pointerleave', 'pointercancel', 'blur', 'input']) {
  range.addEventListener(type, clear);
}
window.addEventListener('blur', clear);
```

如果希望在用户评分前展示已有平均分，可在 `input[type="range"].rating` 上设置 `data-average="3.7"`。由于 `--control-value` 不受 `step` 约束，显示平均分时无需按步长取整。为 `.rating[data-average]:not([data-edited]):not(:hover)` 设置 `--color-star-filled: var(--color-star-average)`，用不同的颜色区分平均分。根据 `dataset.average` 初始化 `--control-value` 和 `aria-valuetext`（如 `"Not rated, average 3.7 out of 5 stars"`），直到首次触发 `input` 并设置 `range.dataset.edited = ''`。

<a id="fallbacks"></a>
## 回退方案

<a id="attr"></a>
### attr()

attr() 的浏览器支持有限。
支持的浏览器有 Chrome 133（2025 年 2 月）、Edge 133（2025 年 2 月）和 Firefox 155（2026 年 9 月）。
Safari 不支持此功能。

在不支持 `attr()` 的浏览器中，`<meter>` 和 `<input type="range">` 上的 `--min`、`--max`、`--step` 和 `--control-value` 都没有设定值。采用特性检测和渐进增强作为回退方案。先用 CSS 默认值立即渲染默认评分范围，避免脚本运行前发生布局偏移。随后用脚本读取实际属性值，仅当 HTML 属性存在时才根据元素对应的 IDL 属性设置这些变量，并通过 `MutationObserver` 在属性变化时保持同步。

```css
@supports not (width: attr(value type(<number>), 0)) {
  .rating {
    --min: 0;
    --max: 5;
    --step: 1;
    --control-value: var(--min);
  }

  /* A range input starts at the midpoint; a meter starts at its min */
  input[type="range"].rating {
    --control-value: calc(var(--min) + (var(--max) - var(--min)) / 2);
  }
}
```

```js
if (!CSS.supports('width', 'attr(value type(<number>), 0)')) {
  const properties = { min: '--min', max: '--max', step: '--step', value: '--control-value' };
  const sync = (el) => {
    for (const [name, property] of Object.entries(properties)) {
      if (el.hasAttribute(name)) el.style.setProperty(property, el[name]);
    }
  };
  const observer = new MutationObserver((records) => records.forEach((record) => sync(record.target)));
  for (const el of document.querySelectorAll('meter.rating, input[type="range"].rating')) {
    sync(el);
    observer.observe(el, { attributes: true, attributeFilter: Object.keys(properties) });
  }
}
```
