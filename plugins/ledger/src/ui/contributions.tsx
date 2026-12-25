import type { ModuleContribution } from "@huhu/workbench";
import { Wallet } from "lucide-react";
import type { ComponentProps, ComponentType } from "react";
import { ledgerSections, type QuickEntry } from "./ledger-navigation.js";
import { useRecordDeletion } from "./record-deletion.js";

export function createLedgerContributions(
  openRecords: () => void,
  LedgerModule: ComponentType<ComponentProps<typeof import("./index.js").LedgerModule>>,
) {
  let requested = false;
  const listeners = new Set<() => void>();
  const quick: QuickEntry = {
    get: () => requested,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set: (value) => {
      if (requested === value) return;
      requested = value;
      for (const listener of listeners) listener();
    },
  };
  const module: ModuleContribution = {
    id: "ledger",
    plugin: "ledger",
    title: "账本",
    group: "primary",
    order: 55,
    icon: <Wallet size={18} aria-hidden />,
    badge: function usePendingReceipt() {
      return useRecordDeletion().reviewPhase ? 1 : null;
    },
    component: (props) => <LedgerModule {...props} quick={quick} />,
    nav: "shell",
    sections: ledgerSections,
  };
  return {
    discardPending: () => quick.set(false),
    modules: [module],
    commands: [
      {
        id: "ledger.record",
        plugin: "ledger",
        title: "记一笔",
        run: () => {
          quick.set(true);
          openRecords();
        },
      },
    ],
  };
}
