import { Cron } from "croner";
import { intervalMinutes, missedRun, nextIntervalAt } from "../shared/cron.js";

export interface ScheduledRule {
  id: string;
  enabled: boolean;
  cron: string;
  zone: string;
  missedRunGraceMinutes: number;
  version?: string;
  /** 规则最近一次被编辑 / 启停的时间：只补这之后错过的激活（改了时间或刚启用，不能立刻补跑改动之前的“错过”）。 */
  updatedAt?: string;
}

export interface SchedulerDeps {
  /** 激活回调：`scheduledFor` 为计划时间。 */
  activate(ruleId: string, scheduledFor: Date, trigger: "schedule", isCurrent: () => boolean): Promise<void> | void;
  /** 规则上一次已激活的计划时间（来自 activations 记录）。 */
  lastActivatedFor(ruleId: string): Date | null;
  now(): Date;
}

type ScheduledJob = { rule: ScheduledRule; stop(): void };

/** 每条启用规则一个作业，同一规则的实时触发和补跑共用并发保护。 */
export class Scheduler {
  private jobs = new Map<string, ScheduledJob>();
  private running = new Set<string>();

  constructor(private readonly d: SchedulerDeps) {}

  /** 仅替换发生变化的作业，新安装的作业按宽限补激活最近一次。 */
  sync(rules: ScheduledRule[], zoneChangedAt?: string): void {
    const enabled = new Map(rules.filter((rule) => rule.enabled).map((rule) => [rule.id, rule]));
    for (const [id, job] of this.jobs) {
      const rule = enabled.get(id);
      if (
        rule &&
        rule.cron === job.rule.cron &&
        (rule.zone === job.rule.zone || intervalMinutes(rule.cron) !== null) &&
        rule.version === job.rule.version &&
        rule.updatedAt === job.rule.updatedAt &&
        rule.missedRunGraceMinutes === job.rule.missedRunGraceMinutes
      ) {
        enabled.delete(id);
        continue;
      }
      job.stop();
      this.jobs.delete(id);
    }
    const now = this.d.now();
    for (const r of enabled.values()) {
      const last = this.d.lastActivatedFor(r.id);
      const edited = r.updatedAt ? Date.parse(r.updatedAt) : -Infinity;
      const changed = zoneChangedAt && intervalMinutes(r.cron) === null ? Date.parse(zoneChangedAt) : -Infinity;
      const baseline = last && new Date(Math.max(last.getTime(), Number.isNaN(edited) ? -Infinity : edited, changed));
      const missed = missedRun(r.cron, r.zone, baseline, now, r.missedRunGraceMinutes);
      const job = this.install(r);
      this.jobs.set(r.id, job);
      if (missed) void this.activate(r.id, missed, () => this.jobs.get(r.id) === job);
    }
  }

  private install(rule: ScheduledRule): ScheduledJob {
    const minutes = intervalMinutes(rule.cron);
    const current = () => this.jobs.get(rule.id) === job;
    let stop: () => void;
    if (minutes === null) {
      const cron = new Cron(rule.cron, { timezone: rule.zone, protect: true }, (self) => {
        const at = self.currentRun();
        if (at && current()) return this.activate(rule.id, at, current);
      });
      stop = () => cron.stop();
    } else {
      const duration = minutes * 60_000;
      let timer: ReturnType<typeof setTimeout>;
      const arm = (from: number) => {
        const at = nextIntervalAt(duration, from);
        timer = setTimeout(() => {
          if (!current()) return;
          const now = this.d.now().getTime();
          arm(now);
          if (now >= at) void this.activate(rule.id, new Date(at), current);
        }, at - from);
      };
      arm(this.d.now().getTime());
      stop = () => clearTimeout(timer);
    }
    const job = { rule: { ...rule }, stop };
    return job;
  }

  private async activate(id: string, at: Date, isCurrent: () => boolean): Promise<void> {
    if (this.running.has(id)) return;
    this.running.add(id);
    try {
      await this.d.activate(id, at, "schedule", isCurrent);
    } catch {
      // The activation service records its outcome.
    } finally {
      this.running.delete(id);
    }
  }

  active(): string[] {
    return [...this.jobs.keys()];
  }

  stop(): void {
    for (const j of this.jobs.values()) j.stop();
    this.jobs.clear();
  }
}
