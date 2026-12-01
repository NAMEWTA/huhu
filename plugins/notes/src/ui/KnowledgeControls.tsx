import type { KnowledgeReadItem } from "@huhu/contracts";
import { Badge, ChoiceSegmented, Popover, type BadgeTone } from "@huhu/ui";
import { ChevronDown, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export const memoryTypes = { fact: "事实", decision: "决定", preference: "偏好", experience: "经验", reference: "参考" } as const;
export const memoryStates = { active: "已接纳", candidate: "待审核", deleted: "已遗忘", retracted: "已撤回", superseded: "已更正", disputed: "争议" } as const;
const typeTones: Record<keyof typeof memoryTypes, BadgeTone> = { fact: "blue", decision: "success", preference: "violet", experience: "warning", reference: "neutral" };
const stateTones: Record<keyof typeof memoryStates, BadgeTone> = { active: "success", candidate: "warning", deleted: "danger", retracted: "danger", superseded: "neutral", disputed: "warning" };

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
}: {
  label: string;
  value: T;
  onChange(value: T): void;
  tabs: readonly { id: T; label: string; icon?: LucideIcon; count?: number | undefined; emphasis?: boolean }[];
}) {
  return (
    <div className="knowledge-tabs-scroll">
      <ChoiceSegmented
        className="knowledge-tabs"
        label={label}
        value={value}
        onChange={(id) => onChange(id as T)}
        items={tabs.map(({ count, emphasis, ...tab }) => ({
          ...tab,
          label: (
            <>
              {tab.label}
              {count ? (
                <span className="knowledge-tab-count" data-emphasis={emphasis || undefined}>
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

export function KnowledgeFilter({ label, active, icon: Icon, children }: { label: string; active?: boolean; icon: LucideIcon; children: ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger type="button" className="hu-btn knowledge-filter" data-active={active || undefined}>
        <Icon size={14} aria-hidden />
        {label}
        <ChevronDown size={12} aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="knowledge-filter-content" sideOffset={4} align="start" collisionPadding={12} aria-label={label}>
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
