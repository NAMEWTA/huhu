import * as UI from "@huhu/ui";
import { Button, CompletionButton, ContentButton, RoundSubmitButton } from "@huhu/ui/controls";
import { SwipeActionRow } from "@huhu/ui/swipe-row";
import { ArrowUp } from "lucide-react";

// @ts-expect-error 控件内部类名由核心决定。
<Button className="module-action">保存</Button>;
// @ts-expect-error 插件只能在自己的容器上安排布局。
<Button style={{ borderRadius: 0 }}>保存</Button>;
// @ts-expect-error 只接受具名变体。
<Button variant="rounded-red">保存</Button>;

// @ts-expect-error 内容布局和外观由具名角色决定。
<ContentButton variant="row" className="module-row">
  标题
</ContentButton>;
// @ts-expect-error 内容动作不接受任意内联样式。
<ContentButton variant="chip" style={{ color: "red" }}>
  分类
</ContentButton>;
// @ts-expect-error 只接受核心登记的角色。
<ContentButton variant="module-row">标题</ContentButton>;
// @ts-expect-error 完成轮廓不接受插件 CSS 类。
<CompletionButton label="完成" state="available" className="module-complete" />;
// @ts-expect-error 完成控件不接受任意尺寸或颜色声明。
<CompletionButton label="完成" state="waiting" style={{ inlineSize: 18 }} />;
// @ts-expect-error 圆形提交仅接受具名直径参数。
<RoundSubmitButton label="提交" icon={ArrowUp} style={{ borderRadius: 0 }} />;
// @ts-expect-error 圆形提交的外观不接受插件 CSS 类。
<RoundSubmitButton label="提交" icon={ArrowUp} className="module-submit" />;
// @ts-expect-error 直径为数值像素。
<RoundSubmitButton label="提交" icon={ArrowUp} diameter="32px" />;

<ContentButton variant="disclosure" tone="warning" aria-expanded={false} data-testid="fold">
  提醒
</ContentButton>;
<CompletionButton label="等待中" state="waiting" aria-disabled data-testid="complete" />;
<RoundSubmitButton label="提交" icon={ArrowUp} diameter={32} disabled />;

// @ts-expect-error 列表选项必须有可被 aria-activedescendant 引用的 ID。
<ContentButton variant="option" aria-selected={false}>
  结果
</ContentButton>;
// @ts-expect-error 活跃选项必须公布其选择状态。
<ContentButton variant="option" id="result">
  结果
</ContentButton>;
<ContentButton variant="option" id="result" aria-selected={false} onClick={() => undefined}>
  结果
</ContentButton>;

// @ts-expect-error 根入口不能转出底层浮层。
void UI.Popover;
// @ts-expect-error 根入口与控件入口共用窄接口。
<UI.Button className="private-row">名称</UI.Button>;
// @ts-expect-error 展开属性也不能重设按钮外观。
<UI.Button {...{ style: { color: "red" }, type: "button" as const }}>选择</UI.Button>;
// @ts-expect-error 图标只能按用途选择样式。
<UI.IconButton icon={ArrowUp} label="排序" iconClassName="private-icon" />;
// @ts-expect-error 选择框不透传外观。
<UI.Select style={{ outline: "none" }} />;
// @ts-expect-error 内联录入框不能重设焦点。
<UI.EntryInput className="private-entry" />;
<UI.AdjustableSeparator
  label="宽度"
  controls="pane"
  min={10}
  max={100}
  value={40}
  step={10}
  edge="start"
  onChange={() => undefined}
  onReset={() => undefined}
  // @ts-expect-error 共享分隔条只接受具名变体和业务数据。
  style={{ color: "red" }}
/>;
// @ts-expect-error 滑动行仅从具名子入口导出，根入口不应加载手势层。
void UI.SwipeActionRow;
<SwipeActionRow label="记录" onDelete={() => undefined}>
  内容
</SwipeActionRow>;
// @ts-expect-error 专用入口的滑动行也不能透传私有类。
<SwipeActionRow className="private-row" label="记录" onDelete={() => undefined}>
  内容
</SwipeActionRow>;
// @ts-expect-error 浮层外观由核心绘制。
<UI.AnchoredPopover open anchor={null} onOpenChange={() => undefined} style={{ background: "red" }} />;
// @ts-expect-error 禁止菜单调用方传入自有类名。
<UI.ContextMenu open anchor={null} onOpenChange={() => undefined} className="private-menu" />;
<UI.Button layout="choice" aria-pressed type="button" form="edit" data-testid="choose">
  选择
</UI.Button>;
