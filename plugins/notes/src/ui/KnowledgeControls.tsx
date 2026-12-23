import type { KnowledgeReadItem } from "@huhu/contracts";
import { Badge, Button, ChoiceSegmented, FormDialog, type BadgeTone } from "@huhu/ui";
import { ChevronDown, type LucideIcon } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const memoryTypes = {
  fact: "事实",
  decision: "决定",
  preference: "偏好",
  experience: "经验",
  reference: "参考",
} as const;
export const memoryStates = {
  active: "已接纳",
  candidate: "待审核",
  deleted: "已遗忘",
  retracted: "已撤回",
  superseded: "已更正",
  disputed: "争议",
} as const;
const typeTones: Record<keyof typeof memoryTypes, BadgeTone> = {
  fact: "blue",
  decision: "success",
  preference: "violet",
  experience: "warning",
  reference: "neutral",
};
const stateTones: Record<keyof typeof memoryStates, BadgeTone> = {
  active: "success",
  candidate: "warning",
  deleted: "danger",
  retracted: "danger",
  superseded: "neutral",
  disputed: "warning",
};

/** Below this pane width (43rem) a memory or skill detail is pushed over its list instead of sitting beside it. */
export const DETAIL_BREAKPOINT = 688;
/** The list keeps 61% of a wide pane, and the detail never gets narrower than 20rem. */
export const DETAIL_MASTER_WIDTH = "min(61%, calc(100% - 20rem))";

export function memoryStatus(item: KnowledgeReadItem) {
  return item.trust.status === "active" && item.trust.epistemic === "disputed" ? "disputed" : item.trust.status;
}

export function MemoryTypeBadge({ item }: { item: KnowledgeReadItem }) {
  return item.memoryType ? <Badge tone={typeTones[item.memoryType]}>{memoryTypes[item.memoryType]}</Badge> : "—";
}

export function MemoryStateBadge({ item }: { item: KnowledgeReadItem }) {
  const state = memoryStatus(item);
  return <Badge tone={stateTones[state]}>{memoryStates[state]}</Badge>;
}

export function KnowledgeTabs<T extends string>({
  label,
  value,
  onChange,
  tabs,
  appearance,
}: {
  appearance?: "underline";
  label: string;
  value: T;
  onChange(value: T): void;
  tabs: readonly { id: T; label: string; icon?: LucideIcon; count?: number | string | undefined; emphasis?: boolean }[];
}) {
  return (
    <div className="notes-kn-tabs-scroll">
      <ChoiceSegmented
        label={label}
        {...(appearance && { appearance })}
        value={value}
        onChange={(id) => onChange(id as T)}
        items={tabs.map(({ count, emphasis, ...tab }) => ({
          ...tab,
          label: (
            <>
              {tab.label}
              {count ? (
                <span className="notes-kn-tab-count" data-emphasis={emphasis || undefined}>
                  {count}
                </span>
              ) : null}
            </>
          ),
        }))}
      />
    </div>
  );
}

/**
 * A filter button that opens the shared centred dialog. Edits live in a draft; only "应用" hands them to the caller,
 * so cancel, Esc and the close button leave the applied filter untouched.
 */
export function KnowledgeFilter<T extends object>({
  label,
  active,
  icon: Icon,
  value,
  onApply,
  children,
}: {
  label: string;
  active?: boolean;
  icon: LucideIcon;
  value: T;
  onApply(next: T): void;
  children(draft: T, patch: (next: Partial<T>) => void): ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button
        ref={trigger}
        controlSize="compact"
        icon={Icon}
        aria-haspopup="dialog"
        aria-pressed={active ?? false}
        onClick={() => {
          setDraft(value);
          setOpen(true);
        }}
      >
        {label}
        <ChevronDown size={12} aria-hidden />
      </Button>
      {/* Portalled so the dialog's own form is never nested in the search form it was opened from. */}
      {createPortal(
        <FormDialog
          open={open}
          title={label}
          ariaLabel={`筛选：${label}`}
          returnFocusRef={trigger}
          onClose={() => setOpen(false)}
          main={
            <div className="notes-kn-stack">
              {children(draft, (next) => setDraft((current) => ({ ...current, ...next })))}
            </div>
          }
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onApply(draft);
            setOpen(false);
          }}
          actions={(formId) => (
            <>
              <Button onClick={() => setOpen(false)}>取消</Button>
              <Button variant="primary" type="submit" form={formId}>
                应用
              </Button>
            </>
          )}
        />,
        document.body,
      )}
    </>
  );
}
