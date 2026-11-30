import { once } from "node:events";
import { appendFileSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { setTimeout as wait } from "node:timers/promises";

const [directory, pane, initial, width, rate] = process.argv.slice(2);
const stateFile = path.join(directory, pane + ".json");
const gate = path.join(directory, "pressure.json");
let sequence = 0;
let input = "";
let tail = Promise.resolve();

function writeState(state) {
  writeFileSync(stateFile + ".new", JSON.stringify({ pid: process.pid, ...state }));
  renameSync(stateFile + ".new", stateFile);
}

function print(data) {
  tail = tail.then(async () => {
    if (!process.stdout.write(data)) await once(process.stdout, "drain");
  });
  return tail;
}

function lines(count) {
  let batch = "";
  for (let n = 0; n < count; n++) {
    const prefix = "O-" + pane + "-" + String(++sequence).padStart(6, "0");
    batch += prefix.padEnd(Number(width) - 1, ".") + "\n";
  }
  return print(batch);
}

process.stdin.setRawMode?.(true);
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  input += chunk.replaceAll("\r", "\n");
  const records = input.split("\n");
  input = records.pop().slice(-128);
  for (const record of records) {
    if (/^I-\d{1,6}$/u.test(record)) {
      appendFileSync(path.join(directory, pane + ".inputs"), record + "\n");
      void print("R-" + pane + "-" + record + "\n");
    }
  }
});

for (let n = 0; n < Number(initial); n += 100) await lines(Math.min(100, Number(initial) - n));
await print("READY-" + pane + "\n");
writeState({ seededLines: sequence });

while (!existsSync(gate)) await wait(30);
const { lines: count } = JSON.parse(readFileSync(gate, "utf8"));
const start = performance.now();
const begin = sequence;
for (let n = 0; n < count; n += 10) {
  const size = Math.min(10, count - n);
  await wait(Math.max(0, start + ((n + size) * 1000) / Number(rate) - performance.now()));
  await lines(size);
}
await print("END-" + pane + "\n");
writeState({ seededLines: begin, pressureLines: sequence - begin, durationMs: performance.now() - start });
