import { PageLayout } from "@huhu/ui";
import { createContext, useContext, type ComponentProps, type ReactNode } from "react";
import type { RecordFilters } from "../shared/entries.js";

export interface LedgerNavigation {
  month: string | undefined;
  selectMonth(month: string | undefined): void;
  filters: RecordFilters | undefined;
  showRecords(filters: RecordFilters, recordId?: string): void;
  back: ReactNode;
  entry: ReactNode;
  saved(id: string, date: string, edited: boolean): void;
}

export const LedgerNavigationContext = createContext<LedgerNavigation | null>(null);

export const LedgerHeader = createContext<{ controls: ReactNode; status: ReactNode } | null>(null);

export function LedgerLayout({ label, children, empty, ...props }: Omit<ComponentProps<typeof PageLayout>, "metadata" | "headerControls"> & { label?: string }) {
  const header = useContext(LedgerHeader);
  const navigation = useContext(LedgerNavigationContext);
  return (
    <section className="ledger-content" aria-label={label ?? props.title}>
      <PageLayout
        {...props}
        headerControls={header?.controls}
        toolbarStart={
          navigation?.back ? (
            <>
              {navigation.back}
              {props.toolbarStart}
            </>
          ) : (
            props.toolbarStart
          )
        }
        actions={
          navigation?.entry ? (
            <>
              {props.actions}
              {navigation.entry}
            </>
          ) : (
            props.actions
          )
        }
        empty={
          empty ? (
            <div className="hu-stack">
              {header?.status}
              {empty}
            </div>
          ) : undefined
        }
      >
        <div className="hu-stack">
          {header?.status}
          {children}
        </div>
      </PageLayout>
    </section>
  );
}
