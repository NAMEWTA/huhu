import {
  AccessKeyPurposeSchema,
  PublicHostConfigSchema,
  type AccessKeyPurpose,
  type PublicHostConfig,
  type PublicHostStatus,
} from "@huhu/contracts";
import { initializeServerCredentials } from "@huhu/engine/server-credentials";
import { Command, Option } from "commander";
import { connectHostControl } from "../connect.js";

interface HostOptions {
  vault?: string;
  json?: boolean;
}
type Client = Awaited<ReturnType<typeof connectHostControl>>;
type PrintedResult = { data: unknown; text: string; failed?: boolean };

export function hostConfigFromOptions(
  current: PublicHostConfig | null,
  options: { listen?: string; publicOrigin?: string; clearPublicOrigin?: boolean; enable?: boolean; disable?: boolean },
): PublicHostConfig {
  let bind = current?.bind ?? "127.0.0.1";
  let port = current?.port ?? 0;
  if (options.listen !== undefined) {
    const match = /^(?:\[([^\]]+)\]|([^:\s]+)):(\d+)$/.exec(options.listen);
    if (!match) throw new Error("--listen 需要 IPv4:端口 或 [IPv6]:端口");
    bind = match[1] ?? match[2]!;
    port = Number(match[3]);
  }
  const publicOrigin = options.clearPublicOrigin ? undefined : (options.publicOrigin ?? current?.publicOrigin);
  const result = PublicHostConfigSchema.safeParse({
    enabled: options.disable ? false : options.enable || (current?.enabled ?? true),
    bind,
    port,
    ...(publicOrigin !== undefined && { publicOrigin }),
  });
  if (!result.success) throw new Error("请检查监听 IP、浏览器可用的端口和公开 HTTP(S) 根 Origin");
  return result.data;
}

function hostResult(status: PublicHostStatus): PrintedResult {
  switch (status.state) {
    case "running":
      return {
        data: status,
        text: [
          "公开 Host 正在监听",
          ...new Set([
            ...(status.publicOrigin ? [status.publicOrigin] : []),
            ...status.addresses.map((entry) => entry.url),
          ]),
        ].join("\n"),
      };
    case "error":
      return { data: status, text: status.message, failed: true };
    case "stopped":
      return { data: status, text: status.reason === "not-configured" ? "公开 Host 尚未配置" : "公开 Host 已停止" };
    default:
      return { data: status, text: status.state === "starting" ? "公开 Host 正在启动" : "公开 Host 正在关闭" };
  }
}

export function registerHostCommands(
  program: Command,
  io: { out(line: string): void; err(line: string): void },
  fail: (code: number) => void,
): void {
  if (process.platform === "linux") {
    program
      .command("serve")
      .description("在当前进程为指定 Vault 运行工作台和公开 Host")
      .requiredOption("--vault <path>", "Vault 目录")
      .option("--listen <address>", "IPv4:端口 或 [IPv6]:端口")
      .option("--public-origin <origin>", "部署使用的公开根 Origin")
      .option("--state-dir <dir>", "Vault 外的私有服务状态目录")
      .action(async (options: { vault: string; listen?: string; publicOrigin?: string; stateDir?: string }) => {
        try {
          const config = hostConfigFromOptions(null, options);
          const overrides =
            options.listen !== undefined || options.publicOrigin !== undefined
              ? {
                  enabled: true,
                  ...(options.listen !== undefined && { bind: config.bind, port: config.port }),
                  ...(config.publicOrigin && { publicOrigin: config.publicOrigin }),
                }
              : undefined;
          const { serve } = await import("@huhu/engine/serve");
          await serve(
            {
              vaultPath: options.vault,
              ...(options.stateDir !== undefined && { stateDir: options.stateDir }),
              ...(overrides && { overrides }),
            },
            (status) => io.out(JSON.stringify(status)),
          );
        } catch (error) {
          io.err(error instanceof Error ? error.message : String(error));
          fail(1);
        }
      });
  }
  const outputOptions = (cmd: Command) => cmd.option("--vault <path>", "Vault 路径").option("--json", "输出 JSON");
  async function execute(options: HostOptions, action: (client: Client) => Promise<PrintedResult>) {
    try {
      const result = await action(await connectHostControl(options.vault));
      io.out(options.json ? JSON.stringify(result.data) : result.text);
      if (result.failed) fail(1);
    } catch (error) {
      io.err(error instanceof Error ? error.message : String(error));
      fail(1);
    }
  }

  const host = program.command("host").description("管理本机 Host");
  host
    .command("init-credentials")
    .description("为无桌面服务创建私有模块凭据根文件")
    .option("--state-dir <dir>", "位于 Vault 外的私有状态绝对路径")
    .action((options: { stateDir?: string }) => {
      try {
        initializeServerCredentials(options.stateDir);
        io.out("服务凭据根文件已创建，请将其与私有状态目录一起备份。");
      } catch (error) {
        io.err(error instanceof Error ? error.message : String(error));
        fail(1);
      }
    });
  outputOptions(host.command("status").description("查看公开 Host 的实际监听状态")).action((options: HostOptions) =>
    execute(options, async (client) => hostResult(await client.status())),
  );
  outputOptions(host.command("configure").description("保存公开 Host 设置并应用到当前 Engine"))
    .option("--listen <address>", "监听 IP 和端口，例如 0.0.0.0:8080 或 [::1]:8080")
    .option("--public-origin <url>", "公开访问的 HTTP(S) 根地址")
    .addOption(new Option("--clear-public-origin", "清除反向代理根地址").conflicts("publicOrigin"))
    .option("--enable", "开启监听")
    .addOption(new Option("--disable", "关闭监听").conflicts("enable"))
    .action((options: HostOptions & Parameters<typeof hostConfigFromOptions>[1]) =>
      execute(options, async (client) => {
        if (
          !options.listen &&
          options.publicOrigin === undefined &&
          !options.clearPublicOrigin &&
          !options.enable &&
          !options.disable
        )
          throw new Error("请指定要修改的 Host 设置");
        const current = await client.status();
        return hostResult(await client.configure(hostConfigFromOptions(current.requested, options)));
      }),
    );

  const access = program.command("access").description("管理当前 Vault 的访问 Key");
  outputOptions(access.command("list").description("列出 Key 的名称、用途与创建时间")).action((options: HostOptions) =>
    execute(options, async (client) => {
      const keys = await client.list();
      return {
        data: keys,
        text: keys.length
          ? keys.map((key) => [key.id, key.purpose, key.name, key.createdAt].join("\t")).join("\n")
          : "尚无访问 Key",
      };
    }),
  );
  outputOptions(access.command("create").description("签发访问 Key，明文仅在此处显示一次"))
    .requiredOption("--name <name>", "Key 名称")
    .addOption(
      new Option("--purpose <purpose>", "工作台或开放工具")
        .choices(AccessKeyPurposeSchema.options)
        .makeOptionMandatory(),
    )
    .action((options: HostOptions & { name: string; purpose: AccessKeyPurpose }) =>
      execute(options, async (client) => {
        const key = await client.create({ name: options.name, purpose: options.purpose });
        const usage =
          key.purpose === "tool"
            ? "将此 Tool Key 作为 HUHU_ACCESS_KEY 或 MCP Bearer 使用。"
            : (key.url ?? "开启公开 Host 后可在工作台输入此 Web Key。");
        return { data: key, text: [key.id, key.token, usage].join("\n") };
      }),
    );
  outputOptions(access.command("revoke <keyId>").description("撤销 Key 并终止对应会话")).action(
    (id: string, options: HostOptions) =>
      execute(options, async (client) => {
        const result = await client.revoke(id);
        return { data: result, text: result.revoked ? "访问 Key 已撤销" : "未找到此访问 Key", failed: !result.revoked };
      }),
  );
}
