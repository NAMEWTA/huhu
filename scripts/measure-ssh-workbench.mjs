#!/usr/bin/env node
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { createReadStream } from "node:fs";
import net from "node:net";
import { createRequire } from "node:module";
import { mkdir, mkdtemp, open, readFile, readdir, readlink, rm, writeFile } from "node:fs/promises";
import { availableParallelism, release, totalmem } from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { setTimeout as wait } from "node:timers/promises";
import { promisify } from "node:util";

const requireSshDependency = createRequire(new URL("../plugins/ssh/package.json", import.meta.url));
const { WebSocket } = requireSshDependency("ws");
const { SocksClient } = requireSshDependency("socks");
const run = promisify(execFile);
const byteBlock = 1024 * 1024;
const networkWindow = 25;
const inactive = new Set(["failed", "cancelled", "skipped", "uncertain", "waiting"]);
const formal = {
  warmups: 5,
  cycles: 30,
  panes: 4,
  inputs: 100,
  execBytes: 64 * byteBlock,
  fileBytes: 1024 * byteBlock,
  fileRuns: 3,
  entries: 10_000,
  idleMs: 30_000,
  pressureMs: 60_000,
  slowMs: 250,
  reclaimMs: [0, 1000, 5000, 30_000],
};
const smoke = {
  warmups: 1,
  cycles: 2,
  panes: 4,
  inputs: 3,
  execBytes: 96 * 1024,
  fileBytes: 768 * 1024,
  fileRuns: 1,
  entries: 8,
  idleMs: 100,
  pressureMs: 300,
  slowMs: 25,
  reclaimMs: [0, 100, 300],
};

const stats = (values) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return {
    count: sorted.length,
    median: sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
    min: sorted[0],
    max: sorted.at(-1),
  };
};

async function poll(get, timeout = 30_000, interval = networkWindow) {
  const started = performance.now();
  do {
    const value = await get();
    if (value !== undefined) return value;
    await wait(interval);
  } while (performance.now() - started < timeout);
  throw new Error("Timed out waiting for the SSH workload");
}

async function optional(promise) {
  try {
    return await promise;
  } catch (error) {
    if (error.code !== "ENOENT" && error.code !== "ESRCH") throw error;
    return null;
  }
}

async function proc(pid, sockets = false) {
  if (!pid) return null;
  const root = `/proc/${pid}`;
  const status = await optional(readFile(root + "/status", "utf8"));
  if (status === null) return null;
  const result = {
    pid,
    rssBytes: Number(/^VmRSS:\s+(\d+)/m.exec(status)?.[1] ?? 0) * 1024,
  };
  if (sockets) {
    const fds = (await optional(readdir(root + "/fd"))) ?? [];
    const links = await Promise.all(fds.map((fd) => optional(readlink(root + "/fd/" + fd))));
    const inodes = new Set(links.flatMap((link) => /^socket:\[(\d+)\]$/.exec(link ?? "")?.[1] ?? []));
    const tables = await Promise.all(["tcp", "tcp6"].map((name) => optional(readFile(root + "/net/" + name, "utf8"))));
    const tcp = tables
      .flatMap((table) => (table ?? "").trim().split("\n").slice(1))
      .map((line) => line.trim().split(/\s+/))
      .filter((fields) => inodes.has(fields[9]));
    const tasks = (await optional(readdir(root + "/task"))) ?? [];
    const children = await Promise.all(
      tasks.map((task) => optional(readFile(root + "/task/" + task + "/children", "utf8"))),
    );
    Object.assign(result, {
      socketFds: inodes.size,
      tcp: tcp.map((row) => ({ local: row[1], remote: row[2], state: row[3], inode: row[9] })),
      listeners: tcp.filter((row) => row[3] === "0A").length,
      children: [...new Set(children.flatMap((line) => (line ?? "").trim().split(/\s+/).filter(Boolean)).map(Number))],
    });
  }
  return result;
}

async function generate(file, size) {
  const hash = createHash("sha256");
  const fd = await open(file, "wx");
  try {
    const block = Buffer.allocUnsafe(byteBlock);
    for (let i = 0; i < block.length; i++) block[i] = (i * 31 + (i >>> 8) * 17) & 255;
    for (let offset = 0; offset < size; offset += block.length) {
      block.writeUInt32LE(offset / block.length);
      const bytes = block.subarray(0, Math.min(size - offset, block.length));
      hash.update(bytes);
      let written = 0;
      while (written < bytes.length) written += (await fd.write(bytes.subarray(written))).bytesWritten;
    }
  } finally {
    await fd.close();
  }
  return hash.digest("hex");
}

async function digest(file) {
  const hash = createHash("sha256");
  for await (const block of createReadStream(file)) hash.update(block);
  return hash.digest("hex");
}

function connectTerminal(endpoint, token, id, { observe = false, slowMs = 0 } = {}) {
  const url = new URL(
    `/ws/terminal/${encodeURIComponent(id)}?cols=80&rows=24${observe ? "&mode=observe" : ""}`,
    endpoint.replace(/^http/, "ws"),
  );
  const socket = new WebSocket(url, [`bearer.${token}`]);
  socket.binaryType = "arraybuffer";
  const decoder = new TextDecoder();
  let generation;
  let position = 0;
  let active = false;
  let closed = false;
  let received = 0;
  let gaps = 0;
  let text = "";
  let consumed = Promise.resolve();
  let pending;
  socket.addEventListener("close", () => {
    closed = true;
  });
  socket.addEventListener("message", ({ data }) => {
    if (typeof data === "string") {
      const message = JSON.parse(data);
      if (message.type === "mode" && message.mode === "control") active = true;
      if (message.type === "output-window") {
        generation = message.generation;
        position = message.position;
      }
      if (message.type === "output-gap") gaps++;
      return;
    }
    const size = data.byteLength;
    received += size;
    const window = generation;
    position += size;
    const end = position;
    if (slowMs && pending && pending.generation === window) {
      pending.end = end;
      return;
    }
    const page = { end, generation: window };
    pending = page;
    if (slowMs) socket.pause();
    consumed = consumed.then(async () => {
      if (slowMs) await wait(slowMs);
      if (pending === page) pending = undefined;
      if (!slowMs) text = (text + decoder.decode(data, { stream: true })).slice(-4096);
      if (socket.readyState === WebSocket.OPEN) {
        if (window !== undefined)
          socket.send(JSON.stringify({ type: "output-ack", generation: window, position: page.end }));
        if (slowMs && !pending) socket.resume();
      }
    });
  });
  return {
    ready: () =>
      poll(() =>
        closed
          ? Promise.reject(new Error("SSH terminal closed before it became ready"))
          : socket.readyState === WebSocket.OPEN && (observe || active)
            ? true
            : undefined,
      ),
    async send(command, marker, timeout = 90_000) {
      text = "";
      const start = performance.now();
      socket.send(new TextEncoder().encode(command));
      if (marker)
        await poll(
          () => {
            if (closed) throw new Error("SSH terminal closed before consuming its echo");
            return text.includes(marker) ? true : undefined;
          },
          timeout,
          2,
        );
      return performance.now() - start;
    },
    close: () => {
      if (slowMs && socket.readyState === WebSocket.OPEN) socket.resume();
      socket.close();
    },
    counts: () => ({ bytes: received, gaps, acknowledged: generation !== undefined, closed }),
  };
}

async function main() {
  assert.equal(process.platform, "linux");
  const [configPath, output, mode] = process.argv.slice(2);
  assert(
    configPath && output && (mode === undefined || mode === "--smoke"),
    "Usage: node scripts/measure-ssh-workbench.mjs CONFIG.json REPORT.json [--smoke]",
  );
  const config = JSON.parse(await readFile(configPath, "utf8"));
  const {
    endpoint,
    rendererToken,
    hostId,
    fingerprints,
    enginePid,
    rendererPids = [],
    label,
    sha,
    dir,
    dataRoot,
    network,
    forwardTarget,
  } = config;
  const fixture = mode === "--smoke";
  const scale = fixture ? smoke : formal;
  assert(/^[\w.-]+$/.test(label) && /^[a-f\d]{40}$/.test(sha), "Identify the measured revision");
  assert(
    /^\/[-/\w.]+$/.test(dir) && path.isAbsolute(dataRoot),
    "Use a dedicated fixture directory and accessible absolute file path",
  );
  assert(
    Number.isInteger(enginePid) &&
      enginePid > 0 &&
      (fixture || (rendererPids.length > 0 && config.eventLoopLog && network)),
    "Declare the Engine/renderer PIDs, the delay log and actual network settings",
  );
  assert.equal(fingerprints.length, 4, "Register the four expected fingerprint values");
  assert(
    typeof forwardTarget?.host === "string" &&
      forwardTarget.host.length > 0 &&
      Number.isInteger(forwardTarget.port) &&
      forwardTarget.port > 0 &&
      forwardTarget.port <= 65535,
    "Declare the routed probe responder",
  );
  if (!fixture) {
    assert(
      rendererPids.every((pid) => Number.isInteger(pid) && pid > 0) && config.renderer,
      "Record the renderer environment",
    );
    assert.equal(network.conditions.bandwidthMbit, 100);
    assert.equal(network.conditions.oneWayDelayMs, 10);
    assert.equal(network.conditions.lossPercent, 0);
    assert(config.keyboard && network.observations, "Record reachability, link measurements and a separate KBI route");
    assert(await proc(enginePid), "The declared Engine is not running");
    for (const pid of rendererPids) assert(await proc(pid), "A declared renderer is not running");
  }
  assert(
    fixture || (Number.isInteger(config.forwardPort) && config.forwardPort >= 1024 && config.forwardPort <= 65535),
    "Use the same fixed port for the baseline and candidate",
  );
  const local = await mkdtemp(path.join(dataRoot, "ssh-perf-"));
  const modeName = fixture ? "fake-smoke" : "isolated-linux";
  const consumer = "four SSH WebSocket consumers with paced transport and observer acknowledgements";
  const report = {
    label,
    sha,
    mode: modeName,
    scale,
    forwardPort: config.forwardPort ?? 0,
    forwardTarget,
    consumer,
    network: network ?? null,
    environment: {
      platform: release(),
      node: process.version,
      cpuCount: availableParallelism(),
      totalMemoryBytes: totalmem(),
      enginePid,
      rendererPids,
      renderer: config.renderer ?? null,
    },
    stages: [],
    samples: [],
    lifecycle: [],
    failures: [],
  };
  const headers = { "content-type": "application/json", authorization: `Bearer ${rendererToken}` };
  async function call(name, input = {}) {
    const response = await fetch(endpoint + "/api/v1/call", {
      method: "POST",
      headers,
      body: JSON.stringify({ capability: name, input, requestId: randomUUID(), idempotencyKey: randomUUID() }),
      signal: AbortSignal.timeout(30 * 60_000),
    });
    if (!response.ok) throw new Error(name + " returned HTTP " + response.status);
    const result = await response.json();
    if (!result.ok) throw new Error(name + ": " + result.error.code + " " + result.error.message);
    return result.data;
  }
  async function capture(label, sampling = false) {
    const record = {
      label,
      at: Date.now(),
      engine: await proc(enginePid, !sampling),
      renderers: await Promise.all(rendererPids.map((pid) => proc(pid, !sampling))),
    };
    if (!sampling && !fixture) {
      record.ss = (await run("ss", ["-H", "-tuanp"])).stdout
        .split("\n")
        .filter((line) =>
          [enginePid, ...rendererPids, ...(config.serverPids ?? [])].some((pid) => line.includes(`pid=${pid},`)),
        );
      if (record.engine && !label.startsWith("plugin-stop") && !label.startsWith("vault-stop")) {
        const [connections, shells, files, forwards] = await Promise.all(
          ["ssh.connections.status", "ssh.shells.list", "ssh.fileSessions.list", "ssh.forwarding.runs.list"].map(
            (name) => call(name),
          ),
        );
        record.ssh = {
          connections: connections.filter(({ state }) => state === "connected").length,
          openShells: shells.filter(({ state }) => state !== "ended").length,
          fileSessions: files.filter(({ state }) => state === "ready").length,
          forwards: forwards
            .filter(({ state }) => state === "running")
            .map(({ listener, active, connection }) => ({ listener, active, holders: connection?.holders ?? null })),
        };
      }
    }
    (sampling ? report.samples : report.lifecycle).push(record);
  }
  const sampleEvery = fixture ? 75 : 1000;
  let stage = "setup";
  let sampled = Promise.resolve();
  const sampling = setInterval(() => {
    sampled = sampled
      .then(() => capture(stage, true))
      .catch((error) => {
        report.failures.push(String(error));
      });
  }, sampleEvery);
  const phase = async (name, action) => {
    stage = name;
    const before = Date.now();
    await wait(scale.idleMs);
    const start = Date.now();
    const result = await action();
    const elapsed = Date.now() - start;
    await wait(Math.max(0, scale.pressureMs - elapsed));
    const end = Date.now();
    await wait(scale.idleMs);
    report.stages.push({ name, before, start, end, after: Date.now(), result });
  };

  async function connect(first, target = hostId, expected = fingerprints, keyboard = []) {
    const start = performance.now();
    const prompts = [];
    const handled = new Set();
    let connectFailure;
    const connecting = call("ssh.connect", { hostId: target }).then(
      (value) => ({ value }),
      (error) => {
        connectFailure = error;
        return { error };
      },
    );
    try {
      const final = await poll(async () => {
        if (connectFailure) throw connectFailure;
        const status = (await call("ssh.connections.status")).find((item) => item.hostId === target);
        if (status?.state === "connected") return status;
        if (status?.state === "failed" || status?.state === "key-changed") throw new Error(status.message);
        if (status?.state === "waiting" && !handled.has(status.prompt.promptId)) {
          const { hop, fingerprint, promptId } = status.prompt;
          assert(first, "Warm connection asked for new trust");
          assert.equal(fingerprint, expected[hop]);
          handled.add(promptId);
          const seenMs = performance.now() - start;
          const result = await call("ssh.hostKey.decide", {
            attemptId: status.attemptId,
            hop,
            promptId,
            accept: true,
            remember: true,
          });
          assert.equal(result.applied, true);
          prompts.push({ type: "trust", hop, seenMs, answerMs: performance.now() - start });
        } else if (status?.state === "auth-waiting" && !handled.has(status.authPrompt.promptId)) {
          const { hop, questions, promptId } = status.authPrompt;
          const response = keyboard[hop]?.filter(
            (round) => JSON.stringify(round.questions) === JSON.stringify(questions.map(({ text }) => text)),
          );
          assert.equal(response?.length, 1, "Unexpected keyboard challenge");
          handled.add(promptId);
          const seenMs = performance.now() - start;
          const result = await call("ssh.authentication.answer", {
            attemptId: status.attemptId,
            hop,
            promptId,
            answers: response[0].answers,
          });
          assert.equal(result.applied, true);
          prompts.push({ type: "keyboard", hop, seenMs, answerMs: performance.now() - start });
        }
      }, 180_000);
      const reply = await connecting;
      if (reply.error) throw reply.error;
      assert.equal(final.route?.length, 4);
      return {
        ms: performance.now() - start,
        route: final.route.map(({ name, timeline }) => ({ name, timeline })),
        prompts,
      };
    } catch (error) {
      await call("ssh.disconnect", { hostId: target }).catch(() => undefined);
      await connecting;
      throw error;
    }
  }
  const disconnect = (target = hostId) => call("ssh.disconnect", { hostId: target });
  const session = () => call("ssh.fileSessions.open", { hostId });
  const closeSession = ({ fileSessionId }) => call("ssh.fileSessions.close", { fileSessionId });
  const snapshotAfter = async (name) => {
    const start = performance.now();
    for (const ms of scale.reclaimMs) {
      await wait(Math.max(0, ms - (performance.now() - start)));
      await capture(`${name}+${ms}ms`);
    }
  };
  async function transfer(source, target, cancel = false) {
    const start = performance.now();
    const { transferId } = await call("ssh.transfers.start", { source, target });
    if (cancel) await call("ssh.transfers.cancel", { transferId });
    let firstProgressMs;
    const result = await poll(
      async () => {
        const queue = await call("ssh.transfers.list");
        const job = queue.jobs.find((item) => item.transferId === transferId);
        assert(job);
        if (job.bytes > 0 && firstProgressMs === undefined) firstProgressMs = performance.now() - start;
        if (job.state === "completed" || inactive.has(job.state))
          return { job, limits: { live: queue.liveLimit, parallel: queue.parallel } };
      },
      30 * 60_000,
      100,
    );
    const { job, limits } = result;
    assert.equal(job.state, cancel ? "cancelled" : "completed", job.message);
    const ms = performance.now() - start;
    return {
      ms,
      firstProgressMs: firstProgressMs ?? null,
      bytes: job.bytes,
      mibPerSecond: job.bytes / byteBlock / (ms / 1000),
      limits,
    };
  }
  const marker = (value) => `HUHU_PROBE_${value}`;
  const showMarker = (value) => `printf '\\n%s%s\\n' HUHU_PROBE_ ${value}`;
  const stream = (size) => `LC_ALL=C yes '界🙂' | head -c ${size}`;
  const readExec = (command) => call("ssh.exec.run", { hostId, command });

  try {
    await capture("start");
    const startMark = Date.now();
    await phase("connection", async () => {
      const first = await connect(true);
      await disconnect();
      let keyboard = null;
      if (config.keyboard) {
        const { hostId: challengeHost, fingerprints: expected, rounds } = config.keyboard;
        assert.notEqual(challengeHost, hostId, "Use an independent KBI fixture");
        assert.equal(expected.length, 4);
        keyboard = await connect(true, challengeHost, expected, rounds);
        assert(
          keyboard.prompts.some(({ type }) => type === "keyboard"),
          "The KBI route did not challenge",
        );
        await disconnect(challengeHost);
      }
      return { first, keyboard, ...(await repeated()) };
    });
    async function repeated() {
      const warmups = [];
      const runs = [];
      for (let i = 0; i < scale.warmups + scale.cycles; i++) {
        const connection = await connect(false);
        const start = performance.now();
        await disconnect();
        (i < scale.warmups ? warmups : runs).push({ ...connection, disconnectMs: performance.now() - start });
      }
      return {
        warmups,
        runs,
        connectMs: stats(runs.map(({ ms }) => ms)),
        disconnectMs: stats(runs.map(({ disconnectMs }) => disconnectMs)),
      };
    }
    await snapshotAfter("disconnect");
    await connect(false);
    await phase("terminals-and-exec", async () => {
      const shells = [];
      const sockets = [];
      let files;
      let probeRule;
      let concurrent;
      try {
        for (let i = 0; i < scale.panes; i++) {
          const { id } = await call("ssh.shells.open", { hostId });
          shells.push(id);
          sockets.push(connectTerminal(endpoint, rendererToken, id));
        }
        const slow = connectTerminal(endpoint, rendererToken, shells[0], { observe: true, slowMs: scale.slowMs });
        sockets.push(slow);
        await Promise.all(sockets.map((terminal) => terminal.ready()));
        await sockets[0].send(showMarker("ready") + "\r", marker("ready"));
        files = await session();
        probeRule = await call("ssh.forwarding.rules.save", {
          name: "SSH load probe",
          hostId,
          mode: "socks5",
          listenPort: config.forwardPort ?? 0,
          resume: false,
        });
        const { id, revision: expectedRevision } = probeRule;
        await call("ssh.forwarding.runs.start", { id, expectedRevision });
        const running = await poll(async () =>
          (await call("ssh.forwarding.runs.list")).find(({ ruleId, state }) => ruleId === id && state === "running"),
        );
        assert(running.listener?.device === "local", "Expected an Engine SOCKS5 listener");

        const startingBytes = sockets[0].counts().bytes;
        const pressureStarted = performance.now();
        const loaded = sockets[0].send(
          stream(scale.execBytes) + "; " + showMarker("stream_end") + "\r",
          marker("stream_end"),
        );
        loaded.catch(() => undefined);
        concurrent = (async () => {
          await poll(() => (sockets[0].counts().bytes - startingBytes >= 4096 ? true : undefined), 5000, 2);
          const [listing, forward] = await Promise.all([
            call("ssh.sftp.list", { fileSessionId: files.fileSessionId, path: dir }),
            probeForwarding(running.listener.port, forwardTarget).then((receipt) => ({
              ...receipt,
              completedAfterMs: performance.now() - pressureStarted,
            })),
          ]);
          return { listedEntries: listing.entries.length, listener: running.listener, forward };
        })();
        concurrent.catch(() => undefined);
        const response = [];
        for (let i = 0; i < scale.inputs; i++) response.push(await sockets[1].send(showMarker(i) + "\r", marker(i)));
        const [pressureMs, concurrentServices] = await Promise.all([loaded, concurrent]);
        assert(
          concurrentServices.forward.completedAfterMs < pressureMs,
          "The routed receipt arrived outside the terminal pressure window",
        );
        assert(sockets[0].counts().bytes >= scale.execBytes, "Pressure terminal did not receive the declared output");
        let interruptMs = null;
        if (!fixture) {
          await sockets[2].send(showMarker("start_interrupt") + "; sleep 60\r", marker("start_interrupt"));
          await sockets[2].send("\x03");
          interruptMs = await sockets[2].send(showMarker("interrupted") + "\r", marker("interrupted"), 5000);
        }
        const exec = await readExec(stream(scale.execBytes));
        const resultText = typeof exec.stdout === "string" ? exec.stdout : exec.stdout.text;
        const observedBytes = Buffer.byteLength(resultText);
        assert.equal(exec.exitCode, 0, "Large Exec did not finish");
        assert(!resultText.includes("�") && observedBytes <= scale.execBytes, "Exec output is malformed");
        return {
          response,
          responseMs: stats(response),
          pressureMs,
          concurrentServices,
          interruptMs,
          exec: { elapsedMs: exec.ms, outputBytes: observedBytes, truncated: exec.stdout.truncated ?? null },
          channels: sockets.map((socket) => socket.counts()),
        };
      } finally {
        sockets.forEach((terminal) => terminal.close());
        await concurrent?.catch(() => undefined);
        await Promise.all(shells.map((id) => call("ssh.shells.close", { id })));
        if (files) await closeSession(files);
        if (probeRule) {
          const revision = { id: probeRule.id, expectedRevision: probeRule.revision };
          await call("ssh.forwarding.runs.stop", revision);
          await call("ssh.forwarding.rules.delete", revision);
        }
      }
    });
    const source = path.join(local, "source.bin");
    const sha256 = await generate(source, scale.fileBytes);
    const files = await session();
    const remote = (name) => ({ kind: "remote", fileSessionId: files.fileSessionId, path: dir + "/" + name });
    const asLocal = (file) => ({ kind: "local", path: file });
    const stagedRemote = new Set();
    try {
      await phase("sftp", async () => {
        const uploads = [];
        const downloads = [];
        for (let i = 0; i < scale.fileRuns; i++) {
          const target = remote(`payload-${i}.bin`);
          const destination = path.join(local, `result-${i}.bin`);
          uploads.push(await transfer(asLocal(source), target));
          stagedRemote.add(target.path);
          downloads.push(await transfer(target, asLocal(destination)));
          assert.equal(await digest(destination), sha256, "Round-trip payload checksum differs");
          await rm(destination);
          assert.equal(downloads.at(-1).bytes, scale.fileBytes);
          assert.equal(uploads.at(-1).bytes, scale.fileBytes);
          await call("ssh.sftp.delete", { fileSessionId: files.fileSessionId, path: target.path });
          stagedRemote.delete(target.path);
        }
        const start = performance.now();
        const listing = await call("ssh.sftp.list", { fileSessionId: files.fileSessionId, path: dir });
        const names = listing.entries.map(({ name }) => name).sort();
        const expected = Array.from({ length: scale.entries }, (_, i) => `entry-${String(i).padStart(5, "0")}`);
        assert.deepEqual(names, expected);
        const directory = {
          count: names.length,
          ms: performance.now() - start,
          sha256: createHash("sha256").update(names.join("\n")).digest("hex"),
        };
        return {
          sha256,
          uploads,
          downloads,
          directory,
          throughputMiBps: {
            upload: stats(uploads.map(({ mibPerSecond }) => mibPerSecond)),
            download: stats(downloads.map(({ mibPerSecond }) => mibPerSecond)),
          },
        };
      });
      await capture("before-cancel");
      report.cancel = await transfer(asLocal(source), remote("cancelled.bin"), true);
      assert(
        !(await call("ssh.sftp.list", { fileSessionId: files.fileSessionId, path: dir })).entries.some(
          ({ name }) => name === "cancelled.bin",
        ),
      );
      await snapshotAfter("cancel");
    } finally {
      for (const path of stagedRemote) await call("ssh.sftp.delete", { fileSessionId: files.fileSessionId, path });
      await closeSession(files);
    }

    const binding = await session();
    let rule;
    let disabled = false;
    try {
      assert.equal((await call("ssh.fileSessions.list")).length, 1);
      rule = await call("ssh.forwarding.rules.save", {
        name: "SSH perf fixture",
        hostId,
        mode: "socks5",
        listenPort: config.forwardPort ?? 0,
        resume: false,
      });
      const ruleId = rule.id;
      const runForward = async () => {
        await call("ssh.forwarding.runs.start", { id: ruleId, expectedRevision: rule.revision });
        return poll(async () =>
          (await call("ssh.forwarding.runs.list")).find(
            ({ ruleId: id, state }) => id === ruleId && state === "running",
          ),
        );
      };
      const forward = await runForward();
      assert(forward.listener?.port > 0);
      const port = forward.listener.port;
      assert(await listens(port), "The live forward did not accept a TCP connection");
      await call("ssh.forwarding.runs.stop", { id: ruleId, expectedRevision: rule.revision });
      await poll(async () => ((await listens(port)) ? undefined : true));
      const running = await runForward();
      await capture("before-plugin-stop");
      await call("plugins.setEnabled", { id: "ssh", enabled: false });
      disabled = true;
      await call("notes.list");
      await poll(async () => ((await listens(running.listener.port)) ? undefined : true));
      await snapshotAfter("plugin-stop");
      await call("plugins.setEnabled", { id: "ssh", enabled: true });
      disabled = false;
      for (const name of [
        "ssh.connections.status",
        "ssh.shells.list",
        "ssh.fileSessions.list",
        "ssh.forwarding.runs.list",
      ])
        assert.deepEqual(await call(name), []);
    } finally {
      if (disabled) await call("plugins.setEnabled", { id: "ssh", enabled: true }).catch(() => undefined);
      await closeSession(binding).catch(() => undefined);
      if (rule)
        await call("ssh.forwarding.rules.delete", { id: rule.id, expectedRevision: rule.revision }).catch(
          () => undefined,
        );
      await disconnect();
    }
    if (config.stopEngineAtEnd && !fixture) {
      await connect(false);
      await session();
      await capture("before-vault-stop");
      process.kill(enginePid, "SIGTERM");
      await snapshotAfter("vault-stop");
      assert.equal(await proc(enginePid), null, "Engine is still running after the disposal window");
    }
    if (config.eventLoopLog) {
      const rows = (await readFile(config.eventLoopLog, "utf8"))
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line));
      report.eventLoop = rows
        .filter(({ pid }) => pid === enginePid)
        .flatMap(({ samples }) => samples)
        .filter(([at]) => at >= startMark);
      assert(report.eventLoop.length, "No Engine event-loop delay samples");
    }
  } catch (error) {
    report.failures.push(String(error));
    if (await proc(enginePid)) await disconnect().catch(() => undefined);
    throw error;
  } finally {
    clearInterval(sampling);
    await sampled;
    if (report.eventLoop) {
      const bins = [1, 2, 5, 10, 20, 50, 100];
      report.eventLoopSummary = report.stages.map(({ name, start, end }) => {
        const samples = report.eventLoop.filter(([at]) => at >= start && at <= end).map(([, ms]) => ms);
        const histogram = Array(bins.length + 1).fill(0);
        for (const sample of samples) {
          const bucket = bins.findIndex((upper) => sample < upper);
          histogram[bucket === -1 ? bins.length : bucket]++;
        }
        return { name, samplingMs: 20, delayMs: stats(samples), upperExclusiveMs: [...bins, null], histogram };
      });
    }
    report.rss = report.stages.map(({ name, start, end, after }) => {
      const rows = report.samples.filter(({ at }) => at >= start && at <= end);
      const last = report.samples.filter(({ at }) => at <= after).at(-1);
      const metric = (get) => ({ peak: rows.length ? Math.max(...rows.map(get)) : null, end: last ? get(last) : null });
      return {
        name,
        engine: metric(({ engine }) => engine?.rssBytes ?? 0),
        renderers: rendererPids.map((pid, i) => ({ pid, ...metric(({ renderers }) => renderers[i]?.rssBytes ?? 0) })),
      };
    });
    try {
      await mkdir(path.dirname(output), { recursive: true });
      await writeFile(output, JSON.stringify(report, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    } finally {
      await rm(local, { recursive: true, force: true });
    }
  }
}

async function probeForwarding(port, destination) {
  const started = performance.now();
  const payload = randomBytes(32);
  const expected = Buffer.concat([Buffer.from("HUHU-PROBE:"), payload]);
  const { socket } = await SocksClient.createConnection({
    command: "connect",
    proxy: { host: "127.0.0.1", port, type: 5 },
    destination,
    timeout: 5000,
  });
  try {
    socket.setTimeout(5000, () => socket.destroy(new Error("SOCKS5 fixture did not send its receipt")));
    socket.write(payload);
    const receipt = Buffer.alloc(expected.length);
    let received = 0;
    for await (const chunk of socket) {
      assert(received + chunk.length <= receipt.length, "SOCKS5 fixture receipt exceeded its declared length");
      chunk.copy(receipt, received);
      received += chunk.length;
    }
    assert.equal(received, expected.length, "SOCKS5 fixture receipt ended before its declared length");
    assert.deepEqual(receipt, expected, "SOCKS5 fixture receipt did not match the sent challenge");
    return {
      elapsedMs: performance.now() - started,
      sentBytes: payload.length,
      receivedBytes: received,
      payloadSha256: createHash("sha256").update(payload).digest("hex"),
      receiptSha256: createHash("sha256").update(receipt).digest("hex"),
    };
  } finally {
    socket.destroy();
  }
}

async function listens(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port });
    socket.setTimeout(1000);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => {
      socket.destroy();
      resolve(false);
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
  });
}

async function compare(baselineFile, candidateFile) {
  const [baseline, candidate] = await Promise.all(
    [baselineFile, candidateFile].map(async (file) => JSON.parse(await readFile(file, "utf8"))),
  );
  assert.equal(baseline.mode, "isolated-linux");
  assert.equal(candidate.mode, baseline.mode);
  assert.equal(baseline.sha, "9cfd322c374bad1cd01dea1a8f464e2f78145c22", "Use the SSH 01 source baseline");
  assert.notEqual(candidate.sha, baseline.sha);
  for (const key of ["scale", "forwardPort", "forwardTarget", "consumer"])
    assert.deepEqual(candidate[key], baseline[key], key + " differs");
  for (const key of ["platform", "node", "cpuCount", "totalMemoryBytes", "renderer"])
    assert.deepEqual(candidate.environment[key], baseline.environment[key], key + " differs");
  assert.deepEqual(candidate.network.conditions, baseline.network.conditions, "Network and disk conditions differ");
  assert.equal(candidate.environment.rendererPids.length, baseline.environment.rendererPids.length);
  assert(baseline.failures.length === 0 && candidate.failures.length === 0, "Compare two complete runs");
  const summary = ({ sha, stages, rss, eventLoopSummary, lifecycle }) => ({
    sha,
    connectionMs: stages.find(({ name }) => name === "connection").result.connectMs,
    inputMs: stages.find(({ name }) => name === "terminals-and-exec").result.responseMs,
    forward: stages.find(({ name }) => name === "terminals-and-exec").result.concurrentServices.forward,
    throughputMiBps: stages.find(({ name }) => name === "sftp").result.throughputMiBps,
    rss: rss.map(({ name, engine, renderers }) => ({
      name,
      engine,
      renderers: renderers.map(({ peak, end }) => ({ peak, end })),
    })),
    eventLoopSummary,
    lifecycle: lifecycle.map(({ label, engine, renderers, ssh }) => ({
      label,
      ssh,
      engine: engine && { socketFds: engine.socketFds, listeners: engine.listeners, children: engine.children.length },
      renderers: renderers.map(
        (renderer) =>
          renderer && {
            socketFds: renderer.socketFds,
            listeners: renderer.listeners,
            children: renderer.children.length,
          },
      ),
    })),
  });
  process.stdout.write(JSON.stringify({ baseline: summary(baseline), candidate: summary(candidate) }, null, 2) + "\n");
}

const [argument, before, after] = process.argv.slice(2);
if (argument === "--compare") await compare(before, after);
else await main();
