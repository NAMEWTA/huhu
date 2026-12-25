import { ContentButton } from "@huhu/ui/controls";
import { AdjustableSeparator, APPEARANCE_CHANGED, CrossfadeSwitch } from "@huhu/ui";
import { Fragment, useLayoutEffect, useState, type Ref, type RefObject } from "react";
import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import type { ModuleContribution } from "../contributions.js";
import { SIDEBAR_DEFAULT, SIDEBAR_MAX, SIDEBAR_MIN, type UiState } from "../state/ui-store.js";

export type NavSection = NonNullable<ModuleContribution["sections"]>[number];

export function SectionNavigation({
  navRef,
  label,
  moduleId,
  sections,
  current,
  currentRef,
  onSelect,
}: {
  navRef?: Ref<HTMLElement>;
  label: string;
  moduleId: string;
  sections: readonly NavSection[];
  current: string;
  currentRef?: RefObject<HTMLButtonElement | null>;
  onSelect(id: string): void;
}) {
  return (
    <nav ref={navRef} className="shell-section-nav" aria-label={label}>
      {sections.map((section, i) => (
        <Fragment key={section.id}>
          {section.group && section.group !== sections[i - 1]?.group ? (
            <div className="shell-section-nav-group">{section.group}</div>
          ) : null}
          <ContentButton
            ref={section.id === current ? currentRef : undefined}
            variant="navigation"
            data-control-hit-box=""
            data-press
            title={section.label}
            data-testid={`${moduleId}-nav-${section.id}`}
            aria-current={section.id === current ? "page" : undefined}
            onClick={() => onSelect(section.id)}
          >
            <span className="shell-nav-icon" aria-hidden>
              {section.icon}
            </span>
            <span className="shell-nav-label">{section.label}</span>
          </ContentButton>
        </Fragment>
      ))}
    </nav>
  );
}

export function ModuleSidebar({
  active,
  ui,
  hidden,
  sidebarId,
  restoreSectionFocus,
  sectionNavLabel,
  sections,
  section,
  setSection,
}: {
  active: ModuleContribution;
  ui: StoreApi<UiState>;
  hidden: boolean;
  sidebarId: string;
  restoreSectionFocus: (element: HTMLElement | null) => void | (() => void);
  sectionNavLabel: string;
  sections: readonly NavSection[];
  section: string;
  setSection: (id: string) => void;
}) {
  const [preview, setSidebarPreview] = useState<number | null>(null);
  const width = useStore(ui, (state) => state.sidebarWidth);
  const follow = useStore(ui, (state) => state.followAppearance);
  const readWidth = () =>
    Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sidebar-w")) || SIDEBAR_DEFAULT;
  const [themeWidth, setThemeWidth] = useState(readWidth);
  useLayoutEffect(() => {
    const sync = () => setThemeWidth(readWidth());
    sync();
    window.addEventListener(APPEARANCE_CHANGED, sync);
    return () => window.removeEventListener(APPEARANCE_CHANGED, sync);
  }, []);
  const sidebarWidth = preview ?? (follow ? themeWidth : width);
  useLayoutEffect(() => {
    if (hidden) setSidebarPreview(null);
  }, [hidden]);
  return (
    <>
      <CrossfadeSwitch
        className="shell-sidebar-surface"
        mode="instant"
        style={{
          width: hidden ? 0 : sidebarWidth,
        }}
        activeKey={hidden ? null : active.id}
        panes={
          hidden
            ? []
            : [
                {
                  key: active.id,
                  node: (
                    <aside
                      id={`${sidebarId}-${active.id}`}
                      className="hu-primary-nav"
                      aria-label="模块侧栏"
                      data-region="sidebar"
                      style={{
                        width: sidebarWidth,
                      }}
                    >
                      <div className="hu-nav-heading">
                        <strong>{active.title}</strong>
                      </div>
                      <SectionNavigation
                        navRef={restoreSectionFocus}
                        label={sectionNavLabel}
                        moduleId={active.id}
                        sections={sections}
                        current={section}
                        onSelect={setSection}
                      />
                    </aside>
                  ),
                },
              ]
        }
      />
      {!hidden ? (
        <AdjustableSeparator
          ref={restoreSectionFocus}
          key={active.id}
          variant="divider"
          label="调整导航栏宽度"
          controls={`${sidebarId}-${active.id}`}
          value={sidebarWidth}
          min={SIDEBAR_MIN}
          max={SIDEBAR_MAX}
          step={12}
          edge="start"
          onPreviewChange={setSidebarPreview}
          onChange={ui.getState().setSidebarWidth}
          onReset={ui.getState().resetSidebarWidth}
        />
      ) : null}
    </>
  );
}
