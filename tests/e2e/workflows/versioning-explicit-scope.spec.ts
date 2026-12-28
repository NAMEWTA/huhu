import { expect, test, type Page } from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ledgerBusinessDayRange, type LedgerRecord } from "../../../packages/contracts/src/ledger.js";
import type { McpSource, McpSourceView } from "../../../packages/contracts/src/mcp-routing.js";
import { BookList, type Book } from "../../../plugins/ledger/src/shared/books.js";
import type { AccountsView, RecordsPage } from "../../../plugins/ledger/src/shared/entries.js";
import { ScopeSendReceipt } from "../../../plugins/versioning/src/shared/sync-scope-confirmation.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { openOwnedApp as openApp, rmTree, withPluginChoices } from "../helpers/launch.js";
import { clickGitAction } from "../helpers/versioning-response.js";

const ledgerListCodes = new Set([
  "INVALID_INPUT",
  "NOT_FOUND",
  "VERSION_CONFLICT",
  "READ_ONLY_VAULT",
  "PLUGIN_DISABLED",
  "CAPABILITY_NOT_FOUND",
  "CAPABILITY_NOT_EXPOSED",
  "PERMISSION_DENIED",
  "ENGINE_CLOSING",
  "INTERNAL",
]);

function ledgerListDiagnostic(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  // Parse only the bridge's error envelope locally; never publish its message or details.
  const envelope = /^page\.evaluate: Error:\s*(\{[^\n]*\})/.exec(message) ?? /^(\{[^\n]*\})$/.exec(message);
  if (envelope) {
    try {
      const result = JSON.parse(envelope[1]!);
      if (ledgerListCodes.has(result.code)) {
        const status = result.details?.httpStatus;
        const source = [400, 401, 403, 404, 409, 429, 500, 503].includes(status) ? "http" : "capability";
        return source + " " + result.code;
      }
    } catch {
      // A partial response cannot establish a known capability error.
    }
  }
  if (
    /page\.evaluate:.*(?:Target closed|Execution context was destroyed|Target page, context or browser has been closed)/i.test(
      message,
    )
  )
    return "renderer OTHER";
  if (/Failed to fetch|NetworkError|fetch failed/i.test(message)) return "transport OTHER";
  if (/SyntaxError|Unexpected token.*JSON|Unexpected end of JSON input/i.test(message)) return "response-json OTHER";
  return "unclassified OTHER";
}

async function readBooks(page: Page): Promise<BookList> {
  let raw: unknown;
  try {
    // The actual bridge requires input even for an empty schema.
    raw = await call<unknown>(page, "ledger.books.list", {});
  } catch (error) {
    throw Error("A22_LEDGER_LIST_DIAGNOSTIC " + ledgerListDiagnostic(error));
  }
  const result = BookList.safeParse(raw);
  if (!result.success) throw Error("A22_LEDGER_LIST_DIAGNOSTIC result-schema OTHER");
  return result.data;
}

const portableNamespace = "k02_device_scope";
async function sourceBindings(page: Page) {
  const view = await call<{ sources: McpSourceView[] }>(page, "mcp.sources.list", {});
  return view.sources
    .map(({ source, approved }) => ({
      namespace: source.namespace,
      id: source.sourceId,
      enabled: source.enabled,
      approved,
    }))
    .sort((a, b) => a.namespace.localeCompare(b.namespace));
}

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
  const gitBytes = (root: string, ...args: string[]) =>
    execFileSync("git", ["-C", root, "-c", "commit.gpgsign=false", ...args], {
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, ...env, GIT_OPTIONAL_LOCKS: "0" },
    });
  const git = (root: string, ...args: string[]) =>
    gitBytes(root, ...args)
      .toString("utf8")
      .trimEnd();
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
  return { directory, remote, env, git, gitBytes, prepare, fingerprint };
}
async function scopeSendDiagnostic(
  page: Page,
  local: ReturnType<typeof fixture>,
  selected: ScopeSendReceipt["selection"],
) {
  const ui = await page
    .getByTestId("sync-scope-draft")
    .evaluate(
      (panel) => {
        const receipt = panel.querySelector('[data-testid="sync-scope-receipt"]')?.textContent ?? "";
        if (receipt.includes("远端已回读并确认")) return "confirmed";
        if (receipt.includes("本次在发送前拒绝")) return "not-sent";
        if (receipt.includes("发送结果尚未确认")) return "unknown";
        const statuses = Array.from(panel.querySelectorAll('[role="status"]'), (node) => node.textContent ?? "").join(
          " ",
        );
        const alerts = Array.from(panel.querySelectorAll('[role="alert"]'), (node) => node.textContent ?? "").join(" ");
        if (statuses.includes("已确认发送，正在核对")) return "sending";
        if (alerts.includes("发送回执未返回")) return "refreshing";
        if (alerts.includes("本次没有可核对")) return "no-original";
        return alerts ? "other-alert" : "absent";
      },
      undefined,
      { timeout: 500 },
    )
    .catch(() => "unavailable");
  let receipt: ScopeSendReceipt | null | undefined;
  let receiptPhase = "unavailable";
  let code = "OTHER";
  try {
    const raw = await call<unknown>(page, "sync.scope.receipt", {}, undefined, 1500);
    const parsed = ScopeSendReceipt.nullable().safeParse(raw);
    if (parsed.success) {
      receipt = parsed.data;
      receiptPhase = receipt?.phase ?? "absent";
      code = "NONE";
    } else {
      receiptPhase = "invalid";
      code = "RESULT_SCHEMA";
    }
  } catch (error) {
    code = ledgerListDiagnostic(error).split(" ")[1] ?? "OTHER";
  }
  const binding = receipt
    ? receipt.ref === scopeRef &&
      receipt.remote === local.remote &&
      receipt.selection.includeLedgerRecords === selected.includeLedgerRecords &&
      receipt.selection.includeLedgerAttachments === selected.includeLedgerAttachments &&
      receipt.selection.includeMcpPortable === selected.includeMcpPortable
      ? "matches"
      : "mismatch"
    : "unknown";
  const expected = receipt ? (receipt.previous === null ? "initial" : "other-prior") : "unknown";
  let tip = "unavailable";
  try {
    // Read only the case-owned local bare repository. No second send,
    // durable readback update, external endpoint or raw Git output.
    const actual = execFileSync("git", ["-C", local.remote, "for-each-ref", "--format=%(objectname)", scopeRef], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 1500,
      maxBuffer: 4096,
      env: { ...process.env, ...local.env, GIT_OPTIONAL_LOCKS: "0" },
    }).trim();
    if (!actual) tip = "absent";
    else if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(actual)) tip = "invalid";
    else if (!receipt || binding !== "matches") tip = "present-unbound";
    else if (actual === receipt.candidate) tip = "candidate";
    else if (actual === receipt.previous) tip = "prior";
    else tip = "different";
  } catch {
    // An unavailable local observation cannot prove remote state.
  }
  return [ui, receiptPhase, binding, expected, tip, code].join(" ");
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
    // A declaration must really exist on A. Registration is disabled by default:
    // no source is approved, enabled, checked or executed in this journey.
    expect(await sourceBindings(first.page)).toEqual([]);
    const seed = await call<McpSource>(first.page, "mcp.sources.create", {
      displayName: "K02 仅本机的工具来源",
      namespace: portableNamespace,
      configuration: { transport: "stdio", command: process.execPath, args: ["--version"], environment: {} },
    });
    expect(seed).toMatchObject({ namespace: portableNamespace, revision: 1, enabled: false });
    expect(await sourceBindings(first.page)).toEqual([
      { namespace: portableNamespace, id: seed.sourceId, enabled: false, approved: false },
    ]);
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
    const allBooks = (await readBooks(first.page)).books;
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
    await clickGitAction(first.page.getByTestId("sync-scope-inspect"), "sync.scope.preview");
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
    await clickGitAction(first.page.getByTestId("sync-scope-inspect"), "sync.scope.preview");
    await expect(first.page.getByTestId("sync-scope-planned")).toContainText(".huhu/mcp-portable/sources.json");
    await clickGitAction(first.page.getByTestId("sync-scope-prepare"), "sync.scope.prepare");
    const approved = first.page.getByTestId("sync-scope-confirmation");
    await expect(approved).toContainText(scopeRef);
    await expect(approved).toContainText(local.remote);
    await expect(approved).toContainText("尚未存在");
    await expect(approved).toContainText(manifestFile);
    await expect(approved).not.toContainText(attachmentMarker);
    expect(local.git(local.remote, "for-each-ref", "--format=%(refname)", "refs/huhu")).toBe("");
    await first.page.getByTestId("sync-scope-confirm-send").click();
    try {
      await expect(first.page.getByTestId("sync-scope-receipt")).toContainText("远端已回读并确认", { timeout: 90_000 });
    } catch (failure) {
      throw new Error(
        "A22_SCOPE_SEND_DIAGNOSTIC " +
          (await scopeSendDiagnostic(first.page, local, {
            includeLedgerRecords: true,
            includeLedgerAttachments: false,
            includeMcpPortable: true,
          })),
        { cause: failure },
      );
    }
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
    expect(portable).toEqual({
      format: 1,
      sources: [{ namespace: portableNamespace, transport: "stdio" }],
    });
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
    const oldBooks = (await readBooks(second.page)).books.length;
    const targetBindings = await sourceBindings(second.page);
    expect(targetBindings).toEqual([]);
    const targetBoard = local.fingerprint(second.vault);

    await enterScope(second.page);
    await second.page.getByTestId("sync-scope-receive-open").click();
    expect(local.git(second.vault, "for-each-ref", "--format=%(refname)", "refs/huhu")).toBe("");
    await clickGitAction(second.page.getByTestId("sync-scope-receive-preview"), "sync.scope.receive.preview");
    const received = second.page.getByTestId("sync-scope-receive-result");
    await expect(received).toContainText(tip, { timeout: 90_000 });
    await expect(received).toContainText(book.id);
    const receivedSource = received.getByTestId("sync-scope-received-mcp").getByRole("listitem");
    await expect(receivedSource).toHaveCount(1);
    await expect(receivedSource).toContainText(portableNamespace);
    await expect(receivedSource).toContainText("stdio");
    await expect(receivedSource).toContainText("重新配置与授权");
    await expect(received).toContainText("重新配置与授权");
    expect(await sourceBindings(second.page)).toEqual(targetBindings);
    const chosen = received.getByTestId("sync-scope-received-book").filter({ hasText: book.id });
    await chosen.getByTestId("sync-scope-receive-book").click();
    await expect(second.page.getByTestId("sync-scope-native-preview")).toContainText("1 条流水");
    await expect(second.page.getByTestId("sync-scope-native-preview")).toContainText("0 份凭证");
    await second.page.getByTestId("sync-scope-restore-cancel").click();
    await expect(second.page.getByTestId("sync-scope-native-preview")).toHaveCount(0);
    expect((await readBooks(second.page)).books).toHaveLength(oldBooks);
    await chosen.getByTestId("sync-scope-receive-book").click();
    await second.page.getByTestId("sync-scope-restore-name").fill("设备A快照的新账本");
    await second.page.getByTestId("sync-scope-restore-confirm").click();
    await expect(second.page.getByTestId("sync-scope-restore-done")).toContainText("设备A快照的新账本", {
      timeout: 90_000,
    });
    const books = (await readBooks(second.page)).books;
    expect(books).toHaveLength(oldBooks + 1);
    const imported = books.find(({ name }) => name === "设备A快照的新账本")!;
    expect(imported).toBeDefined();
    expect(imported.id).not.toBe(book.id);
    expect(imported.id).not.toBe(existing.id);
    const importedState = JSON.parse(readFileSync(path.join(second.vault, bookPath(imported.id)), "utf8"));
    expect(JSON.stringify(importedState)).toContain(accountRecord);
    expect(importedState.attachments).toEqual([]);
    expect(readFileSync(path.join(second.vault, bookPath(existing.id)))).toEqual(existingBytes);
    expect(await sourceBindings(second.page)).toEqual(targetBindings);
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

test("A22 K02 原生Desktop独立附件不自动关联，再明确正文和附件同意后新设备恢复真实凭证原件及关联", async () => {
  test.setTimeout(240_000);
  const local = fixture();
  const bytes = Buffer.from("K02 second independent synthetic receipt\noriginal bytes preserved\n");
  const title = "K02 完整附件合成流水";
  const sourceName = "A22 合成附件账本";
  const importedName = "B设备保留旧账本并收取完整凭证";
  const attachmentHash = createHash("sha256").update(bytes).digest("hex");
  let first: Awaited<ReturnType<typeof openApp>> | undefined;
  let second: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    first = await openApp(
      local.env,
      withPluginChoices({ versioning: true, ledger: true, mcp: true }, (vault) => local.prepare(vault, true)),
    );
    await engineReady(first.page);
    await call(first.page, "sync.update", { remote: local.remote, branch: "main", mode: "off" });
    const book = await createBook(first.page, sourceName);
    const accounts = await call<AccountsView>(first.page, "ledger.accounts.list", { bookId: book.id });
    const record = await call<LedgerRecord>(first.page, "ledger.records.create", {
      bookId: book.id,
      expectedRevision: accounts.book.revision,
      intentKey: randomUUID(),
      title,
      record: {
        type: "expense",
        accountId: accounts.accounts[0]!.id,
        amountMinor: "3400",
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
      fileName: "独立原件.txt",
      mediaType: "text/plain",
      base64: bytes.toString("base64"),
    });
    const sourceAttachment = ".huhu/ledger/books/" + book.id + "/attachments/" + attachment.id;
    const originalBody = readFileSync(path.join(first.vault, bookPath(book.id)));
    const originalIndex = readFileSync(path.join(first.vault, ledgerIndex));
    const originalRepo = local.fingerprint(first.vault);
    const sourceBooks = (await readBooks(first.page)).books;
    const oldMain = local.git(local.remote, "rev-parse", "refs/heads/main");
    const config = await call(first.page, "sync.get", {});

    await enterScope(first.page);
    let scope = first.page.getByTestId("sync-scope-draft");
    const receipt = first.page.getByTestId("sync-scope-receipt");
    const approved = first.page.getByTestId("sync-scope-confirmation");
    for (const checkbox of await scope.getByRole("checkbox").all()) await expect(checkbox).not.toBeChecked();
    await scope.getByRole("checkbox", { name: "账本附件原件", exact: true }).check();
    await clickGitAction(first.page.getByTestId("sync-scope-inspect"), "sync.scope.preview");
    const planned = first.page.getByTestId("sync-scope-planned");
    await expect(planned).toContainText(sourceAttachment);
    await expect(planned).not.toContainText(bookPath(book.id));
    await clickGitAction(first.page.getByTestId("sync-scope-prepare"), "sync.scope.prepare");
    await expect(approved).toContainText("尚未存在");
    await expect(approved).toContainText(sourceAttachment);
    await expect(approved).not.toContainText(bookPath(book.id));
    expect(local.git(local.remote, "for-each-ref", "--format=%(refname)", "refs/huhu")).toBe("");
    await first.page.getByTestId("sync-scope-confirm-send").click();
    try {
      await expect(receipt).toContainText("远端已回读并确认", { timeout: 90_000 });
    } catch (failure) {
      throw new Error(
        "A22_SCOPE_SEND_DIAGNOSTIC " +
          (await scopeSendDiagnostic(first.page, local, {
            includeLedgerRecords: false,
            includeLedgerAttachments: true,
            includeMcpPortable: false,
          })),
        { cause: failure },
      );
    }
    const firstTip = local.git(local.remote, "rev-parse", scopeRef);
    await expect(receipt).toContainText(firstTip);
    expect(local.git(local.remote, "ls-tree", "-r", "--name-only", firstTip).split("\n").sort()).toEqual(
      [manifestFile, sourceAttachment].sort(),
    );
    expect(local.gitBytes(local.remote, "cat-file", "blob", firstTip + ":" + sourceAttachment)).toEqual(bytes);
    expect(local.git(local.remote, "rev-parse", "refs/heads/main")).toBe(oldMain);
    expect(local.fingerprint(first.vault)).toEqual(originalRepo);

    // Even this source device already owns the corresponding ledger. Receiving
    // a snapshot consisting of an isolated attachment must not associate or
    // restore anything into it without a complete owner-approved snapshot.
    await first.page.getByTestId("sync-scope-receive-open").click();
    await clickGitAction(first.page.getByTestId("sync-scope-receive-preview"), "sync.scope.receive.preview");
    const received = first.page.getByTestId("sync-scope-receive-result");
    await expect(received).toContainText(firstTip, { timeout: 90_000 });
    const orphan = received.getByTestId("sync-scope-received-book").filter({ hasText: book.id });
    await expect(orphan).toContainText("仅独立凭证");
    await expect(orphan).toContainText("孤立凭证不能自动关联或恢复");
    await expect(orphan.getByTestId("sync-scope-receive-book")).toBeDisabled();
    expect((await readBooks(first.page)).books).toEqual(sourceBooks);
    expect(readFileSync(path.join(first.vault, bookPath(book.id)))).toEqual(originalBody);
    expect(readFileSync(path.join(first.vault, ledgerIndex))).toEqual(originalIndex);
    await first.page.getByTestId("sync-scope-receive-back").click();
    scope = first.page.getByTestId("sync-scope-draft");
    for (const checkbox of await scope.getByRole("checkbox").all()) await expect(checkbox).not.toBeChecked();

    // New, separate explicit approval. The confirmed old OID must become the
    // actual parent; no ordinary ref update and no unintended portable or
    // local-profile bytes are included.
    await scope.getByRole("checkbox", { name: "账本正文", exact: true }).check();
    await scope.getByRole("checkbox", { name: "账本附件原件", exact: true }).check();
    await clickGitAction(first.page.getByTestId("sync-scope-inspect"), "sync.scope.preview");
    await expect(planned).toContainText(bookPath(book.id));
    await expect(planned).toContainText(sourceAttachment);
    await clickGitAction(first.page.getByTestId("sync-scope-prepare"), "sync.scope.prepare");
    await expect(approved).toContainText(firstTip);
    await expect(approved).toContainText(scopeRef);
    await expect(approved).toContainText(local.remote);
    await expect(approved).toContainText(sourceAttachment);
    expect(local.git(local.remote, "rev-parse", scopeRef)).toBe(firstTip);
    await first.page.getByTestId("sync-scope-confirm-send").click();
    await expect.poll(() => local.git(local.remote, "rev-parse", scopeRef), { timeout: 90_000 }).not.toBe(firstTip);
    const fullTip = local.git(local.remote, "rev-parse", scopeRef);
    await expect(receipt).toContainText(fullTip, { timeout: 90_000 });
    await expect(receipt).toContainText("远端已回读并确认");
    expect(local.git(local.remote, "rev-parse", fullTip + "^")).toBe(firstTip);
    expect(local.git(local.remote, "ls-tree", "-r", "--name-only", fullTip).split("\n").sort()).toEqual(
      [manifestFile, ledgerIndex, ...sourceBooks.map(({ id }) => bookPath(id)), sourceAttachment].sort(),
    );
    expect(local.gitBytes(local.remote, "cat-file", "blob", fullTip + ":" + sourceAttachment)).toEqual(bytes);
    const stored = JSON.parse(local.git(local.remote, "show", fullTip + ":" + bookPath(book.id)));
    expect(stored.attachments).toHaveLength(1);
    expect(stored.attachments[0]).toMatchObject({ id: attachment.id, sha256: attachmentHash });
    expect(stored.records).toHaveLength(1);
    expect(stored.records[0].attachmentIds).toEqual([attachment.id]);
    expect(stored.importReceipts).toEqual([]);
    expect(local.git(local.remote, "rev-parse", "refs/heads/main")).toBe(oldMain);
    expect(local.fingerprint(first.vault)).toEqual(originalRepo);
    expect(await call(first.page, "sync.get", {})).toEqual(config);
    expect(readFileSync(path.join(first.vault, bookPath(book.id)))).toEqual(originalBody);
    expect(readFileSync(path.join(first.vault, sourceAttachment))).toEqual(bytes);
    await first.close();
    first = undefined;

    second = await openApp(
      local.env,
      withPluginChoices({ versioning: true, ledger: true, mcp: true }, (vault) => local.prepare(vault, false)),
    );
    await engineReady(second.page);
    await call(second.page, "sync.update", { remote: local.remote, branch: "main", mode: "off" });
    const existing = await createBook(second.page, "目标本机的既有真实账本");
    const existingBytes = readFileSync(path.join(second.vault, bookPath(existing.id)));
    const existingBooks = (await readBooks(second.page)).books;
    const before = local.fingerprint(second.vault);
    await enterScope(second.page);
    await second.page.getByTestId("sync-scope-receive-open").click();
    await clickGitAction(second.page.getByTestId("sync-scope-receive-preview"), "sync.scope.receive.preview");
    const receivedFull = second.page.getByTestId("sync-scope-receive-result");
    await expect(receivedFull).toContainText(fullTip, { timeout: 90_000 });
    const selected = receivedFull.getByTestId("sync-scope-received-book").filter({ hasText: book.id });
    await expect(selected).toContainText("1 个凭证");
    await selected.getByTestId("sync-scope-receive-book").click();
    const nativePreview = second.page.getByTestId("sync-scope-native-preview");
    await expect(nativePreview).toContainText("1 条流水");
    await expect(nativePreview).toContainText("1 份凭证");
    expect((await readBooks(second.page)).books).toEqual(existingBooks);
    await second.page.getByTestId("sync-scope-restore-name").fill(importedName);
    await second.page.getByTestId("sync-scope-restore-confirm").click();
    await expect(second.page.getByTestId("sync-scope-restore-done")).toContainText(importedName, { timeout: 90_000 });
    const after = (await readBooks(second.page)).books;
    expect(after).toHaveLength(existingBooks.length + 1);
    const imported = after.find(({ name }) => name === importedName)!;
    expect(imported).toBeDefined();
    expect(imported.id).not.toBe(book.id);
    expect(imported.id).not.toBe(existing.id);
    const importedState = JSON.parse(readFileSync(path.join(second.vault, bookPath(imported.id)), "utf8"));
    expect(JSON.stringify(importedState)).toContain(title);
    expect(importedState.attachments).toHaveLength(1);
    expect(importedState.records).toHaveLength(1);
    const mapped = importedState.attachments[0];
    expect(mapped.id).not.toBe(attachment.id);
    expect(mapped).toMatchObject({ fileName: "独立原件.txt", sha256: attachmentHash, size: bytes.length });
    expect(importedState.records[0].attachmentIds).toEqual([mapped.id]);
    expect(readFileSync(path.join(second.vault, ".huhu/ledger/books", imported.id, "attachments", mapped.id))).toEqual(
      bytes,
    );
    const publicRows = await call<RecordsPage>(second.page, "ledger.records.list", { bookId: imported.id });
    expect(publicRows.rows).toHaveLength(1);
    expect(publicRows.rows[0]!.record).toMatchObject({
      bookId: imported.id,
      attachmentIds: [mapped.id],
      amountMinor: "3400",
    });
    expect(readFileSync(path.join(second.vault, bookPath(existing.id)))).toEqual(existingBytes);
    expect(await call(second.page, "sync.scope.restore.pointer", {})).toBeNull();
    expect(local.fingerprint(second.vault)).toEqual(before);
    expect(local.git(second.vault, "for-each-ref", "--format=%(refname)", "refs/huhu")).toBe("");
    expect(local.git(local.remote, "rev-parse", scopeRef)).toBe(fullTip);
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
