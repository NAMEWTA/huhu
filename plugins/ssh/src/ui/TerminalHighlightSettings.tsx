import { useRef, useState } from "react";
import {
  DialogPresence,
  Select,
  SettingsRow,
  Button,
  Dialog,
  SortableControls,
  SortableList,
  validTerminalPattern,
} from "@huhu/ui";
import { SwipeActionRow } from "@huhu/ui/swipe-row";
import { randomUuidV4 } from "@huhu/workbench";
import { maxHighlightRules, type DevicePreferences } from "./device-preferences.js";

type Rules = DevicePreferences["terminalHighlightRules"];

const ruleName = (rule: Rules[number], index: number) => rule.pattern.trim() || `规则 ${index + 1}`;

export function TerminalHighlightSettings({
  label,
  rules,
  change,
}: {
  label: string;
  rules: Rules;
  change(next: Rules): void;
}) {
  const [deleting, setDeleting] = useState<{ id: string; name: string }>();
  const [exit, setExit] = useState<{ row: Rules[number]; index: number }>();
  const cancel = useRef<HTMLButtonElement>(null);
  const invoker = useRef<HTMLElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const rows = [...rules];
  if (exit) rows.splice(exit.index, 0, exit.row);

  function patch(id: string, next: Partial<Rules[number]>) {
    change(rules.map((rule) => (rule.id === id ? { ...rule, ...next } : rule)));
  }

  function remove() {
    const index = rules.findIndex(({ id }) => id === deleting?.id);
    const row = rules[index];
    if (row) {
      setExit({ row, index });
      change(rules.filter(({ id }) => id !== row.id));
    }
    setDeleting(undefined);
  }

  return (
    <fieldset className="hu-stack">
      <legend>{label}</legend>
      <SortableList
        as="div"
        aria-label={label}
        className="hu-stack"
        items={rows}
        getId={(rule) => rule.id}
        getLabel={(rule) => ruleName(rule, rows.indexOf(rule))}
        disabled={Boolean(exit)}
        onReorder={(ids) => change(ids.map((id) => rules.find((rule) => rule.id === id)!))}
        renderItem={(rule, controls) => {
          const index = rows.indexOf(rule);
          const name = ruleName(rule, index);
          const error = rule.pattern !== "" && !validTerminalPattern(rule);
          const errorId = `ssh-highlight-${rule.id}-error`;
          return (
            <SwipeActionRow
              moreAction="delete"
              label={name}
              disabled={Boolean(exit)}
              collapsing={exit?.row.id === rule.id}
              onCollapsed={() => {
                setExit(undefined);
                addButton.current?.focus();
              }}
              onDelete={(trigger) => {
                invoker.current = trigger;
                setDeleting({ id: rule.id, name });
              }}
            >
              <fieldset className="hu-stack" disabled={exit?.row.id === rule.id}>
                <legend>规则 {index + 1}</legend>
                <SettingsRow label title="启用">
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={(event) => patch(rule.id, { enabled: event.currentTarget.checked })}
                  />
                </SettingsRow>
                <SettingsRow label title="匹配方式">
                  <Select
                    value={rule.mode}
                    onChange={(event) =>
                      patch(rule.id, { mode: event.currentTarget.value === "regex" ? "regex" : "literal" })
                    }
                  >
                    <option value="literal">字面文本</option>
                    <option value="regex">正则表达式</option>
                  </Select>
                </SettingsRow>
                <SettingsRow label title="规则内容">
                  <textarea
                    required
                    rows={2}
                    maxLength={160}
                    value={rule.pattern}
                    aria-invalid={error || undefined}
                    aria-describedby={error ? errorId : undefined}
                    onChange={(event) => patch(rule.id, { pattern: event.currentTarget.value })}
                  />
                </SettingsRow>
                {error && <p id={errorId}>请输入有效的匹配内容。</p>}
                <SortableControls controls={controls} label={name} />
              </fieldset>
            </SwipeActionRow>
          );
        }}
      />
      <DialogPresence>
        {(presentation) =>
          deleting && (
            <Dialog
              {...presentation}
              title={`删除高亮规则「${deleting.name}」？`}
              initialFocusRef={cancel}
              returnFocusRef={invoker}
              onClose={() => setDeleting(undefined)}
              actions={
                <>
                  <Button ref={cancel} type="button" onClick={() => setDeleting(undefined)}>
                    取消
                  </Button>
                  <Button type="button" variant="danger" onClick={remove}>
                    删除高亮规则
                  </Button>
                </>
              }
            >
              <p>确认后会从当前设置草稿移除该规则。点击页面的保存按钮后生效。</p>
            </Dialog>
          )
        }
      </DialogPresence>
      <div>
        <Button
          ref={addButton}
          type="button"
          disabled={rules.length >= maxHighlightRules}
          onClick={() => change([...rules, { id: randomUuidV4(), pattern: "", mode: "literal", enabled: true }])}
        >
          添加高亮规则
        </Button>
      </div>
    </fieldset>
  );
}
