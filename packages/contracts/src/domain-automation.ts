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
