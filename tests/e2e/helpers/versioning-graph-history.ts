import { expect, type Locator } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { initGraphRepository, runGraphGit } from "../../../packages/ui/test/commit-graph-fixture.js";

export const current = "中文 稿.md";
export const slow = "slow.md";
export const marker = "迟到正文不可回闪";
export const oldPath = ".agents/hidden.md";
export const newPath = "renamed.md";
export const secret = "合成受保护内容";

export function seedHistory(root: string) {
  const git = initGraphRepository(root);
  git("config", "core.autocrlf", "false");
  const write = (file: string, body: string | Buffer) => writeFileSync(join(root, file), body);
  write(current, "未获取的祖先\n");
  git("add", "--", current);
  git("commit", "-qm", "未获取的祖先");
  const missing = git("rev-parse", "HEAD");
  mkdirSync(join(root, ".agents"));
  write(oldPath, secret);
  write(current, "浅边界旧稿\n");
  git("add", "--", oldPath, current);
  git("commit", "-qm", "浅边界");
  const boundary = git("rev-parse", "HEAD");
  git("mv", "--", oldPath, newPath);
  write(current, "选中提交新稿\n");
  write(slow, marker + "\n");
  write("cover.png", Buffer.from([0, 255, 34]));
  write("large.txt", "x".repeat(96 * 1024 + 1));
  git("add", "--", current, slow, "cover.png", "large.txt");
  git("commit", "-qm", "分离版本");
  expect(git("diff", "--name-status", "-M", boundary, "HEAD")).toContain(`R100\t${oldPath}\t${newPath}`);
  return { missing, boundary, head: git("rev-parse", "HEAD") };
}

export function snapshot(vault: string, shallow = true) {
  const git = (...args: string[]) => runGraphGit(vault, ["--no-optional-locks", ...args]);
  const digest = (file: string) =>
    createHash("sha256")
      .update(readFileSync(join(vault, file)))
      .digest("hex");
  return {
    head: git("rev-parse", "HEAD"),
    branch: git("rev-parse", "--abbrev-ref", "HEAD"),
    refs: git("show-ref"),
    index: digest(".git/index"),
    shallow: shallow ? digest(".git/shallow") : null,
    tracked: git("ls-files", "--stage", "-z"),
    files: [current, slow, newPath, "cover.png", "large.txt", "draft.md"].map(digest),
  };
}

// Hold the real, decoded result. Delaying the HTTP request alone lets the browser
// cancel it on selection change and never exercises a late successful read.
export async function holdFile(details: Locator, head: string) {
  return details.evaluateHandle(
    (pane, { head, slow, marker }) => {
      const decode = Response.prototype.json;
      const gate = Promise.withResolvers<void>();
      let heldAt: number | undefined;
      let delivered = false;
      let flashed = false;
      const observer = new MutationObserver(() => {
        if (pane.textContent?.includes(marker)) flashed = true;
      });
      observer.observe(pane, { childList: true, subtree: true, characterData: true });
      Response.prototype.json = async function (this: Response) {
        const result = await decode.call(this);
        const data = result?.data;
        if (
          this.url.endsWith("/api/v1/call") &&
          result?.ok &&
          data?.kind === "file" &&
          data.id === head &&
          data.path === slow &&
          data.after?.text === marker + "\n"
        ) {
          heldAt = performance.now();
          await gate.promise;
          delivered = true;
        }
        return result;
      };
      return {
        ready: () => heldAt !== undefined && performance.now() - heldAt >= 500,
        async finish() {
          Response.prototype.json = decode;
          gate.resolve();
          await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
          observer.disconnect();
          return { delivered, flashed, connected: pane.isConnected };
        },
      };
    },
    { head, slow, marker },
  );
}
