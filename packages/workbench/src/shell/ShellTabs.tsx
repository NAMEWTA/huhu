import { IconButton, TabStrip, stripTabId } from "@huhu/ui";
import { ContentButton } from "@huhu/ui/controls";
import { ChevronDown, LayoutGrid, Plus } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import type { ModuleContribution } from "../contributions.js";
import { collectDirtyDocs } from "../state/flushers.js";
import type { UiState } from "../state/ui-store.js";

export function ShellTabs({
  ui,
  modules,
  moduleTabId,
}: {
  ui: StoreApi<UiState>;
  modules: readonly ModuleContribution[];
  moduleTabId: string;
}) {
  const active = useStore(ui, (state) => state.activeModule);
  const openTabs = useStore(ui, (state) => state.openTabs);
  const title = modules.find((module) => module.id === active)?.title;
  const moduleTabs = useMemo(
    () =>
      openTabs.flatMap((id) => {
        const module = modules.find((item) => item.id === id);
        return module
          ? [{ id, label: module.title, icon: id === "home" ? <LayoutGrid size={14} aria-hidden /> : module.icon }]
          : [];
      }),
    [openTabs, modules],
  );

  const [tabsExpanded, setTabsExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!tabsExpanded) return;
    const outside = (event: Event) => {
      if (
        event.target instanceof Element &&
        !wrapper.current?.contains(event.target) &&
        !event.target.closest("dialog,[role=menu]")
      )
        setTabsExpanded(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open],[role=menu]"))
        return;
      setTabsExpanded(false);
      toggle.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    window.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      window.removeEventListener("keydown", escape);
    };
  }, [tabsExpanded]);
  return (
    <div className="shell-title-tabs" ref={wrapper} data-tabs-expanded={tabsExpanded || undefined}>
      <ContentButton
        ref={toggle}
        data-phone-tabs=""
        aria-expanded={tabsExpanded}
        aria-label={tabsExpanded ? "收起功能标签" : "展开功能标签"}
        aria-description={title}
        onClick={() => setTabsExpanded(!tabsExpanded)}
      >
        <span title={title}>{title ?? "标签"}</span>
        <ChevronDown size={14} aria-hidden />
      </ContentButton>

      <TabStrip
        idBase={moduleTabId}
        appearance="workspace"
        testId="workbench-tabs"
        label="已打开的功能"
        tabs={moduleTabs}
        activeId={active}
        onActivate={(id) =>
          ui.getState().openModule(id, { returnFocus: () => document.getElementById(stripTabId(moduleTabId, id)) })
        }
        onClose={ui.getState().closeTabs}
        closeLabel={(tab) => `关闭${tab.label}标签`}
        closeImpact={async (tab) => {
          if (tab.id !== "notes") return;
          const dirty = await collectDirtyDocs();
          if (dirty.length)
            return `有未保存的更改：${dirty.map((doc) => doc.label).join("、")}。关闭时会尝试保存或保留草稿。`;
        }}
        leadingAction={
          <IconButton
            icon={Plus}
            label="打开功能标签"
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              ui.getState().setPaletteOpen(true);
            }}
          />
        }
      />
    </div>
  );
}
