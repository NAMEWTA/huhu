import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { errors } from "@huhu/contracts";
import type { HerdrCore } from "@huhu/herdr-client";
import { z } from "zod";
import { selectTargetMachine, TargetMachine, targetPath, targetPlatform } from "./target-machine.js";

const pendingFile = z.strictObject({
  id: z.uuid(),
  machineId: z.string().min(1),
  coreId: z.string().min(1),
  directory: z.string().min(1),
  extension: z.string().regex(/^(?:\.[a-z0-9]{1,10})?$/iu),
  os: targetPlatform,
});
type PendingFile = z.infer<typeof pendingFile>;

function paths(record: PendingFile) {
  const style = targetPath(record.os);
  const { directory } = record;
  if (
    !style.isAbsolute(directory) ||
    /\p{Cc}/u.test(directory) ||
    style.basename(directory) !== "huhu-terminal-" + record.id
  ) {
    throw errors.invalidInput("目标机未返回可用的临时目录");
  }
  return [directory, style.join(directory, "file-" + record.id + record.extension)] as const;
}

export class RemoteTerminalFiles {
  private readonly active = new Set<string>();
  private draining = false;

  constructor(
    private readonly core: HerdrCore,
    private readonly receipts: string,
  ) {}

  private receipt(id: string) {
    return path.join(this.receipts, id + ".json");
  }

  private async cleanup(record: PendingFile) {
    const [directory, file] = paths(record);
    const signal = AbortSignal.timeout(7000);
    const binding = await selectTargetMachine(this.core, record.machineId, signal);
    if (binding.coreId !== record.coreId) throw errors.versionConflict("原目标 Core 已变化");
    await new TargetMachine(binding, signal).command(
      record.os,
      'if [ ! -e "$1" ] && [ ! -L "$1" ]; then exit 0; fi; [ -d "$1" ] && [ ! -L "$1" ] && rm -f -- "$2" && rmdir -- "$1"',
      '$d=Get-Item -LiteralPath $args[0] -Force -ErrorAction SilentlyContinue; if(!$d){return}; if(!$d.PSIsContainer -or ($d.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw "Invalid staging directory"}; [IO.File]::Delete($args[1]); [IO.Directory]::Delete($args[0])',
      [directory, file],
    );
    await rm(this.receipt(record.id), { force: true });
  }

  async drain(signal: AbortSignal) {
    if (this.draining || signal.aborted) return;
    this.draining = true;
    try {
      const receipts = await readdir(this.receipts).catch((error: unknown) => {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
        throw error;
      });
      for (const file of receipts) {
        if (signal.aborted) return;
        const id = z.uuid().safeParse(file.endsWith(".json") ? file.slice(0, -5) : "");
        if (!id.success || this.active.has(id.data)) continue;
        const raw = await readFile(this.receipt(id.data), "utf8").catch(() => undefined);
        if (!raw || this.active.has(id.data)) continue;
        try {
          const record = pendingFile.parse(JSON.parse(raw));
          if (record.id === id.data) await this.cleanup(record);
        } catch {
          // Retain this receipt for the next connection to the original Core.
        }
      }
    } finally {
      this.draining = false;
    }
  }

  async write(
    target: TargetMachine,
    request: Omit<PendingFile, "directory" | "coreId" | "machineId"> & { encoded: string; bytes: number },
    verify: () => Promise<void>,
    signal: AbortSignal,
  ) {
    const { id, os, extension, encoded, bytes } = request;
    const temp = (await target.command(os, 'printf "%s\n" "${TMPDIR:-/tmp}"', "[IO.Path]::GetTempPath()", [])).trim();
    if (!targetPath(os).isAbsolute(temp) || /\p{Cc}/u.test(temp))
      throw errors.invalidInput("目标机未返回可用的临时根目录");
    const record: PendingFile = {
      id,
      os,
      extension,
      machineId: target.machineId,
      coreId: target.binding.coreId,
      directory: targetPath(os).join(temp, "huhu-terminal-" + id),
    };
    const [directory, file] = paths(record);
    this.active.add(id);
    let recorded = false;
    try {
      await mkdir(this.receipts, { recursive: true, mode: 0o700 });
      await writeFile(this.receipt(id), JSON.stringify(record), { flag: "wx", mode: 0o600, flush: true });
      recorded = true;
      signal.throwIfAborted();
      await target.command(
        os,
        'umask 077; mkdir -- "$1"',
        'if(Test-Path -LiteralPath $args[0]){throw "Staging directory exists"}; [IO.Directory]::CreateDirectory($args[0]) | Out-Null',
        [directory],
      );
      // A write arriving after cleanup must fail instead of recreating its parent.
      const written = await target.command(
        os,
        'set -eu; umask 077; [ -d "$1" ] && [ ! -L "$1" ] || exit 1; set -C; base64 "$3" > "$2"; wc -c < "$2"',
        '$d=Get-Item -LiteralPath $args[0] -Force; if(!$d.PSIsContainer -or ($d.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw "Invalid staging directory"}; $bytes=[Convert]::FromBase64String([Console]::In.ReadToEnd()); $f=[IO.File]::Open($args[1], [IO.FileMode]::CreateNew); try{$f.Write($bytes,0,$bytes.Length)}finally{$f.Dispose()}; $bytes.Length',
        [directory, file, os === "darwin" ? "-D" : "-d"],
        undefined,
        encoded,
      );
      const count = written.trim();
      if (!/^\d+$/u.test(count) || Number(count) !== bytes) throw errors.invalidInput("目标机未确认完整写入");
      await verify();
      signal.throwIfAborted();
      await rm(this.receipt(id));
      return file;
    } catch (cause) {
      if (recorded) await this.cleanup(record).catch(() => undefined);
      throw cause;
    } finally {
      this.active.delete(id);
    }
  }
}
