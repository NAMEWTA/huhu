# 在项目中复用与迁移源码

## 从需求定位到独立源码

1. 记下控件角色、触发动作、前后业务状态与容器宽度。在[离线画廊](../assets/gallery/index.html)或本技能目录用 `node scripts/motion.mjs search "保存 重试"` 查找。空格分隔的词需同时命中，完整标识优先。
2. 打开命中目录的 `guide.md`，确认输入、回调、可中断的阶段和业务结果。单片段组件可用 `node scripts/motion.mjs extract submit-ring`。将输出的三段代码分别放进宿主模板、局部样式和脚本，按指南传入实际根节点。
3. 多片段组件用 `extract 组件名 片段名`，工具按源码顺序合并所需依赖。只需要滚动数字时，用 `node scripts/motion.mjs extract sunrise-time-picker rolling-digits`。同一组件的 `arc-slider` 负责弧形输入。也可以单取[像素粒子](../assets/components/switches/pixel-particle-switch/guide.md)的 `particle-glyph`、[色温弧线](../assets/components/sliders/scene-lighting-panel/guide.md)的 `kelvin-arc` 或[自适应表格](../assets/components/cards/responsive-report-shell/guide.md)的 `adaptive-report-table`。

| 查询示例 | 命中组件或片段 | 迁移要点 |
| --- | --- | --- |
| `保存 重试` / `提交 失败` | `buttons/submit-ring` | 保留外层按钮尺寸与焦点，接入真实 Promise `run(signal)`，拒绝后原位重试。 |
| `点赞 计数` / `赞同 加一` | `buttons/like-burst` / `buttons/thumb-plus` | 用真实业务点赞状态与计数替换样例 `base`，高频购物车数量改用 `inputs/count-stepper`。 |
| `验证码 粘贴` / `显示密码` | `inputs/otp-entry` / `inputs/reveal-password` | 保持单输入框处理选区与粘贴，切明文保留选区且失焦自动掩码。 |
| `撒花 领取` / `导出 轻提示` | `feedback/claim-burst` / `feedback/export-action-toast` | 真实接口成功后才触发庆祝粒子或 Toast，高频日常操作克制撒花。 |
| `拖动 时间` / `数字滚动` | `sunrise-time-picker` (`arc-slider` / `rolling-digits`) 或 `typography/flow-counter` | 分清连续指针位置、吸附规则与最终提交值；千分位分隔符不随数字滚动。 |
| `斜纹 阈值` / `六瓣状态分布` | `visualization/hatched-threshold-chart` / `visualization/petal-funnel` | 通过 `options` 传入真实数据，保留实例唯一 SVG ID 与键盘擦洗。 |

## 按反馈时机选组件

先标出动作发生、等待响应和结果生效三个时刻。每个时刻优先给出一个明确的反馈。

| 交互时刻 | 推荐独立组件 | 避坑提醒 |
| --- | --- | --- |
| 指针悬停、聚焦预告 | [气泡提示](../assets/components/overlays/hint-bubble/guide.md)、[归档纸片落箱](../assets/components/buttons/archive-drop/guide.md)、[磁吸按钮](../assets/components/buttons/magnetic/guide.md)、[指针聚光](../assets/components/cards/spotlight/guide.md) | 仅移入不得触发真实写入，浮层不能遮挡下一次点击。 |
| 按下、切换、选择 | [触点水波](../assets/components/feedback/tap-ripple/guide.md)、[弹性拉伸开关](../assets/components/switches/stretch-switch/guide.md)、[共享滑动底色](../assets/components/navigation/animated-background/guide.md)、[液滴跃迁玻璃导航](../assets/components/navigation/droplet-ripple-dock/guide.md) | 快速连点必须从当前显示帧无缝反转或重定向，不得排队卡死。 |
| 表单输入、校验与排序 | [输错抖动](../assets/components/inputs/error-shake/guide.md)、[验证码输入](../assets/components/inputs/otp-entry/guide.md)、[密码显隐](../assets/components/inputs/reveal-password/guide.md)、[拖拽排序](../assets/components/gestures/drag-reorder/guide.md)、[日历区间](../assets/components/date-time/date-range/guide.md) | 抖动必须搭配可见错误文案；拖拽放下才提交顺序并支持 `Esc` 取消。 |
| 等待内容、上传与异步提交 | [骨架扫光](../assets/components/progress/skeleton-swap/guide.md)、[四点弹跳](../assets/components/progress/bounce-loader/guide.md)、[门户滚动加载球](../assets/components/progress/rolling-logo-loader/guide.md)、[环形上传](../assets/components/progress/upload-circle/guide.md)、[点阵上传](../assets/components/progress/matrix-upload/guide.md)、[提交收缩环](../assets/components/buttons/submit-ring/guide.md) | 未知传输量不虚报百分比；100% 传输不等于服务端已确认成功。 |
| 结果确认与轻量提示 | [领取撒花](../assets/components/feedback/claim-burst/guide.md)、[复制上滚](../assets/components/buttons/copy-roll/guide.md)、[发送飞箭](../assets/components/buttons/send-arrow/guide.md)、[导出轻提示](../assets/components/feedback/export-action-toast/guide.md)、[面容扫描](../assets/components/feedback/face-scan/guide.md) | 取消或重挂后必须废弃迟到的旧 Promise 结果，防止误触发成功态。 |
| 数值、金额与文字呈现 | [逐位进位滚轮](../assets/components/typography/flow-counter/guide.md)、[月付年付价格切换](../assets/components/switches/price-switch/guide.md)、[弹簧数值](../assets/components/typography/animated-number/guide.md)、[字素打字机](../assets/components/typography/typewriter/guide.md)、[分段显现](../assets/components/typography/text-effect/guide.md) | 数字列统一 `tabular-nums`，读屏播报格式化终值而非中间跳变帧。 |
| 展开浮层与内容换场 | [重叠头像展开](../assets/components/lists/avatar-fan/guide.md)、[详情展收卡](../assets/components/cards/disclosure/guide.md)、[按钮展开编辑浮层](../assets/components/overlays/morphing-popover/guide.md)、[共享元素详情弹窗](../assets/components/overlays/morphing-dialog/guide.md)、[内容面板换场](../assets/components/transitions/transition-panel/guide.md) | 保留元素身份、键盘焦点陷阱与关闭后的焦点归还。 |
| 仪表盘图表与响应表格 | [仪表盘与数据可视化微动效](dashboard-motion.md) 中的 20 个图表、指标与反馈组件，以及[三端容器响应报表台](../assets/components/cards/responsive-report-shell/guide.md) | 优先用 `@container` 驱动宽/中/窄重排，不为窄侧栏绑定全局视口断点。 |

## 框架接入与原生挂载

以[点赞爆发计数](../assets/components/buttons/like-burst/guide.md)为例，提取 `like-burst` 后保留按钮、SVG 和状态播报节点。将根节点传给以下函数。假设 `total` 已包含当前用户的赞，`liked` 是布尔值，`onChange` 由宿主写入点赞状态。

```js
function mountPostLike(root, { liked, total, onChange }) {
  return mountLikeBurst(root, {
    base: total - Number(liked),
    value: liked,
    onChange
  });
}
```

| 宿主 | 挂载与销毁 |
| --- | --- |
| React | 用 `useRef` 指向根节点。在 `useEffect` 中执行 `const ui = mountPostLike(ref.current, options)`，返回 `() => ui.destroy()`。确保依赖项稳定，避免每次渲染都重启动画。 |
| Vue 3 | 在 `onMounted` 中执行 `ui = mountPostLike(el.value, options)`，在 `onBeforeUnmount` 中执行 `ui.destroy()`。 |
| Svelte | 用 `bind:this={el}` 获取节点，在 `onMount(() => { const ui = mountPostLike(el, options); return () => ui.destroy() })` 中同步返回清理函数。 |
| 原生页面 | 每个根节点各执行一次 `const ui = mountPostLike(el, options)`，换记录或移除节点前调用 `ui.destroy()`。 |

本例可用 `ui.set(confirmedLiked)` 同步外部状态或回滚失败请求，不会再次调用 `onChange`。基础计数变更时重新挂载或把计数交给宿主渲染。其他组件以各自的接口为准。让框架和挂载函数各自管理明确的节点范围，避免框架渲染覆盖脚本生成的 SVG。

要在已有设计系统中复刻，保留原控件的语义、表单事件与焦点管理。外层命中区域固定，只让内层图形运动。按源码记录起止几何、曲线、弹簧参数、交错延迟、等待和反向规则，逐项迁入现有实现。比如提交过程保持 `idle → pending → done / error`，让真实请求决定何时离开等待态。

将 `--mx-*`、`--hs-*` 等局部变量映射到文字、表面、边框、主色、焦点与结果色。完整颜色直接传，裸 HSL 通道用 `hsl()` 包装。深色主题在子树切换时，在同一子树重设映射。给分配实际宽度的父容器设置 `container-type: inline-size`，在侧栏和主栏各试一次。依赖 `cqh` 时还要核实高度参照，避免自动高度容器塌陷。

## 接入宿主交互

1. **划清唯一状态写入方**：表单已有 `submit` 时只留一个提交入口。异步按钮将真实请求传入 `run(signal, report)`，不要让表单和按钮各自提交一次。
2. **剔除演示脚手架**：居中舞台背景、演示工具栏、假定时成功（`setTimeout(resolve, ...)`）和写死样例数组只留在示例页，不带入业务代码。
3. **核实真实无障碍与焦点**：按钮保留可见名称或 `aria-label`，图标标 `aria-hidden="true"`，键盘 `Tab` / 方向键 / `Enter` / `Space` / `Esc` 完整可达，关闭浮层后焦点归还触发者。
4. **废弃过期异步结果**：按请求对象或 `AbortController` 校验回调身份；取消、切换记录或卸载时先作废旧回调再中止请求，防止迟到响应覆写新状态。
5. **实时响应系统偏好**：运行中切换 `prefers-reduced-motion: reduce` 时立即中断运动并呈现真实终态；在 `forced-colors: active` 下保持边界、焦点与读数清晰可见。

## 按交付物选实现

能用原生 CSS / WAAPI / SVG / Canvas 满足体验与性能目标时保持零依赖；若宿主已有成熟生态或面向视频/复杂图形，可按下表选型：

| 需要解决的问题 | 适用选择 | 接入核查重点 |
| --- | --- | --- |
| 两态强调、弹簧交互、矢量变形或粒子场景 | 原生 CSS 过渡 + WAAPI + 内联 SVG / Canvas | DOM 承担命中与读屏，动画优先 `transform`/`opacity`，静止停帧，按[进度与接管](motion-techniques.md)处理中断。 |
| 已有 React/Vue 布局共享与退场动画体系 | Motion（Framer Motion） | 检查列表重排后的 `key` 与焦点，避免 CSS transition 与库同时写 `transform`。 |
| 多路径与多节点复杂时间线编排 | Anime.js | 选择器限定在组件实例内，重播前停止旧时间线，卸载清理内联样式。 |
| 设计师交付的复杂矢量动效包 | Lottie Web | 核对离线资源与字体完整，按业务态控制循环，卸载销毁，减少动效选可读静帧。 |
| 大量独立图形对象的命中与画布交互 | Konva / Canvas | 交互层与静态装饰层分离，检查缩放坐标、触摸取消与键盘等价入口。 |
| 代码驱动产品演示或教学视频导出 | Remotion / Motion Canvas / Manim | 由帧号决定画面进度，锁定字体与数据。 |

## 在目标入口复验

迁移完成后，在目标项目中依次复验：常态操作、反向切换、快速连点打断、慢请求/失败/重试、指针取消、全键盘路径、窄容器与放大文字、中途切换 `prefers-reduced-motion` 与高对比度，以及多实例并排与销毁重挂。复杂整页审计交 `dev-ui-design`，端到端验收交 `dev-verify`。
