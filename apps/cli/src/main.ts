import { registerHostCommands } from "./commands/host.js";
import { Command, CommanderError, Option } from "commander";
import {
  callCapability,
  discoverCapabilities,
  readCallFile,
  readCapabilityOperation,
  render,
} from "./commands/call.js";
import { downloadSshFile, uploadSshFile } from "./commands/ssh-files.js";
import {
  ConnectError,
  connect,
  connectCapabilityEndpoint,
  engineLifecycle,
  type CapabilityConnection,
} from "./connect.js";
import {
  CapabilityIntentKeySchema,
  CapabilityOperationLookupSchema,
  errors,
  TaskCategorySchema,
  TaskEarlyCompletionDisclosure,
  type CapabilityResult,
} from "@huhu/contracts/client";
import { existsSync } from "node:fs";
import path from "node:path";
import type { EngineMode } from "@huhu/vault/client";

export const VERSION = "0.0.23";

/** 运行 CLI，返回退出码。 */
export async function run(
  argv: string[],
  io: { out: (s: string) => void; err: (s: string) => void } = {
    out: (s) => process.stdout.write(s + "\n"),
    err: (s) => process.stderr.write(s + "\n"),
  },
): Promise<number> {
  // `--skill`：输出随包手册，不需要选定 Vault，也不连接 Engine
  if (argv[0] === "--skill") {
    try {
      const { guideManual, readSkillBundle } = await import("@huhu/vault/bundled-skills");
      const standalone = path.basename(import.meta.filename) === "cli.mjs";
      const sibling = path.join(import.meta.dirname, "skills");
      const adjacent = standalone && !existsSync(sibling) ? path.resolve(import.meta.dirname, "../skills") : sibling;
      const directory = process.env["HUHU_BUNDLED_SKILLS_DIR"] ?? (standalone ? adjacent : undefined);
      io.out(guideManual(readSkillBundle(directory)));
      return 0;
    } catch (error) {
      io.err(error instanceof Error ? error.message : String(error));
      return 1;
    }
  }
  const program = new Command();
  program
    .name("huhu")
    .description("HUHU Workbench 命令行")
    .version(VERSION)
    .exitOverride()
    .configureOutput({ writeOut: (s) => io.out(s.trimEnd()), writeErr: (s) => io.err(s.trimEnd()) });
  let code = 0;
  let downloadInterrupted = false;
  const explicitEngine = () =>
    new Option(
      "--engine <origin>",
      "访问公开 HTTP(S) 根 origin，使用 HUHU_ACCESS_KEY 中的 Tool Key，仅调用已开放能力。http://127.0.0.1:<port> 回环隧道使用 HUHU_CLI_TOKEN",
    ).conflicts("vault");

  if (process.getuid) registerHostCommands(program, io, (value) => (code = value));

  const engine = program
    .command("engine")
    .description("管理所选 Vault 的本机 Engine。计划只在机器和 Engine 在线时运行");
  for (const [action, description] of [
    ["start", "启动 Engine，默认常驻"],
    ["status", "查看 Engine 实际状态"],
    ["stop", "有序停止当前 Engine"],
  ] as const) {
    const command = engine
      .command(action)
      .description(description)
      .option("--vault <path>", "Vault 路径")
      .option("--json", "输出 JSON");
    if (action === "start")
      command.addOption(
        new Option("--mode <mode>", "选择临时或常驻模式").choices(["temporary", "resident"]).default("resident"),
      );
    command.action(async (options: { vault?: string; json?: boolean; mode?: EngineMode }) => {
      try {
        const result = await engineLifecycle(action, options.vault, options.mode);
        io.out(
          options.json
            ? JSON.stringify(result)
            : result.state === "running"
              ? `Engine 运行中（${result.mode === "resident" ? "常驻" : "临时"}，端口 ${result.port}，进程 ${result.pid}）`
              : "Engine 已停止。离线期间的时点按各计划的补偿策略处理。",
        );
      } catch (error) {
        if (!(error instanceof ConnectError)) throw error;
        io.err(error.message);
        code = error.exitCode;
      }
    });
  }

  program
    .command("call <capability>")
    .description("通用能力调用")
    .option("--input-json <json>", "输入 JSON", "{}")
    .addOption(
      new Option("--input-file <path>", "从 UTF-8 文件读取 JSON，- 表示标准输入（与 --input-json 互斥）").conflicts(
        "inputJson",
      ),
    )
    .option("--vault <path>", "Vault 路径")
    .addOption(explicitEngine())
    .option("--intent-key <key>", "在支持的能力中用原意图键提交或重试")
    .option("--json", "输出 CapabilityResult JSON")
    .action(
      async (
        capability: string,
        o: {
          inputJson: string;
          inputFile?: string;
          vault?: string;
          engine?: string;
          json?: boolean;
          intentKey?: string;
        },
      ) => {
        let text = o.inputJson;
        if (o.inputFile !== undefined) {
          const file = await readCallFile(o.inputFile);
          if ("error" in file) {
            io.err(file.error);
            code = 2;
            return;
          }
          text = file.text;
        }
        let input: unknown;
        try {
          input = JSON.parse(text);
        } catch {
          io.err(`${o.inputFile === undefined ? "--input-json" : "--input-file"} 不是合法 JSON`);
          code = 2;
          return;
        }
        const intent = CapabilityIntentKeySchema.optional().safeParse(o.intentKey);
        if (!intent.success) {
          const r = render({ ok: false, error: errors.invalidInput("执行意图键不符合要求").toJSON() }, o.json === true);
          io.out(r.out);
          code = r.code;
          return;
        }
        try {
          const conn = await connectCapabilityEndpoint(o.vault, o.engine);
          const r = render(await callCapability(conn, capability, input, intent.data), o.json === true);
          io.out(r.out);
          code = r.code;
        } catch (e) {
          if (e instanceof ConnectError) {
            io.err(e.message);
            code = e.exitCode;
          } else throw e;
        }
      },
    );

  program
    .command("operation [operationId]")
    .description("查询本入口提交的持久操作")
    .option("--capability <name>", "原能力名")
    .option("--intent-key <key>", "原意图键")
    .option("--vault <path>", "Vault 路径")
    .addOption(explicitEngine())
    .option("--json", "输出 CapabilityResult JSON")
    .action(
      async (
        operationId: string | undefined,
        o: { capability?: string; intentKey?: string; vault?: string; engine?: string; json?: boolean },
      ) => {
        const lookup = CapabilityOperationLookupSchema.safeParse({
          ...(operationId && { operationId }),
          ...(o.capability && { capability: o.capability }),
          ...(o.intentKey && { intentKey: o.intentKey }),
        });
        try {
          const result = lookup.success
            ? await readCapabilityOperation(await connectCapabilityEndpoint(o.vault, o.engine), lookup.data)
            : { ok: false as const, error: errors.invalidInput("传入操作标识，或一起传入能力名和原意图键").toJSON() };
          const shown = render(result, o.json === true);
          io.out(shown.out);
          code = shown.code;
        } catch (error) {
          if (!(error instanceof ConnectError)) throw error;
          io.err(error.message);
          code = error.exitCode;
        }
      },
    );

  program
    .command("vault")
    .description("Vault 命令")
    .command("info")
    .option("--vault <path>")
    .option("--json")
    .action(async (o: { vault?: string; json?: boolean }) => {
      try {
        const conn = await connect(o.vault);
        const r = render(await callCapability(conn, "vault.info", {}), o.json === true);
        io.out(r.out);
        code = r.code;
      } catch (e) {
        if (e instanceof ConnectError) {
          io.err(e.message);
          code = e.exitCode;
        } else throw e;
      }
    });

  type Shortcut = (
    conn: CapabilityConnection,
    options: Record<string, unknown>,
    args: string[],
    intentKey: string | undefined,
  ) => Promise<CapabilityResult<unknown>>;
  const shortcut = (
    cmd: Command,
    capability: string | Shortcut,
    build: (opts: Record<string, unknown>, args: string[]) => unknown = () => ({}),
  ) => {
    cmd
      .option("--vault <path>", "Vault 路径")
      .option("--json", "输出 CapabilityResult JSON")
      .action(async (...a: unknown[]) => {
        const command = a[a.length - 1] as Command;
        const opts = command.opts() as Record<string, unknown>;
        const args = a.slice(0, -2) as string[];
        const intent = CapabilityIntentKeySchema.optional().safeParse(opts["intentKey"]);
        if (!intent.success) {
          const r = render(
            { ok: false, error: errors.invalidInput("--intent-key 无效").toJSON() },
            opts["json"] === true,
          );
          io.out(r.out);
          code = r.code;
          return;
        }
        try {
          const conn = await connectCapabilityEndpoint(
            opts["vault"] as string | undefined,
            opts["engine"] as string | undefined,
          );
          const result =
            typeof capability === "string"
              ? await callCapability(conn, capability, build(opts, args), intent.data)
              : await capability(conn, opts, args, intent.data);
          const r = render(result, opts["json"] === true);
          io.out(r.out);
          code = r.code;
        } catch (e) {
          if (e instanceof ConnectError) {
            io.err(e.message);
            code = e.exitCode;
          } else throw e;
        }
      });
  };

  const ssh = program.command("ssh").description("在客户端机器分块读写 SSH 文件");
  shortcut(
    ssh
      .command("upload <local-path> <remote-path>")
      .description("上传客户端文件，重用原意图键可核对续传")
      .requiredOption("--session <id>", "当前主体的 SSH 文件会话")
      .requiredOption("--intent-key <key>", "保留并重用上传意图键")
      .addOption(explicitEngine())
      .option("--expected-revision <revision>", "核对原目标修订后覆盖"),
    (conn, opts, [localPath, remotePath], intentKey) =>
      uploadSshFile(conn, {
        localPath: localPath!,
        remotePath: remotePath!,
        fileSessionId: opts["session"] as string,
        intentKey: intentKey!,
        ...(opts["expectedRevision"] !== undefined && { expectedRevision: opts["expectedRevision"] as string }),
      }),
  );
  shortcut(
    ssh
      .command("download <remote-path> <local-path>")
      .description("验证有界块后发布客户端文件")
      .requiredOption("--session <id>", "当前主体的 SSH 文件会话")
      .addOption(explicitEngine())
      .option("--overwrite", "确认替换客户端文件"),
    async (conn, opts, [remotePath, localPath]) => {
      const controller = new AbortController();
      const interrupt = () => controller.abort();
      process.on("SIGINT", interrupt);
      try {
        const result = await downloadSshFile(conn, {
          localPath: localPath!,
          remotePath: remotePath!,
          fileSessionId: opts["session"] as string,
          overwrite: opts["overwrite"] === true,
          signal: controller.signal,
        });
        downloadInterrupted = controller.signal.aborted && !result.ok;
        return result;
      } finally {
        process.removeListener("SIGINT", interrupt);
      }
    },
  );
  shortcut(
    ssh.command("cancel-upload <transfer-id>").description("取消并收回尚未发布的上传").addOption(explicitEngine()),
    "ssh.transfers.upload.cancel",
    (_opts, [transferId]) => ({ transferId }),
  );
  shortcut(program.command("plugins").description("插件").command("list"), "plugins.list", () => ({}));
  shortcut(
    program.command("capabilities").description("能力发现").command("list").addOption(explicitEngine()),
    discoverCapabilities,
  );
  shortcut(program.command("notes").description("笔记").command("list"), "notes.list", () => ({}));
  const tasks = program.command("tasks").description("任务");
  const folder = (value: unknown) => (value === "root" ? null : value);
  shortcut(
    tasks
      .command("list")
      .addOption(new Option("--category <c>", "全部、可做、自身截止是今天、已完成").choices(TaskCategorySchema.options))
      .option("--status <s>", "open|completed（可用逗号分隔多个）")
      .option("--type <t>", "human|agent")
      .option("--tag <tags>", "标签，逗号分隔，全部匹配")
      .option("--query <text>", "搜索标题、正文和分类路径")
      .option("--folder <folderId|root>", "限定分类，root 默认只查根目录直属任务")
      .option("--include-descendants", "包含所选分类的子孙"),
    "tasks.list",
    (o) => ({
      ...(o["category"] ? { category: o["category"] } : {}),
      ...(o["folder"] === undefined ? {} : { folderId: folder(o["folder"]) }),
      ...(o["includeDescendants"] ? { includeDescendants: true } : {}),
      ...(o["query"] ? { query: o["query"] } : {}),
      ...(o["status"]
        ? {
            status: String(o["status"])
              .split(",")
              .map((x) => x.trim())
              .filter(Boolean),
          }
        : {}),
      ...(o["type"] ? { type: o["type"] } : {}),
      ...(o["tag"]
        ? {
            tags: String(o["tag"])
              .split(",")
              .map((x) => x.trim())
              .filter(Boolean),
          }
        : {}),
    }),
  );
  shortcut(
    tasks
      .command("create")
      .description("新建未完成的人工待办")
      .requiredOption("--title <t>")
      .option("--due <date>", "截止日期，YYYY-MM-DD")
      .option("--folder <folderId|root>", "归入指定分类，默认根目录")
      .option("--prerequisite <id...>", "直接前置任务 ID，可重复指定")
      .option("--intent-key <key>", "重试时沿用同一个稳定意图键"),
    "tasks.create",
    (o) => ({
      title: o["title"],
      ...(o["due"] ? { due: o["due"] } : {}),
      ...(o["folder"] === undefined ? {} : { folderId: folder(o["folder"]) }),
      ...(o["prerequisite"] ? { prerequisiteIds: o["prerequisite"] } : {}),
    }),
  );
  shortcut(
    tasks
      .command("status <id> <status>")
      .description("将任务设为 open 或 completed")
      .option(
        "--confirm-early-completion <json>",
        "用户已确认的完整 waitingReasons JSON 数组（含 ID），变化后须重新确认",
      )
      .option("--expected-version <version>", "原任务版本，默认为当前版本")
      .option("--intent-key <key>", "与 --expected-version 同用，重试时沿用原值"),
    async (conn, o, [id, status], intentKey) => {
      let confirmEarlyCompletion: string[] | undefined;
      if (o["confirmEarlyCompletion"] !== undefined) {
        try {
          confirmEarlyCompletion = TaskEarlyCompletionDisclosure.shape.reasons.parse(
            JSON.parse(String(o["confirmEarlyCompletion"])),
          );
        } catch {
          return {
            ok: false,
            error: errors
              .invalidInput("--confirm-early-completion 需传入已确认的非空 waitingReasons JSON 数组")
              .toJSON(),
          };
        }
      }
      let expectedVersion = o["expectedVersion"];
      if (intentKey && !expectedVersion)
        return { ok: false, error: errors.invalidInput("--intent-key 需与 --expected-version 一起使用").toJSON() };
      if (expectedVersion === undefined) {
        const current = await callCapability(conn, "tasks.read", { id });
        if (!current.ok) return current;
        expectedVersion = (current.data as { version: string }).version;
      }
      return callCapability(
        conn,
        "tasks.setStatus",
        { id, status, expectedVersion, ...(confirmEarlyCompletion && { confirmEarlyCompletion }) },
        intentKey,
      );
    },
  );

  try {
    await program.parseAsync(argv, { from: "user" });
  } catch (e) {
    if (e instanceof CommanderError) return e.exitCode === 0 ? 0 : 2;
    throw e;
  }
  return downloadInterrupted ? 130 : code;
}
