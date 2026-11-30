// Load inside the Engine under test with node --import or process-specific NODE_OPTIONS.
import { appendFileSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";

const file = process.env.HUHU_SSH_PERF_EVENT_LOOP_LOG;
const entry = process.env.HUHU_SSH_PERF_ENGINE_ENTRY;
if (file && entry && process.argv[1] && path.resolve(process.argv[1]) === path.resolve(entry)) {
  const stepMs = 20;
  let expected = performance.now() + stepMs;
  let samples = [];
  function flush() {
    if (!samples.length) return;
    appendFileSync(file, JSON.stringify({ pid: process.pid, samples }) + "\n", { mode: 0o600 });
    samples = [];
  }
  const sample = setInterval(() => {
    const now = performance.now();
    samples.push([performance.timeOrigin + now, Math.max(0, now - expected)]);
    expected = now + stepMs;
  }, stepMs).unref();
  setInterval(flush, 1000).unref();
  process.once("exit", () => {
    clearInterval(sample);
    flush();
  });
}
