import { Button, Disclosure } from "@huhu/ui/controls";
import { AutomationPlanLink, type useCapability, type ModuleProps } from "@huhu/workbench";
import { SourcePlanFields, type AutomationPlanDetail } from "@huhu/workbench/automation-plan-fields";
import type { Ref } from "react";

export type SyncState = {
  available: boolean;
  accounts: {
    accountId: string;
    phase: "idle" | "refreshing" | "ready" | "retrying";
    at: string | null;
    plan: AutomationPlanDetail;
    minutes: number;
  }[];
};
const phases = { idle: "等待刷新", refreshing: "正在刷新", ready: "刷新完成", retrying: "等待重试" };

export function MailSyncSettings({
  readOnly,
  accountNames,
  settings,
  onNavigate,
  openInitially,
  triggerRef,
  selectedAccount,
}: {
  readOnly: boolean;
  accountNames: ReadonlyMap<string, string>;
  settings: ReturnType<typeof useCapability<SyncState>>;
  onNavigate: ModuleProps["onNavigate"];
  openInitially?: boolean;
  triggerRef?: Ref<HTMLButtonElement>;
  selectedAccount?: string | undefined;
}) {
  return (
    <Disclosure label="邮件同步设置" defaultOpen={!!openInitially} {...(triggerRef && { triggerRef })}>
      {settings.error && (
        <p role="alert">
          {settings.error.message} <Button onClick={() => void settings.refetch()}>重新读取</Button>
        </p>
      )}
      {settings.isPending && <p role="status">正在读取同步计划…</p>}
      {settings.data && !settings.data.available && <p>周期计划服务暂不可用。</p>}
      {settings.data?.available && !settings.data.accounts.length && <p>暂无账户同步计划。</p>}
      {selectedAccount && settings.data && !settings.data.accounts.some((a) => a.accountId === selectedAccount) && (
        <p role="status">原账户计划已不可用。</p>
      )}
      {settings.data?.accounts.map(({ accountId, plan, phase, minutes }) => (
        <section key={accountId} data-plan-id={plan.planId}>
          <Disclosure
            defaultOpen={selectedAccount === accountId}
            label={(accountNames.get(accountId) ?? "邮箱账户") + " · 每 " + minutes + " 分钟 · " + phases[phase]}
          >
            <p>{plan.intent === "paused" ? "已暂停" : plan.scheduleSummary}</p>
            <SourcePlanFields planId={plan.planId} writable={!readOnly} changed={settings.refetch} />
            <AutomationPlanLink planId={plan.planId} onNavigate={onNavigate} />
          </Disclosure>
        </section>
      ))}
    </Disclosure>
  );
}
