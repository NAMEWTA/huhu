import { expect, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";

type MotionState = { selector: string; absent?: boolean; text?: string; opacityBelow?: number };
type MotionProbe = {
  label: string;
  inputType?: "mouse" | "touch" | "keyboard";
  feedback: MotionState;
  settled?: MotionState;
  animations?: string;
};
type Sample = {
  mark: string;
  inputType: "mouse" | "touch" | "keyboard";
  feedbackMs: number;
  settledMs: number;
  frameGapsMs: number[];
};

export async function sampleMotion(page: Page, probe: MotionProbe, act: () => Promise<void>): Promise<Sample> {
  const mark = `mo11:${probe.label}:${crypto.randomUUID()}`;
  // A keyboard reversal can overlap the open probe. Keep each listener and result on its own handle.
  const handle = await page.evaluateHandle(
    async ({ mark, feedback, settled, animations, inputType = "mouse" }) => {
      const matches = ({ selector, absent, text, opacityBelow }: MotionState) => {
        const element = document.querySelector(selector);
        if (absent) return !element;
        if (!element || (text !== undefined && element.textContent?.trim() !== text)) return false;
        if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
        if (opacityBelow !== undefined && Number(getComputedStyle(element).opacity) >= opacityBelow) return false;
        const { top, right, bottom, left } = element.getBoundingClientRect();
        return right > 0 && left < innerWidth && bottom > 0 && top < innerHeight;
      };
      if (matches(feedback)) throw new Error(`反馈状态在输入前已成立: ${feedback.selector}`);

      let cancel!: () => void;
      const sample = new Promise<Sample | null>((resolve) => {
        let inputAt: number | undefined;
        let feedbackAt: number | undefined;
        let settledFrames = 0;
        let previousFrame: number | undefined;
        let currentFrame = 0;
        const frameGapsMs: number[] = [];
        const type = inputType === "keyboard" ? "keydown" : "pointerdown";
        function input(event: KeyboardEvent | PointerEvent) {
          if (
            !event.isTrusted ||
            (event instanceof KeyboardEvent ? event.key !== "Escape" || event.repeat : event.pointerType !== inputType)
          )
            return;
          inputAt = event.timeStamp;
          performance.mark(`${mark}:input`, { startTime: inputAt });
          document.removeEventListener(type, input, true);
        }
        const cleanup = () => {
          document.removeEventListener(type, input, true);
          cancelAnimationFrame(currentFrame);
        };
        cancel = () => {
          cleanup();
          resolve(null);
        };
        document.addEventListener(type, input, true);

        function frame(now: number) {
          if (inputAt !== undefined) {
            if (previousFrame !== undefined) frameGapsMs.push(now - previousFrame);
            if (feedbackAt === undefined && matches(feedback))
              feedbackAt = performance.mark(`${mark}:feedback`).startTime;
            const running = animations
              ? [...document.querySelectorAll(animations)].some((element) =>
                  element.getAnimations().some((animation) => animation.pending || animation.playState === "running"),
                )
              : false;
            if (feedbackAt !== undefined && (!settled || matches(settled)) && !running) {
              if (++settledFrames >= 2) {
                const end = performance.mark(`${mark}:settled`);
                performance.clearMarks(`${mark}:input`);
                performance.clearMarks(`${mark}:feedback`);
                performance.clearMarks(end.name);
                cleanup();
                resolve({
                  mark,
                  inputType,
                  feedbackMs: feedbackAt - inputAt,
                  settledMs: end.startTime - inputAt,
                  frameGapsMs: frameGapsMs.slice(0, -1),
                });
                return;
              }
            } else settledFrames = 0;
          }
          previousFrame = now;
          currentFrame = requestAnimationFrame(frame);
        }
        currentFrame = requestAnimationFrame(frame);
      });
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      return {
        sample,
        cancel,
        diagnostic() {
          return {
            feedback: matches(feedback),
            settled: !settled || matches(settled),
            feedbackNodes: document.querySelectorAll(feedback.selector).length,
            settledNodes: settled ? document.querySelectorAll(settled.selector).length : null,
            running: animations
              ? [...document.querySelectorAll(animations)].flatMap((element) =>
                  element.getAnimations().map((a) => a.playState),
                )
              : [],
          };
        },
      };
    },
    { ...probe, mark },
  );
  try {
    await act();
    const result = await handle.evaluate(async ({ sample, cancel, diagnostic }, label) => {
      const timeout = setTimeout(cancel, 4_000);
      try {
        const result = await sample;
        if (!result) throw new Error(`${label}: 未观察到可信输入后的反馈和动效终态 ${JSON.stringify(diagnostic())}`);
        return result;
      } finally {
        clearTimeout(timeout);
      }
    }, probe.label);
    expect(result.feedbackMs).toBeGreaterThanOrEqual(0);
    return result;
  } finally {
    await handle.evaluate(({ cancel }) => cancel()).catch(() => undefined);
    await handle.dispose();
  }
}

type TraceEntry = { name: string; pid: number; tid: number; ts: number; dur?: number; ph?: string };

export async function traceMotion(page: Page, file: string, screenshots: boolean, run: () => Promise<void>) {
  const cdp = await page.context().newCDPSession(page);
  let trace = "";
  try {
    await cdp.send("Tracing.start", {
      categories: [
        "devtools.timeline",
        "disabled-by-default-devtools.timeline",
        "blink.user_timing",
        ...(screenshots ? ["disabled-by-default-devtools.screenshot"] : []),
      ].join(","),
      transferMode: "ReturnAsStream",
    });
    try {
      await run();
    } finally {
      const complete = new Promise<string>((resolve, reject) => {
        cdp.once("Tracing.tracingComplete", ({ stream }) =>
          stream ? resolve(stream) : reject(new Error("Chromium trace 未返回数据流")),
        );
      });
      await cdp.send("Tracing.end");
      const handle = await complete;
      try {
        for (;;) {
          const chunk = await cdp.send("IO.read", { handle });
          trace += chunk.base64Encoded ? Buffer.from(chunk.data, "base64").toString("utf8") : chunk.data;
          if (chunk.eof) break;
        }
        writeFileSync(file, trace);
      } finally {
        await cdp.send("IO.close", { handle });
      }
    }
  } finally {
    await cdp.detach();
  }

  const entries = (JSON.parse(trace) as { traceEvents: TraceEntry[] }).traceEvents;
  const marks = new Map(entries.filter(({ name }) => name.startsWith("mo11:")).map((entry) => [entry.name, entry]));
  const tasks = entries.filter(({ name, dur, ph }) => name === "RunTask" && ph === "X" && dur !== undefined);
  const rendererThreads = new Set(tasks.map(({ pid, tid }) => `${pid}:${tid}`));
  const longTasks = tasks.filter(({ dur }) => dur! > 50_000);
  const collections = entries.filter(
    ({ name, ph, dur }) => (name === "MajorGC" || name === "MinorGC") && ph === "X" && dur !== undefined,
  );
  // Garbage collection the page heap happens to need while a sample runs is not work the motion itself caused
  // (design budget: 动效自身引起的长任务). Such a task is kept, marked by cause, and reported apart from the budget.
  const gcShare = ({ ts, dur, pid, tid }: TraceEntry) =>
    collections
      .filter((gc) => gc.pid === pid && gc.tid === tid && gc.ts >= ts && gc.ts + gc.dur! <= ts + dur!)
      .reduce((total, gc) => total + gc.dur!, 0) / dur!;
  return (sample: Sample) => {
    const start = marks.get(`${sample.mark}:input`);
    const end = marks.get(`${sample.mark}:settled`);
    if (!start || !end || start.pid !== end.pid || start.tid !== end.tid || end.ts <= start.ts)
      throw new Error(`Chromium trace 缺少有效的渲染线程采样边界: ${sample.mark}`);
    if (!rendererThreads.has(`${start.pid}:${start.tid}`))
      throw new Error(`Chromium trace 缺少渲染主线程的 RunTask 记录: ${sample.mark}`);
    return longTasks
      .filter(({ ts, dur, pid, tid }) => pid === start.pid && tid === start.tid && ts < end.ts && ts + dur! > start.ts)
      .map((task) => ({
        startedMsFromInput: (task.ts - start.ts) / 1_000,
        durationMs: task.dur! / 1_000,
        cause: gcShare(task) >= 0.8 ? ("gc" as const) : ("script-or-render" as const),
      }));
  };
}
