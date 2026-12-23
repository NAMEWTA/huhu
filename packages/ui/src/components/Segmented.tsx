import type { LucideIcon } from "lucide-react";
import { ChoiceSegmented } from "./controls.js";

export interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string; icon?: LucideIcon }[];
  onChange(v: T): void;
  testId?: string;
  appearance?: "navigation" | "stretch";
}

/** 分段控件：原型的 ChoiceSegmented（滑动指示条 + Radix 漫游焦点）的类型化封装，选项用 value 而不是 id。 */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  testId,
  appearance,
}: SegmentedProps<T>) {
  const control = (
    <ChoiceSegmented
      label={label}
      {...(appearance && { appearance })}
      value={value}
      items={options.map((o) => ({ id: o.value, label: o.label, ...(o.icon ? { icon: o.icon } : {}) }))}
      onChange={(id) => onChange(id as T)}
    />
  );
  return testId ? (
    <span data-testid={testId} style={{ display: "contents" }}>
      {control}
    </span>
  ) : (
    control
  );
}
