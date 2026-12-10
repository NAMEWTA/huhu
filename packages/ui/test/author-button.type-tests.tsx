import { Button, CompletionButton, ContentButton, RoundSubmitButton } from "@huhu/ui/controls";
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
