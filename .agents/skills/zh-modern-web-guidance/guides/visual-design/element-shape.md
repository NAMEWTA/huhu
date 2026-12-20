<a id="non-rectangular-element-shapes"></a>
# 非矩形元素

用 CSS 直接塑造元素本身的形状，无需嵌套额外元素、使用图片或绘制 SVG 背景。只有部分工具能让边框和阴影也随形状变化，因此应选用能画出所需轮廓的最简单工具。

如果保留元素轮廓，只对内容进行裁剪或遮罩（如用动画逐渐显露内容，或制作柔和、有纹理的边缘），参见 `complex-shapes`（通过 `npx -y modern-web-guidance@latest retrieve "complex-shapes"` 获取）。要用遮罩制作缺口或镂空效果，参见 `shaped-cutouts`（通过 `npx -y modern-web-guidance@latest retrieve "shaped-cutouts"` 获取）。

<a id="notes-that-apply-across-all-shapes"></a>
## 适用于所有形状的注意事项

可以用 `corner-shape`、`border-shape` 和 `border-radius` 三个属性把元素做成非矩形。
`border-shape` 接受任意 `<shape>` 值（如 `shape()` 或 `polygon()`），只能搭配各边宽度一致、颜色统一的边框。
它还有一种写法，可接受两个 `<shape>` 值，分别指定边框内缘和外缘的形状。

将 `corner-shape` 与 `border-radius` 搭配使用。`border-radius` 定义尺寸，`corner-shape` 定义角的形状（默认为 `round`）。
注意，`corner-shape` 允许为每个角指定不同的形状。

clip-path 会裁掉边框、阴影和轮廓线。上面三个属性都能让这些效果沿着形状绘制。
元素里的内容仍在矩形盒中排版，不会自动贴合元素的非矩形轮廓。给形状留足内边距，以防内容溢出。

如果 `corner-shape` 和 `border-shape` 都能画出所需形状，优先使用前者。
它支持为各边设置不同的边框宽度和颜色，浏览器支持范围稍广，而且通常可以用更少的代码实现相同效果。

`border-shape` 能画出 `corner-shape` 支持的所有形状，也能画出更复杂的形状。
将可能要调整的参数写成自定义属性，也能让形状定义更容易读懂。

<a id="circles-ellipses-and-other-curved-shapes"></a>
## 圆形、椭圆形及其他曲线形状

- 画圆时，将 `border-radius: 50%` 与 `aspect-ratio: 1` 搭配使用，让宽度和高度的计算值相等。
- 画胶囊形时，使用 `border-radius: calc(infinity * 1px)`，切勿使用很大的固定像素值。
- 画椭圆时，在宽高不等的元素上设置 `border-radius: 50%`。
- 要获得柔和的 iOS 风格圆角，使用 `corner-shape: squircle`。

<a id="irregular-blobs"></a>
### 不规则团块

为各个角的水平半径和垂直半径设置不规则的百分比，每个角取不同的值。可使用斜杠语法（`horizontal radii / vertical radii`）或 `border-*-radius` 分项属性。确保每条边上两端半径的总和为 `100%`，让曲线直接相接，中间没有直线段。

<a id="optional-introducing-randomness-across-multiple-blobs"></a>
#### 让多个团块的形状随机变化（可选）

固定写死的一组百分比可以生成自然的形状，但每个团块看起来都一样。用 `random()` 可以为每个元素分别生成这些值。

要让每条边都取得不同的随机值，并让每条边两端对应的半径合计达到 100%，务必注册自定义属性，使 `random()` 在自定义属性的声明处完成求值，避免推迟到各个 `border-radius` 声明处求值。

```css
/* Same for --blob-right, --blob-bottom, --blob-left */
@property --blob-top {
	syntax: "<percentage>";
	inherits: false;
	initial-value: 30%; /* Use different initial values for each property, e.g. 35%, 40%, 45% */
}
```

切勿在 `initial-value` 中使用 `random()`。它无法独立计算，因此这个初始值无效。
应直接在元素上使用它。

```css
.blob {
	--blob-top: random(25%, 75%);
	--blob-right: random(25%, 75%);
	--blob-bottom: random(25%, 75%);
	--blob-left: random(25%, 75%);

	border-top-left-radius: var(--blob-top) var(--blob-left);
	border-top-right-radius: calc(100% - var(--blob-top)) var(--blob-right);
	border-bottom-right-radius: calc(100% - var(--blob-bottom)) calc(100% - var(--blob-right));
	border-bottom-left-radius: var(--blob-bottom) calc(100% - var(--blob-left));
}
```

也可以跳过注册，为每个 `random()` 指定一个作用域限于当前元素的名称，如 `--blob-top: random(--blob-top element-scoped, 25%, 75%)`。
这样，同一元素上名称相同的所有 `random()` 函数都会生成相同的值。
仅在无法注册时才用此方法，例如 shadow DOM 内的样式会忽略 `@property`。这种写法有以下限制。

- 引用这些自定义属性的伪元素与后代元素各自会取得新的随机值，无法复用当前元素的值。注册过的属性只求值一次，并可通过 `inherits: true` 向下传递结果。
- 没有能兼作回退值的初始值，需要显式添加回退值（参见“回退方案”）。
- 每次更改范围都要再次写出名称和 `element-scoped`，无法简写成 `random(10%, 90%)`。
- 省略 `element-scoped` 不会报错，但单独一个名称会由整个页面共享，导致所有团块的形状都一样。


<a id="polygons-including-triangles-diamonds-slanted-rectangles"></a>
## 多边形，包括三角形、菱形和倾斜的矩形

如果能调整多边形的方向，使每个顶点都落在外接矩形的边界上，就将 `corner-shape: bevel` 与 `border-radius` 搭配使用（之后可用 `rotate` 转回所需方向）。这种方法适用于所有三角形、所有凸四边形，以及部分有 5 至 8 条边的凸多边形。
用分项属性提高复杂 `border-radius` 声明的可读性。若形状需要在从右向左（RTL）排版时镜像翻转，则使用逻辑属性，如 `border-start-start-radius`。

其他情况下使用 `border-shape: polygon()`。若要画圆角多边形，可搭配 `round`，这种效果无法用 `corner-shape: bevel` 实现。
用 `polygon(round <length>, ...)` 将多边形顶点变为圆角。所有顶点只能共用一个半径。要为各顶点设置不同半径，仍需用 `shape()`，在每个顶点处设置 `arc` 弧段。

<a id="triangles"></a>
### 三角形

要画底边在下方的三角形，将元素宽度设为底边长度，高度设为三角形的高，然后沿顶边定位顶点。

```css
--apex-x: 30%; /* apex position from the left, as a percentage of the base (0%–100%) */
border-top-left-radius: var(--apex-x) 100%;
border-top-right-radius: calc(100% - var(--apex-x)) 100%;
corner-shape: bevel;
```

取 `50%` 得到等腰三角形。取 `0%` 和 `100%` 分别得到直角位于左下角和右下角的直角三角形。顶点不能伸出底边的水平范围，因此画钝角三角形时，要用最长边做底边。

元素的宽高比（底边长度 / 高）与顶点位置共同决定三角形的形状。
例如，将 `aspect-ratio: 2 / sqrt(3)` 与 `--apex-x: 50%` 搭配使用可画出等边三角形。

<a id="diamonds"></a>
### 菱形

将元素的宽度和高度分别设为两条对角线的长度，再应用下面的样式。

```css
border-radius: 50%;
corner-shape: bevel;
```

设置 `aspect-ratio: 1` 可画出两条对角线等长的标准菱形。

<a id="slanted-rectangles-parallelograms"></a>
### 倾斜的矩形（平行四边形）

如果已知倾斜的水平偏移量（顶边相对于底边平移的距离），直接用这个值作为水平半径。

```css
--slant-offset-x: 20px;
border-top-left-radius: var(--slant-offset-x) 100%;
border-bottom-right-radius: var(--slant-offset-x) 100%;
corner-shape: bevel;
```

如果已知的是倾斜角，偏移量还取决于元素各边的比例。可用水平边与斜边的长度之比来确定这些比例。

```css
--angle: 60deg; /* acute interior angle */
--side-ratio: 2; /* horizontal side / slanted side */
--offset: calc(100% * cos(var(--angle)) / (var(--side-ratio) + cos(var(--angle))));

aspect-ratio: calc((var(--side-ratio) + cos(var(--angle))) / sin(var(--angle)));
border-top-left-radius: var(--offset) 100%;
border-bottom-right-radius: var(--offset) 100%;
corner-shape: bevel;
```

<a id="arrows-chevrons-pointers"></a>
## 箭头、V 形符号和指示标记

要画一端带尖角、没有圆角的矩形（如标签或“下一步”按钮），使用 `corner-shape`。

```css
--slant-offset-x: 1em;
corner-shape: bevel;
border-top-right-radius: var(--slant-offset-x) 50%;
border-bottom-right-radius: var(--slant-offset-x) 50%;
```

还可以在另一端配合使用 `notch` 角，画出箭杆。

```css
--head-length: 1em;
--shaft-thickness: 40%; /* relative to the element's height */
--shaft-inset: calc((100% - var(--shaft-thickness)) / 2);

corner-shape: notch bevel bevel notch; /* top-left, top-right, bottom-right, bottom-left */
border-top-left-radius: calc(100% - var(--head-length)) var(--shaft-inset);
border-bottom-left-radius: calc(100% - var(--head-length)) var(--shaft-inset);
border-top-right-radius: var(--head-length) 50%;
border-bottom-right-radius: var(--head-length) 50%;
```

如果需要圆角、尾部缺口或两者兼有，改用 `border-shape`。

```css
--slant-offset-x: 1em;
--radius: 0.2em;
border-shape: polygon(
	round var(--radius),
	0 0,
	calc(100% - var(--slant-offset-x)) 0,
	100% 50%,
	calc(100% - var(--slant-offset-x)) 100%,
	0 100%,
	var(--slant-offset-x) 50% /* notch at the back; omit this vertex for a flat back */
);
```

注意，`round` 会将每个顶点都变成圆角，包括箭头尖端和缺口内侧。若只想让部分角变圆，需要用 `shape()` 的 `arc` 命令绘制圆角。

如果缺口沿垂直方向开出，用类似的方法可以画出丝带形状。

<a id="rectangles-with-cutouts-or-protrusions-including-tickets-coupons-speech-bubbles"></a>
## 带缺口或凸起的矩形，包括票券、优惠券和对话气泡

这些形状都从矩形（可带圆角）的边缘挖去一块（如弧形凹口或切口），或向外增加一块（如尾巴或凸舌）。
两者的做法相同。用 `border-shape: shape()` 以一条连续路径描画矩形，改变其中一段边缘的走向，向内绕行形成缺口，向外绕行形成凸起。

普通矩形写作 `shape(from 0 0, hline to 100%, vline to 100%, hline to 0, close)`。
圆角矩形在每个角上增加一段 `arc`。

```css
--radius: 1em;
border-shape: shape(
	from var(--radius) 0,
	hline to calc(100% - var(--radius)), /* top edge */
	arc to 100% var(--radius) of var(--radius) cw,
	vline to calc(100% - var(--radius)), /* right edge */
	arc to calc(100% - var(--radius)) 100% of var(--radius) cw,
	hline to var(--radius), /* bottom edge */
	arc to 0 calc(100% - var(--radius)) of var(--radius) cw,
	vline to var(--radius), /* left edge */
	arc to var(--radius) 0 of var(--radius) cw,
	close
);
```

要添加缺口或凸起，将所在边的 `hline` 或 `vline` 一分为二，在两段中间插入绕行路径。
切勿把缺口或凸起画成单独的闭合路径。浏览器会为每条路径分别绘制边框，导致轮廓在相接处交叉。

- 绕行路径的坐标要相对于它在边上的位置来表示，这样移动时形状不会变化。
- 将绕行路径限制在所属边内，约束它的大小和位置，避免越过角点。
- 对于凸起，将矩形的这条边往内收，并在这一侧增加内边距，让整条路径落在元素盒内。盒外仍会绘制边框和阴影，但没有背景，因此凸出部分只剩空轮廓，也不能点击，在 `clip-path` 回退方案中还会消失。
- 对于缺口，在这一侧原有内边距的基础上，至少再增加相当于缺口深度的内边距，让内容避开缺口。

<a id="example-cutout-tickets-or-coupons"></a>
### 用票券或优惠券演示缺口

若四个角都需要相同的弧形凹口，将固定的 `border-radius` 与 `corner-shape: scoop` 搭配使用。
要在左右两边的中间分别挖出弧形凹口，按下面的写法处理。

```css
--ticket-scoop-radius: 1em;
padding-inline: calc(1em + var(--ticket-scoop-radius)); /* regular padding + room for the scoops */
border-shape: shape(
	from 0 0,
	hline to 100%,
	/* start scoop */
	vline to calc(50% - var(--ticket-scoop-radius)),
	arc to 100% calc(50% + var(--ticket-scoop-radius)) of 1px ccw,
	/* end scoop */
	vline to 100%, hline to 0,
	/* start scoop */
	vline to calc(50% + var(--ticket-scoop-radius)),
	arc to 0 calc(50% - var(--ticket-scoop-radius)) of 1px ccw,
	/* end scoop */
	close
);
```

即使已知凹口半径，也始终用很小的非零圆弧半径来画凹口，如 `of 1px`。切勿在 `of` 后重复写凹口半径。
每个半圆都已由两端点确定。当圆弧半径太小而无法抵达终点时，浏览器会将其放大到刚好能抵达为止。这样，凹口半径只需指定一次。

如果半径可能超过元素高度的一半，轮廓就会越过上下边缘。限制半径的上限，让凹口在需要时缩小到合适的尺寸。

```css
/* 50% is half the element's height, since this is only used in vertical coordinates */
--ticket-scoop-radius-clamped: min(var(--ticket-scoop-radius), 50%);
```

然后在形状坐标中用 `--ticket-scoop-radius-clamped` 代替 `--ticket-scoop-radius`。不要在内边距中这样替换，因为那里 `50%` 的参照是宽度。

也不要在 `of` 后使用限制过的半径。这里的百分比相对于一个由宽度和高度共同决定的长度计算，因此无法表示高度的一半。

<a id="example-protrusion-speech-bubble-tail"></a>
### 用对话气泡的尾巴演示凸起

用底边上的三个点画出气泡的尾巴。

```css
--radius: 1em;
--tail-width: 2em; /* width of the tail's base */
--tail-height: 1.5em; /* how far the tip protrudes */
--tail-position: 30%; /* center of the tail's base along the edge */
--tail-skew: -1em; /* offset of the tip from the center of the base; 0 for a symmetric tail */
--body-bottom: calc(100% - var(--tail-height));
/* Keeps the tail's base clear of the rounded corners */
--tail-x: clamp(var(--radius) + var(--tail-width) / 2, var(--tail-position), 100% - var(--radius) - var(--tail-width) / 2);

padding-block-end: calc(1em + var(--tail-height)); /* regular padding + room for the tail */
border-shape: shape(
	from var(--radius) 0,
	hline to calc(100% - var(--radius)),
	arc to 100% var(--radius) of var(--radius) cw,
	vline to calc(var(--body-bottom) - var(--radius)),
	arc to calc(100% - var(--radius)) var(--body-bottom) of var(--radius) cw,
	/* Tail */
	hline to calc(var(--tail-x) + var(--tail-width) / 2),
	line to calc(var(--tail-x) + var(--tail-skew)) 100%,
	line to calc(var(--tail-x) - var(--tail-width) / 2) var(--body-bottom),
	/* End tail */
	hline to var(--radius),
	arc to 0 calc(var(--body-bottom) - var(--radius)) of var(--radius) cw,
	vline to var(--radius),
	arc to var(--radius) 0 of var(--radius) cw,
	close
);
```

<a id="fallbacks"></a>
## 回退方案

针对每项特性，选择仍能满足设计需要的最简单回退方案。

1. 如果形状只是装饰，且默认回退效果（直角或圆角矩形）可以接受或足够接近预期，**无需额外处理**。
2. 如果形状本身传达了含义（如箭头或对话气泡的尾巴），或对设计不可或缺，**用 `clip-path` 重现形状**。

<a id="recreating-a-shape-with-clip-path"></a>
### 用 `clip-path` 重现形状

`clip-path` 只隐藏形状外的部分，不会改变元素本身的形状。使用这种回退方案时，要注意以下几点。

- 边框和盒阴影会被裁掉，因此要将边框设为透明并移除 `box-shadow`。如果必须保留阴影，把背景和 `clip-path` 移到 `::before` 伪元素上，再给元素本身应用 `filter: drop-shadow()`。
- 焦点轮廓也会被裁掉，因此要在形状内部绘制焦点指示器，例如设置负的 `outline-offset`。
- 超出形状的任何内容都会被裁掉，包括角标等绝对定位的后代元素。

用自定义属性保存形状，让原有样式和回退方案共用这个值，避免两者出现偏差。

```css
.tag {
	--shape: polygon(0 0, calc(100% - 1em) 0, 100% 50%, calc(100% - 1em) 100%, 0 100%);

	@supports (border-shape: circle(50%)) {
		border: 2px solid;
		box-shadow: 0 0.5em 1em rgb(0 0 0 / 0.2);
		border-shape: var(--shape);
	}

	@supports not (border-shape: circle(50%)) {
		clip-path: var(--shape);
	}
}
```


<a id="border-shape"></a>
### `border-shape`

border-shape 的浏览器支持有限。
支持的浏览器有 Chrome 147（2026 年 4 月）和 Edge 147（2026 年 4 月）。
Firefox 和 Safari 不支持此功能。

如果目标 Baseline 不支持 `border-shape`，而形状又不可或缺，请按上面的说明在 `@supports not (border-shape: circle(50%))` 中使用 `clip-path`。
这两个属性可以使用相同的形状值。

<a id="corner-shape"></a>
### `corner-shape`

corner-shape 的浏览器支持有限。
支持的浏览器有 Chrome 139（2025 年 8 月）和 Edge 139（2025 年 8 月）。
Firefox 和 Safari 不支持此功能。

如果原来的 `border-radius` 产生的普通圆角或椭圆角足以作为回退效果，就无需额外处理。不支持 `corner-shape` 的浏览器会忽略它。
尤其是使用 `squircle` 或 `superellipse()` 时，降级为普通圆角通常可以接受。

如果回退到直角矩形更合适，只在 `@supports (corner-shape: bevel)` 内设置 `border-radius`（把条件中的值换成实际使用的 `corner-shape` 值）。

如果形状本身不可或缺，在 `@supports not (corner-shape: bevel)` 内用 `clip-path` 重现它。

- 对于 `bevel` 和 `notch` 角，使用顶点相同的 `polygon()`。
- 对于 `scoop` 角，使用 `shape()`，在每个角处各绘制一段向内凹的 `arc`。

让 `border-radius` 和回退形状共用同一组自定义属性来定义角的尺寸。
当各角的半径会相互重叠时，`border-radius` 会自动按比例缩小半径，但形状坐标会直接按原值使用，因此要逐一限制这些坐标值（如 `min(var(--corner-size), 50%)`）。
如果 `border-radius` 使用逻辑属性，还需在 `:dir(rtl)` 下镜像翻转回退形状，因为形状坐标始终是物理坐标。


<a id="shape"></a>
### `shape()`

shape() 的 Baseline 状态为新近可用，自 2026-02-24 起达到 Baseline。
支持的浏览器有 Chrome 135（2025 年 4 月）、Edge 135（2025 年 4 月）、Firefox 148（2026 年 2 月）和 Safari 18.4（2025 年 3 月）。

如果目标 Baseline 不支持 `shape()`，在 `clip-path` 回退方案中使用整体轮廓相同的 `polygon()`，用直边代替曲线。
将使用 `shape()` 的版本放在 `@supports (clip-path: shape(from 0 0, line to 100% 100%))` 中。

<a id="rounded-polygons"></a>
### 圆角多边形

浏览器对 polygon() 的 round 关键字支持有限。
支持的浏览器有 Chrome 150（2026 年 6 月）和 Edge 150（2026 年 7 月）。
Firefox 和 Safari 不支持此功能。

如果目标 Baseline 不支持 `polygon(round <length>, ...)`，且可以接受降级为尖角，可将圆角设置移到自定义属性中，仅在浏览器支持圆角多边形时应用。

```css
--polygon-rounding: ;
--shape: polygon(var(--polygon-rounding) 0 0, 100% 0, 50% 100%);

@supports (clip-path: polygon(round 5px, 0 0, 100% 0, 50% 100%)) {
	--polygon-rounding: round .3em, ; /* include the trailing comma! */
}
```

如果必须保留圆角，改用 `shape()`，在每个顶点处绘制一段 `arc`。

<a id="random"></a>
### `random()`

random() 的浏览器支持有限。
支持的浏览器有 Chrome 156（2026 年 10 月）、Edge 156（2026 年 10 月）和 Firefox 161（2026 年 11 月）。
Safari 不支持此功能。

浏览器不支持 `random()` 函数时，会忽略这些声明并采用初始值，因此初始值也兼作回退值。

如果自定义属性未经注册，就没有初始值。浏览器不支持 `random()` 时，引用这些属性的所有声明都会失效（团块变回矩形）。
先声明静态值，再仅在浏览器支持时使用 `random()`。

```css
.blob {
	--blob-top: 30%;
	--blob-right: 35%;
	--blob-bottom: 40%;
	--blob-left: 45%;

	@supports (width: random(1px, 2px)) {
		--blob-top: random(--blob-top element-scoped, 25%, 75%);
		--blob-right: random(--blob-right element-scoped, 25%, 75%);
		--blob-bottom: random(--blob-bottom element-scoped, 25%, 75%);
		--blob-left: random(--blob-left element-scoped, 25%, 75%);
	}
}
```

如果必须保留随机效果，用 JS 的 `Math.random()` 生成 `--blob-top` 等属性的值，并将它们设置到元素上。
