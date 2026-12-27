import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { HuhuError, errors } from "@huhu/contracts";
import { canSendAuthentication } from "../shared/git-auth.js";
import { askpassCommand, openAskpass, scrubEnvironment } from "./askpass.js";
import type { GitRunner, GitResult } from "./git.js";
import {
  authenticationFailed,
  httpTarget,
  isSyncAuthError,
  toolRemote,
  SyncAuthFailure,
  type GitLogin,
  type GitRemoteCredentials,
} from "./remote-auth.js";
import type { SyncConfig } from "./sync-config-store.js";
import type { KnowledgeSyncPolicy } from "./sync-content.js";
import type { HeadNetwork, NetworkAuth } from "./sync-contract.js";

/**
 * 只回答针对配置主机（HUHU_GIT_HOST，含端口）的提示：被重定向到别的主机（含名字相似的主机）时不交出令牌。
 * git 的提示形如 `Username for 'https://host:port': ` / `Password for 'https://user@host:port': `。
 */
export const POSIX_ASKPASS = `#!/bin/sh
q="'"
url="\${1#*$q}"
url="\${url%%$q*}"
rest="\${url#*://}"
rest="\${rest%%/*}"
host="\${rest##*@}"
want="$(printf %s "$HUHU_GIT_HOST" | tr 'A-Z' 'a-z')"
got="$(printf %s "$host" | tr 'A-Z' 'a-z')"
[ -n "$got" ] && [ "$got" = "$want" ] || exit 1
case "$1" in
  Username*) printf %s "$HUHU_GIT_USER" ;;
  *) printf %s "$HUHU_GIT_TOKEN" ;;
esac
`;

/** Original Git egress only. VaultSync retains the authentic authority,
 * target/revision reads, operation queue, Safe lock and outcome ownership.
 * Constructing this owner does not acquire credentials, start a subprocess,
 * or read repository state. Existing transport calls retain those duties. */
export class SyncTransport {
  constructor(
    private readonly root: string,
    private readonly git: GitRunner,
    private readonly credentials: GitRemoteCredentials | undefined,
    private readonly knowledgeSync: (() => KnowledgeSyncPolicy) | undefined,
  ) {}

  private async authenticatedGit(
    target: string,
    args: string[],
    login: GitLogin,
    signal: AbortSignal,
    runner = this.git,
    finalAuthorize?: () => void,
  ) {
    if (process.platform === "win32") {
      const askpass = await openAskpass(target, login);
      try {
        return await runner.run([...askpass.args, ...args], {
          env: askpass.env,
          signal,
          privateNetwork: true,
          beforeStart: finalAuthorize,
        });
      } finally {
        askpass.close();
      }
    }
    const dir = mkdtempSync(path.join(os.tmpdir(), "huhu-askpass-")); // 0700
    try {
      const script = path.join(dir, "askpass.sh");
      writeFileSync(script, POSIX_ASKPASS, { mode: 0o700 });
      const command = askpassCommand(target, script);
      return await runner.run([...command.args, ...args], {
        beforeStart: finalAuthorize,
        env: {
          ...command.env,
          HUHU_GIT_USER: login.username,
          HUHU_GIT_TOKEN: login.token,
          HUHU_GIT_HOST: new URL(target).host,
        },
        signal,
        privateNetwork: true,
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  async network(
    config: SyncConfig,
    auth: NetworkAuth | null,
    signal: AbortSignal,
    source?: string,
    tool = false,
    headNetwork?: HeadNetwork,
    beforeSend?: () => void | Promise<void>,
    runner = this.git,
    invocation?: (remote: string) => string[],
    finalAuthorize?: () => void,
  ): Promise<GitResult> {
    if (!this.knowledgeSync && existsSync(path.join(this.root, ".huhu", "knowledge")))
      throw errors.permissionDenied("知识授权已启用，当前 Git 同步需要受控导出");
    const headRemote = headNetwork ? "huhu-head-" + headNetwork.id : undefined;
    // Explicit pushurl keeps Git's pushInsteadOf from selecting a different target.
    const headConfig = headRemote
      ? [
          "-c",
          "remote." + headRemote + ".url=" + config.remote,
          "-c",
          "remote." + headRemote + ".pushurl=" + config.remote,
        ]
      : [];
    const args = (remote: string) => {
      if (invocation) return [...headConfig, ...invocation(remote)];
      if (headNetwork?.operation === "read")
        return [...headConfig, "ls-remote", "--refs", remote, "refs/heads/" + config.branch];
      if (headNetwork?.operation === "hydrate")
        return [
          ...headConfig,
          "fetch",
          "--quiet",
          "--no-tags",
          "--no-recurse-submodules",
          "--no-write-fetch-head",
          remote,
          "refs/heads/" + config.branch,
        ];
      return source
        ? [
            ...headConfig,
            "push",
            "--quiet",
            "--no-follow-tags",
            "--recurse-submodules=no",
            remote,
            source + ":refs/heads/" + config.branch,
          ]
        : ["fetch", "--quiet", "--prune", remote, "+refs/heads/*:refs/remotes/origin/*"];
    };
    if (headRemote) {
      // Both directions must resolve to the configured target; do not rewrite origin/pushurl.
      const normalize = (value: string) => httpTarget(value) ?? value;
      // Git remote get-url does not recognize a command-only remote on all supported Git versions.
      // Validate its exact configured values and let ls-remote resolve the command-only fetch URL.
      for (const setting of ["url", "pushurl"]) {
        const urls = (
          await runner.run([...headConfig, "config", "--get-all", "remote." + headRemote + "." + setting], {
            signal,
            privateNetwork: true,
          })
        ).stdout
          .trim()
          .split(/\r?\n/);
        if (urls.length !== 1 || normalize(urls[0]!) !== normalize(config.remote))
          throw errors.invalidInput("Git 实际远端地址与纯推送目标不符");
      }
      const resolved = (
        await runner.run([...headConfig, "ls-remote", "--get-url", headRemote], { signal, privateNetwork: true })
      ).stdout.trim();
      if (normalize(resolved) !== normalize(config.remote))
        throw errors.invalidInput("Git 实际远端地址与纯推送目标不符");
      const named = (await runner.run(["remote"], { signal, privateNetwork: true })).stdout.trim().split(/\r?\n/);
      // A manual preview may target a newly selected repository. Only the disposable
      // remote uses it. Keep both directions of the existing origin bound until confirmation.
      const prior = headNetwork?.operation === "send" ? undefined : headNetwork?.priorOrigin;
      if (prior !== undefined && named.includes("origin") !== (prior !== null))
        throw errors.versionConflict("Git origin");
      if (named.includes("origin")) {
        for (const push of [false, true]) {
          const urls = (
            await runner.run(["remote", "get-url", "--all", ...(push ? ["--push"] : []), "origin"], {
              signal,
              privateNetwork: true,
            })
          ).stdout
            .trim()
            .split(/\r?\n/);
          if (urls.length !== 1 || normalize(urls[0]!) !== normalize(prior ?? config.remote))
            throw errors.invalidInput("Git origin 的实际地址与同步配置不符");
        }
      }
    }
    if (!auth) {
      const command = args(headRemote ?? (tool ? toolRemote(config.remote) : "origin"));
      if (beforeSend) await beforeSend();
      if (headRemote) {
        return runner.run(command, {
          beforeStart: finalAuthorize,
          signal,
          privateNetwork: true,
          ...(invocation
            ? { env: { ...scrubEnvironment(), GIT_ALLOW_PROTOCOL: path.isAbsolute(config.remote) ? "file" : "ssh" } }
            : {}),
        });
      }
      if (tool) {
        return runner.run(command, {
          beforeStart: finalAuthorize,
          env: { ...scrubEnvironment(), GIT_ALLOW_PROTOCOL: "ssh" },
          signal,
          privateNetwork: true,
        });
      }
      return runner.run(command, { signal, beforeStart: finalAuthorize });
    }
    const { scope, summary } = auth;
    const target = scope.target;
    const settings = (key: string, value: string) => ["-c", `${key}=${value}`];
    const networkArgs = [
      ...settings("credential.helper", ""),
      ...settings("core.askPass", ""),
      ...settings("credential.useHttpPath", "true"),
      ...settings(`credential.${target}.useHttpPath`, "true"),
      ...settings(`http.${target}.followRedirects`, "false"),
      ...settings("http.followRedirects", "false"),
      ...settings(`http.${target}.sslVerify`, "true"),
      ...settings("http.extraHeader", ""),
      ...settings(`http.${target}.extraHeader`, ""),
      ...settings(`http.${target}.proxy`, ""),
      ...settings(`http.${target}.cookieFile`, ""),
      ...settings(`http.${target}.saveCookies`, "false"),
      ...args(headRemote ?? target),
    ];
    try {
      if (!headRemote) {
        const urls = await runner.run(["remote", "get-url", "--all", ...(source ? ["--push"] : []), "origin"], {
          signal,
          privateNetwork: true,
        });
        const effective = urls.stdout.trim().split(/\r?\n/);
        if (effective.length !== 1 || httpTarget(effective[0]!) !== target)
          throw authenticationFailed("target-mismatch");
      }
      if (summary.revision && summary.state !== "unconfigured") {
        if (!canSendAuthentication(target)) throw authenticationFailed("insecure-target");
        if (summary.state !== "configured") throw authenticationFailed(summary.state);
        await beforeSend?.();
        return await this.credentials!.use(target, (login) =>
          this.authenticatedGit(target, networkArgs, login, signal, runner, finalAuthorize),
        );
      } else {
        await beforeSend?.();
        return await runner.run(networkArgs, {
          beforeStart: finalAuthorize,
          env: { ...scrubEnvironment(), GIT_ASKPASS: "", GIT_ALLOW_PROTOCOL: new URL(target).protocol.slice(0, -1) },
          signal,
          privateNetwork: true,
        });
      }
    } catch (e) {
      if (e instanceof HuhuError && isSyncAuthError(e.code)) throw new SyncAuthFailure(e, scope);
      throw e;
    }
  }
}
