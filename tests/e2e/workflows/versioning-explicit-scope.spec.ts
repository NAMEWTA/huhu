import { expect, test, type Page } from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ledgerBusinessDayRange, type LedgerRecord } from "../../../packages/contracts/src/ledger.js";
import type { Book, BookList } from "../../../plugins/ledger/src/shared/books.js";
import type { AccountsView } from "../../../plugins/ledger/src/shared/entries.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { openApp, rmTree, withPluginChoices } from "../helpers/launch.js";

const scopeRef = "refs/huhu/explicit-scope-v1/" + createHash("sha256").update("main").digest("hex");
const manifestFile = ".huhu/explicit-scope/v1/manifest.json";
const ledgerIndex = ".huhu/ledger/books.json";
const bookPath = (id: string) => ".huhu/ledger/books/" + id + "/state.json";
const accountRecord = "K02 合成账本跨设备凭证";
const attachmentMarker = "K02 synthetic attached bytes remain local";

function fixture() {
  const directory = mkdtempSync(path.join(tmpdir(), "huhu-explicit-git-scope-e2e-"));
  const remote = path.join(directory, "peer.git");
  mkdirSync(remote);
  const empty = path.join(directory, "empty-git-config");
  writeFileSync(empty, "");
  const env = {
    GIT_CONFIG_GLOBAL: empty,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_COUNT: "0",
    GIT_CONFIG_PARAMETERS: undefined,
    GIT_ALLOW_PROTOCOL: "file",
  };
  const git = (root: string, ...args: string[]) =>
    execFileSync("git", ["-C", root, "-c", "commit.gpgsign=false", ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, ...env, GIT_OPTIONAL_LOCKS: "0" },
    }).trimEnd();
  git(remote, "init", "--bare", "-q", "--initial-branch=main", "--template=");
  const prepare = (vault: string, source: boolean) => {
    // The product UI will never get authority to push ordinary paths here.
    writeFileSync(path.join(vault, ".gitignore"), ".huhu/\n");
    writeFileSync(
      path.join(vault, "ordinary.md"),
      source ? "source regular Git fixture" : "target existing worktree fixture",
    );
    git(vault, "init", "-q", "--initial-branch=main", "--template=");
    git(vault, "config", "user.name", "K02 fixture");
    git(vault, "config", "user.email", "k02-fixture@example.invalid");
    git(vault, "add", "--", "ordinary.md", ".gitignore");
    git(vault, "commit", "-qm", "ordinary fixture main");
    git(vault, "remote", "add", "origin", remote);
    if (source) git(vault, "push", "--quiet", "origin", "HEAD:refs/heads/main");
  };
  const fingerprint = (vault: string) => ({
    head: git(vault, "rev-parse", "HEAD"),
    index: readFileSync(path.join(vault, ".git", "index")),
    config: readFileSync(path.join(vault, ".git", "config")),
    ordinary: readFileSync(path.join(vault, "ordinary.md")),
  });
  return { directory, remote, env, git, prepare, fingerprint };
}
async function enterScope(page: Page) {
  await engineReady(page);
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.getByRole("button", { name: "版本历史", exact: true }).first().click();
  await page.getByTestId("versioning-nav-sync").click();
  await page.getByTestId("sync-scope-open").click();
  await expect(page.getByTestId("sync-scope-draft")).toBeVisible();
}
async function createBook(page: Page, name: string) {
  return call<Book>(page, "ledger.books.create", {
    name,
    defaultCurrency: "CNY",
    firstAccount: { name: "合成银行账户" },
  });
}

test("A22 K02 原生Desktop双Vault串行：显式脱附财务资料真实Git收发、UI取消到新账本恢复，普通Git及旧账本均保全", async () => {
  test.setTimeout(240_000);
  const local = fixture();
  let first: Awaited<ReturnType<typeof openApp>> | undefined;
  let second: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    // Only the test-created local file protocol is allowed; no user config,
    // real account data, cloud endpoints or installed credential helpers.
    first = await openApp(
      local.env,
      withPluginChoices({ versioning: true, ledger: true, mcp: true }, (vault) => local.prepare(vault, true)),
    );
    await engineReady(first.page);
    await call(first.page, "sync.update", { remote: local.remote, branch: "main", mode: "off" });
    const book = await createBook(first.page, "A22 来源合成账本");
    const accounts = await call<AccountsView>(first.page, "ledger.accounts.list", { bookId: book.id });
    const record = await call<LedgerRecord>(first.page, "ledger.records.create", {
      bookId: book.id,
      expectedRevision: accounts.book.revision,
      intentKey: randomUUID(),
      title: accountRecord,
      record: {
        type: "expense",
        accountId: accounts.accounts[0]!.id,
        amountMinor: "1234",
        currency: "CNY",
        occurredAt: ledgerBusinessDayRange(accounts.businessDate, accounts.zone).from,
        categoryId: null,
        tagIds: [],
        attachmentIds: [],
        payee: null,
        memo: null,
      },
    });
    const current = await call<AccountsView>(first.page, "ledger.accounts.list", { bookId: book.id });
    const attachment = await call<{ id: string }>(first.page, "ledger.attachments.upload", {
      bookId: book.id,
      expectedRevision: current.book.revision,
      recordId: record.id,
      recordRevision: record.revision,
      fileName: "合成凭证.txt",
      mediaType: "text/plain",
      base64: Buffer.from(attachmentMarker).toString("base64"),
    });
    const allBooks = (await call<BookList>(first.page, "ledger.books.list")).books;
    const attachmentPath = ".huhu/ledger/books/" + book.id + "/attachments/" + attachment.id;
    const settings = await call<{ exclude: string[] }>(first.page, "sync.get", {});
    await call(first.page, "sync.update", { exclude: [...settings.exclude, attachmentPath] });
    const sourceBoard = local.fingerprint(first.vault);
    const originalBody = readFileSync(path.join(first.vault, bookPath(book.id)));
    const originalIndex = readFileSync(path.join(first.vault, ledgerIndex));
    const oldMain = local.git(local.remote, "rev-parse", "refs/heads/main");

    await enterScope(first.page);
    const scope = first.page.getByTestId("sync-scope-draft");
    for (const checkbox of await scope.getByRole("checkbox").all()) await expect(checkbox).not.toBeChecked();
    await scope.getByRole("checkbox", { name: "账本正文", exact: true }).check();
    await scope.getByRole("checkbox", { name: "账本附件原件", exact: true }).check();
    await first.page.getByTestId("sync-scope-inspect").click();
    await expect(first.page.getByTestId("sync-scope-planned")).toContainText(bookPath(book.id));
    await expect(first.page.getByTestId("sync-scope-skipped")).toContainText(attachmentPath);
    await expect(first.page.getByTestId("sync-scope-result")).toContainText("现有排除规则命中本次账本凭证");
    await first.page.getByTestId("sync-scope-prepare").click();
    await expect(scope.getByRole("alert")).toContainText("尚未发送任何资料");
    await expect(first.page.getByTestId("sync-scope-confirmation")).toHaveCount(0);
    await first.page.getByTestId("sync-scope-cancel").click();
    await expect(first.page.getByTestId("sync-scope-draft")).toHaveCount(0);
    expect(local.git(local.remote, "for-each-ref", "--format=%(refname)", "refs/huhu")).toBe("");
    expect(local.fingerprint(first.vault)).toEqual(sourceBoard);
    await first.page.getByTestId("sync-scope-open").click();
    for (const checkbox of await scope.getByRole("checkbox").all()) await expect(checkbox).not.toBeChecked();

    await scope.getByRole("checkbox", { name: "账本正文", exact: true }).check();
    await scope.getByRole("checkbox", { name: /MCP 可移植声明/ }).check();
    await first.page.getByTestId("sync-scope-inspect").click();
    await expect(first.page.getByTestId("sync-scope-planned")).toContainText(".huhu/mcp-portable/sources.json");
    await first.page.getByTestId("sync-scope-prepare").click();
    const approved = first.page.getByTestId("sync-scope-confirmation");
    await expect(approved).toContainText(scopeRef);
    await expect(approved).toContainText(local.remote);
    await expect(approved).toContainText("尚未存在");
    await expect(approved).toContainText(manifestFile);
    await expect(approved).not.toContainText(attachmentMarker);
    expect(local.git(local.remote, "for-each-ref", "--format=%(refname)", "refs/huhu")).toBe("");
    await first.page.getByTestId("sync-scope-confirm-send").click();
    await expect(first.page.getByTestId("sync-scope-receipt")).toContainText("远端已回读并确认", { timeout: 90_000 });
    const tip = local.git(local.remote, "rev-parse", scopeRef);
    expect(local.git(local.remote, "rev-parse", "refs/heads/main")).toBe(oldMain);
    const files = local.git(local.remote, "ls-tree", "-r", "--name-only", tip).split("\n").sort();
    expect(files).toEqual(
      [manifestFile, ledgerIndex, ...allBooks.map(({ id }) => bookPath(id)), ".huhu/mcp-portable/sources.json"].sort(),
    );
    expect(files).not.toContain(attachmentPath);
    const detached = JSON.parse(local.git(local.remote, "show", tip + ":" + bookPath(book.id)));
    expect(JSON.stringify(detached)).toContain(accountRecord);
    expect(detached.attachments).toEqual([]);
    expect(detached.records.every((item: { attachmentIds: string[] }) => item.attachmentIds.length === 0)).toBe(true);
    expect(detached.importReceipts).toEqual([]);
    const portable = JSON.parse(local.git(local.remote, "show", tip + ":.huhu/mcp-portable/sources.json"));
    expect(portable.format).toBe(1);
    expect(
      portable.sources.every(
        (row: Record<string, unknown>) => Object.keys(row).sort().join(",") === "namespace,transport",
      ),
    ).toBe(true);
    expect(local.fingerprint(first.vault)).toEqual(sourceBoard);
    expect(readFileSync(path.join(first.vault, bookPath(book.id)))).toEqual(originalBody);
    expect(readFileSync(path.join(first.vault, ledgerIndex))).toEqual(originalIndex);
    expect(readFileSync(path.join(first.vault, attachmentPath), "utf8")).toBe(attachmentMarker);
    await first.close();
    first = undefined;

    // The receiver has an independently initialized ordinary repository and
    // its own pre-existing ledger. No source app or local source Vault remains.
    second = await openApp(
      local.env,
      withPluginChoices({ versioning: true, ledger: true, mcp: true }, (vault) => local.prepare(vault, false)),
    );
    await engineReady(second.page);
    await call(second.page, "sync.update", { remote: local.remote, branch: "main", mode: "off" });
    const existing = await createBook(second.page, "B设备本机已存在账本");
    const existingBytes = readFileSync(path.join(second.vault, bookPath(existing.id)));
    const oldBooks = (await call<BookList>(second.page, "ledger.books.list")).books.length;
    const targetBoard = local.fingerprint(second.vault);

    await enterScope(second.page);
    await second.page.getByTestId("sync-scope-receive-open").click();
    expect(local.git(second.vault, "for-each-ref", "--format=%(refname)", "refs/huhu")).toBe("");
    await second.page.getByTestId("sync-scope-receive-preview").click();
    const received = second.page.getByTestId("sync-scope-receive-result");
    await expect(received).toContainText(tip, { timeout: 90_000 });
    await expect(received).toContainText(book.id);
    await expect(received).toContainText("重新配置与授权");
    const chosen = received.getByTestId("sync-scope-received-book").filter({ hasText: book.id });
    await chosen.getByTestId("sync-scope-receive-book").click();
    await expect(second.page.getByTestId("sync-scope-native-preview")).toContainText("1 条流水");
    await expect(second.page.getByTestId("sync-scope-native-preview")).toContainText("0 份凭证");
    await second.page.getByTestId("sync-scope-restore-cancel").click();
    await expect(second.page.getByTestId("sync-scope-native-preview")).toHaveCount(0);
    expect((await call<BookList>(second.page, "ledger.books.list")).books).toHaveLength(oldBooks);
    await chosen.getByTestId("sync-scope-receive-book").click();
    await second.page.getByTestId("sync-scope-restore-name").fill("设备A快照的新账本");
    await second.page.getByTestId("sync-scope-restore-confirm").click();
    await expect(second.page.getByTestId("sync-scope-restore-done")).toContainText("设备A快照的新账本", {
      timeout: 90_000,
    });
    const books = (await call<BookList>(second.page, "ledger.books.list")).books;
    expect(books).toHaveLength(oldBooks + 1);
    const imported = books.find(({ name }) => name === "设备A快照的新账本")!;
    expect(imported).toBeDefined();
    expect(imported.id).not.toBe(book.id);
    expect(imported.id).not.toBe(existing.id);
    const importedState = JSON.parse(readFileSync(path.join(second.vault, bookPath(imported.id)), "utf8"));
    expect(JSON.stringify(importedState)).toContain(accountRecord);
    expect(importedState.attachments).toEqual([]);
    expect(readFileSync(path.join(second.vault, bookPath(existing.id)))).toEqual(existingBytes);
    expect(await call(second.page, "sync.scope.restore.pointer", {})).toBeNull();
    expect(local.fingerprint(second.vault)).toEqual(targetBoard);
    expect(local.git(second.vault, "for-each-ref", "--format=%(refname)", "refs/huhu")).toBe("");
    expect(local.git(local.remote, "rev-parse", scopeRef)).toBe(tip);
    expect(local.git(local.remote, "rev-parse", "refs/heads/main")).toBe(oldMain);
  } finally {
    try {
      await first?.close();
    } finally {
      try {
        await second?.close();
      } finally {
        rmTree(local.directory);
      }
    }
  }
});
