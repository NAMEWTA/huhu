export const DOMAIN_AUTOMATION_ACTIONS = {
  git: "versioning.sync.run",
  knowledge: "notes.knowledge.run",
  wiki: "notes.wiki.compile",
  recurring: "ledger.recurring.generate",
  forward: "ssh.forward.recover",
  monitor: "ssh.monitor.sample",
  homecliObserve: "homecli.observe.status",
  taskObserve: "tasks.observe.activity",
  reminder: "automations.reminder.notify",
  prompt: "automations.agent.prompt",
  terminal: "automations.terminal.run",
  focus: "automations.focus.settle",
} as const;

export interface AutomationPromptInput {
  prompt: string;
  provider: "claude" | "codex" | "pi" | "agy";
  model?: string | undefined;
  effort?: string | undefined;
  fast?: boolean | undefined;
}

export interface AutomationPromptSessions {
  hasSpace(spaceId: string): boolean;
  hasProvider(provider: string): boolean;
  launch(spaceId: string, input: AutomationPromptInput, operationRef: string, signal: AbortSignal): Promise<void>;
  inspect(
    operationRef: string,
    signal: AbortSignal,
  ): Promise<import("./automation-plan-model.js").AutomationInspectResult>;
}

export type ActivityObservationStatus =
  | "open"
  | "not_started"
  | "running"
  | "waiting_input"
  | "completed"
  | "succeeded"
  | "failed"
  | "unknown";
export type ActivityObservationSource = {
  kind: string;
  owns(id: string): boolean | Promise<boolean>;
  read(id: string, condition: string, signal: AbortSignal): Promise<ActivityObservationStatus>;
};
export interface ActivityObservationRegistration {
  register(host: import("./automation-plan-model.js").AutomationPlanHost, source: ActivityObservationSource): void;
}
