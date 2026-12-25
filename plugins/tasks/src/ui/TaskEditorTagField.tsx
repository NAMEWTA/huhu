import { Field, IconButton } from "@huhu/ui";
import { X } from "lucide-react";
import type { RefObject } from "react";
import { t } from "./i18n.js";

/** The form retains the pending value and revision; this field alone owns IME and chip interaction. */
export function TaskEditorTagField({
  id,
  editing,
  tags,
  input,
  composing,
  onTags,
  onInput,
  onAdd,
}: {
  id: string;
  editing: boolean;
  tags: readonly string[];
  input: string;
  composing: RefObject<boolean>;
  onTags(tags: string[]): void;
  onInput(value: string): void;
  onAdd(value: string): void;
}) {
  return (
    <Field label={t.editor.tags} htmlFor={id} layout={editing ? "inline" : undefined}>
      <div className="tasks-tag-field" data-testid="task-tags">
        {tags.map((tag) => (
          <span key={tag} className="tasks-tag">
            {tag}
            <IconButton
              icon={X}
              controlSize="micro"
              label={t.editor.removeTag(tag)}
              onClick={() => onTags(tags.filter((x) => x !== tag))}
            />
          </span>
        ))}
        <input
          id={id}
          data-control-size="compact"
          value={input}
          placeholder={t.editor.tagPlaceholder}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={() => {
            composing.current = false;
          }}
          onChange={(e) => {
            const next = e.target.value;
            if (!composing.current && /[,，]$/.test(next)) onAdd(next.slice(0, -1));
            else onInput(next);
          }}
          onKeyDown={(e) => {
            if (composing.current || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
            if (e.key === "Enter" && (!editing || input.trim())) {
              e.preventDefault();
              if (input.trim()) onAdd(input);
            } else if (e.key === "Backspace" && input === "" && tags.length > 0) onTags(tags.slice(0, -1));
          }}
          onBlur={() => {
            if (!composing.current && input.trim()) onAdd(input);
          }}
        />
      </div>
    </Field>
  );
}
