import { PageLayout } from "@huhu/ui";
import { createContext, useContext, type ComponentProps, type ReactNode } from "react";

export const LedgerHeader = createContext<{ controls: ReactNode; status: ReactNode } | null>(null);

export function LedgerLayout({ label, children, empty, ...props }: Omit<ComponentProps<typeof PageLayout>, "metadata" | "headerControls"> & { label?: string }) {
  const header = useContext(LedgerHeader);
  return (
    <section className="ledger-content" aria-label={label ?? props.title}>
      <PageLayout
        {...props}
        headerControls={header?.controls}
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
