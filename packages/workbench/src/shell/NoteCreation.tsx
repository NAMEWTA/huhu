import { noteTemplates, noteNamePrefix, type NoteTemplate } from "@huhu/contracts";
import { Select } from "@huhu/ui";
import { useState } from "react";
import { useCapability } from "../engine-client/react.js";
import { useWorkbenchTimeZone } from "../settings/WorkbenchTimeZone.js";

const labels: Record<NoteTemplate, string> = {
  blank: "空白",
  "quick-note": "速记收集",
  meeting: "会议纪要",
  project: "项目计划",
  daily: "每日笔记",
};

/** A late settings response may refine the default, never text the user already entered. */
export function useNewNoteName() {
  const { lastKnownZone } = useWorkbenchTimeZone();
  const [opened] = useState(() => new Date());
  const [name, setName] = useState<string>();
  return [name ?? noteNamePrefix(opened, lastKnownZone), setName] as const;
}

export function NoteTemplateSelect({
  id,
  value,
  disabled,
  onChange,
}: {
  id: string;
  value: string;
  disabled: boolean;
  onChange(template: string): void;
}) {
  const templates = useCapability<string[]>("notes.templates.list");
  return (
    <Select disabled={disabled} name="template" id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      {noteTemplates.map((key) => (
        <option key={key} value={key}>
          {labels[key]}
        </option>
      ))}
      {templates.data?.map((path) => (
        <option key={path} value={path}>
          {path}
        </option>
      ))}
    </Select>
  );
}
