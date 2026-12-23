import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { attachTerminal, FrameDecoder, FrameKind, HerdrCore, type TerminalStream } from "../src/index.js";

const bin = process.env["HUHU_HOMECLI_HC_BIN"];

// Measure the Windows named pipe and ConPTY, independently of the Linux socket probe.
test.skipIf(process.platform !== "win32" || !bin)(
  "P08 Windows attach reports ordered data, delayed credits, resize and exit",
  async () => {
    using sandbox = mkdtempDisposableSync(path.join(tmpdir(), "huhu-p08-"));
    const id = randomUUID();
    const core = new HerdrCore({
      bin: bin!,
      isolated: true,
      runtimeDir: sandbox.path,
      vaultId: "vault-" + id,
      machineId: "test",
      socketName: "huhu-p08-" + id,
    });
    expect(core.ownership).toBe("owned");
    const child = path.join(sandbox.path, "output.cjs");
    const lines = Array.from({ length: 512 }, (_, i) => "P08-" + String(i).padStart(4, "0") + "-" + "x".repeat(20));
    writeFileSync(
      child,
      [
        "process.stdin.setRawMode(true);",
        'process.stdin.on("data", data => {',
        "  for (const command of data.toString()) {",
        '    if (command === "b") process.stdout.write(' + JSON.stringify(lines.join("\n") + "\n") + ");",
        '    if (command === "s") console.log("P08-SIZE-" + process.stdout.columns + "-" + process.stdout.rows);',
        '    if (command === "q") process.exit(7);',
        "  }",
        "});",
        'console.log("P08-READY-" + process.env.HUHU_P08_LABEL);',
      ].join("\n"),
    );
    const packets: { bytes: number; prior: number; remaining: number; frames: number[] }[] = [];
    const pending = new WeakMap<FrameDecoder, number>();
    const push = FrameDecoder.prototype.push;
    const measure = vi.spyOn(FrameDecoder.prototype, "push").mockImplementation(function (
      this: FrameDecoder,
      chunk: Buffer,
    ) {
      const prior = pending.get(this) ?? 0;
      const frames = push.call(this, chunk);
      const remaining = prior + chunk.length - frames.reduce((sum, f) => sum + 9 + f.payload.length, 0);
      pending.set(this, remaining);
      packets.push({ bytes: chunk.length, prior, remaining, frames: frames.map((f) => f.kind) });
      return frames;
    });
    let stream: TerminalStream | undefined;
    try {
      const client = await core.ensure();
      const { address } = await client.call<{ address: string }>("terminal.run", {
        argv: [process.execPath, child],
        cwd: sandbox.path,
        name: "huhu-p08",
        env: { HUHU_P08_LABEL: "fixture" },
        no_parent: true,
        keep: false,
      });
      let blocked = false;
      let delayed = 0;
      stream = await attachTerminal(core.endpoint, {
        terminal: address,
        cols: 100,
        rows: 30,
        history: 50,
        canSend: () => {
          if (blocked) delayed++;
          return !blocked;
        },
      });
      const closed = new Promise<unknown>((resolve) => stream!.onClose(resolve));
      const chunks: Buffer[] = [];
      const output = () => Buffer.concat(chunks).toString("utf8");
      stream.onData((chunk) => chunks.push(chunk));
      await expect.poll(output, { timeout: 10000 }).toContain("P08-READY-fixture");
      stream.resize(120, 40);
      await expect
        .poll(
          () => {
            stream!.write(Buffer.from("s"));
            return output();
          },
          { timeout: 5000 },
        )
        .toContain("P08-SIZE-120-40");
      const start = performance.now();
      blocked = true;
      stream.write(Buffer.from("b"));
      await expect.poll(() => delayed).toBeGreaterThan(0);
      blocked = false;
      await expect.poll(output, { timeout: 10000 }).toContain(lines.at(-1)!);
      const elapsedMs = performance.now() - start;
      expect(output().match(/P08-\d{4}-x{20}/g)).toEqual(lines);
      stream.write(Buffer.from("q"));
      expect(await closed).toMatchObject({ reason: "exited", exit_code: 7 });
      expect(packets.some(({ frames }) => frames.includes(FrameKind.DATA))).toBe(true);
      expect(packets.some(({ frames }) => frames.includes(FrameKind.CLOSE))).toBe(true);
      expect(packets.every(({ remaining }) => remaining >= 0)).toBe(true);
      const report = process.env["HUHU_P08_REPORT"];
      if (report)
        writeFileSync(
          report,
          JSON.stringify({
            node: process.version,
            elapsedMs,
            delayed,
            lines: lines.length,
            chunks: chunks.map((b) => b.length),
            packets,
            prefixBytes: packets.reduce((sum, p) => sum + (p.prior ? p.prior + p.bytes : 0), 0),
          }),
          { flag: "wx" },
        );
    } finally {
      measure.mockRestore();
      stream?.close();
      await core.stop({ requireConfirmation: true });
    }
  },
  45000,
);
