import { Button } from "@huhu/ui/controls";

// @ts-expect-error 控件内部类名由核心决定。
<Button className="module-action">保存</Button>;
// @ts-expect-error 插件只能在自己的容器上安排布局。
<Button style={{ borderRadius: 0 }}>保存</Button>;
// @ts-expect-error 只接受具名变体。
<Button variant="rounded-red">保存</Button>;
