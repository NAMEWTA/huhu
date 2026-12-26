import { type ActionDescriptor } from "@huhu/contracts";
import { AnchoredPopover, Button, Field, Select } from "@huhu/ui";
import { useState } from "react";
import { planSourceName } from "../shared/plan-directory.js";
import { stateLabel } from "./plan-directory-model.js";

export type Filters = { managementKind: string; actionId: string; sourcePlugin: string; state: string; query: string };
export const empty: Filters = { managementKind: "", actionId: "", sourcePlugin: "", state: "", query: "" };
export function PlanFilterDialog({
  initial,
  actions,
  sources,
  labelId,
  anchor,
  open,
  close,
  closed,
  apply,
}: {
  initial: Filters;
  actions: readonly ActionDescriptor[];
  sources: string[];
  labelId: string;
  anchor: HTMLElement | null;
  open: boolean;
  close(): void;
  closed(): void;
  apply(values: Partial<Filters>): Promise<boolean>;
}) {
  const [draft, setDraft] = useState(initial);
  const fields = [
    {
      key: "managementKind",
      label: "管理方式",
      entries: [
        ["builtin", "内置"],
        ["user", "用户创建"],
      ],
    },
    {
      key: "sourcePlugin",
      label: "来源",
      entries: sources.map((id) => [id, planSourceName(id)]),
    },
    { key: "actionId", label: "动作", entries: actions.map(({ actionId, title }) => [actionId, title]) },
    { key: "state", label: "状态", entries: Object.entries(stateLabel) },
  ] as const;
  const applyDraft = async (values: Filters) => {
    const { query: _query, ...filters } = values;
    if (open && (await apply(filters))) close();
  };
  return (
    <AnchoredPopover
      anchor={anchor}
      open={open}
      onOpenChange={(next) => !next && close()}
      onClosed={closed}
      align="end"
      autoFocus
      role="dialog"
      aria-label="筛选计划"
      variant="panel"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void applyDraft(draft);
        }}
      >
        <div className="hu-form-body">
          {fields.map(({ key, label, entries }) => (
            <Field key={key} label={label} htmlFor={labelId + key}>
              <Select
                id={labelId + key}
                value={draft[key]}
                onChange={(event) => setDraft({ ...draft, [key]: event.currentTarget.value })}
              >
                <option value="">全部</option>
                {entries.map(([id, name]) => (
                  <option value={id} key={id}>
                    {name}
                  </option>
                ))}
              </Select>
            </Field>
          ))}
        </div>
        <div className="automations-filter-actions" data-control-toolbar>
          <Button variant="ghost" onClick={() => void applyDraft(empty)}>
            清除筛选
          </Button>
          <Button type="submit" variant="primary">
            应用筛选
          </Button>
        </div>
      </form>
    </AnchoredPopover>
  );
}
