// A14 structural evidence for exact-source, non-release renderer builds only.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import {
  RENDERER_MANIFEST,
  loadRendererManifest,
  rendererAssetFile,
  rendererDigest,
  verifyRendererEntry,
} from "../../packages/contracts/src/renderer-assets.ts";
import { listRendererFiles } from "../../scripts/renderer-projection.mjs";

const product = "ad0cd1a7f82963f7c1d8f14cc969197c6865f101";
const git = (...args) => execFileSync("git", args, { encoding: "utf8", timeout: 15_000 }).trim();
const candidate = process.env.GITHUB_SHA;
const qaRoot = fs.realpathSync.native(process.env.GITHUB_WORKSPACE);
const runRoot = path.join(
  fs.realpathSync.native(process.env.RUNNER_TEMP),
  "h13-" + process.env.GITHUB_RUN_ID + "-" + process.env.GITHUB_RUN_ATTEMPT,
);
assert.match(candidate ?? "", /^[a-f0-9]{40}$/);
assert.equal(process.env.GITHUB_REF, "refs/heads/qa/workbench-delivery-a14-r27-r28-source-qualification-20261226");
assert.equal(git("-C", qaRoot, "rev-parse", "HEAD"), candidate);
assert.equal(git("-C", qaRoot, "show", "-s", "--format=%P", "HEAD"), product);
assert.equal(fs.realpathSync.native(process.cwd()), path.join(runRoot, "product"));
assert.equal(git("rev-parse", "HEAD"), product);
assert.equal(git("show", "-s", "--format=%T", "HEAD"), "9a4669bf576c7a4bb60d110feaf98ddc861e5451");
assert.equal(process.env.HUHU_QA_PUBLIC_DIR, path.join(runRoot, "public"));
assert(["--source-qualification", "--owner-projection-qualification", "--lint-set"].includes(process.argv[2]), "precommit owner qualification forbids full renderer or browser modes");
const output = process.env.HUHU_QA_PUBLIC_DIR;
assert(output && path.isAbsolute(output), "missing absolute owned evidence directory");
assert.equal(fs.realpathSync.native(output), output);
assert(fs.lstatSync(output).isDirectory());

const json = (filename) => JSON.parse(fs.readFileSync(filename, "utf8"));
// A14 source/supplier qualification is separate from immutable product evidence.
// Only the two reviewed public upstream pins may be fetched in the private
// hosted source stage. No user credentials or developer-directory fallback.
if (process.argv[2] === "--source-qualification") {
  const owned = path.join(runRoot, "s");
  const pinsRoot = path.join(owned, "a14-supplier-pins");
  const shadow = path.join(owned, "source-qualification");
  const stages = [];
  const checks = {};
  const before = {};
  const after = {};
  const changedFormat = [];
  const changedCanonical = [];
  const metaFiles = [
    "docs/upstream/ok-parity/vendor-replay.json",
    "docs/upstream/ok-parity/vendor-replay.patch.gz",
    "docs/upstream/ok-parity/source-file-catalog.jsonl.gz",
  ];
  const formatFiles = [
    "packages/editor/build/ok-scope-plugin.mjs",
    "packages/editor/src/ok/ok-globals.css",
    "packages/editor/test/source-view-ownership.test.ts",
    "scripts/check-ok-class-collisions.test.mjs",
    "scripts/check-ui-authors.mjs",
    "scripts/ok-css-build.mjs",
    "scripts/ui-author-vendor.test.mjs",
    "tests/e2e/workflows/notes-source-mode-first-use.spec.ts",
    "packages/editor/src/rich/RichMarkdownEditor.tsx",
    "packages/editor/src/rich/index.ts",
    "packages/editor/test/editor-navigation-event-ownership.test.ts",
    "packages/editor/test/hosted-property-row-demand-ownership.test.ts",
  ];
  const okRoot = "packages/editor/src/vendor/open-knowledge";
  const orcaRoot = "plugins/notes/src/vendor/orca/pdf";
  const oldSupplier = "bfc462ddd638179fb8c11e4a82ac285941d62a3d";
  const safe = (name) =>
    typeof name === "string" && !path.isAbsolute(name) && name.split("/").every(
      (part) => part && part !== "." && part !== ".." && part !== ".git" && !part.includes("\\") && !part.includes("\0"),
    );
  const digest = (bytes) => rendererDigest(bytes);
  const cap = 160 * 1024 * 1024;
  const state = (name) => fs.readFileSync(path.join(process.cwd(), name));
  function ownedDir(dir) {
    const st = fs.lstatSync(dir, { throwIfNoEntry: false });
    return !!st?.isDirectory() && !st.isSymbolicLink() &&
      fs.realpathSync.native(dir) === dir &&
      st.uid === process.getuid();
  }
  function reportExit(reason, passed) {
    fs.writeFileSync(path.join(output, "source-qualification.json"), JSON.stringify({
      scope: "canonical candidate output generation only; no product acceptance, builds or user journeys",
      precommitOnly: true, immutableSourceAccepted: false,
      product, candidate, expectedProductTree: git("show", "-s", "--format=%T", "HEAD"),
      checks, stages, formatBefore: before, formatAfter: after, changedFormat,
      changedCanonical, passed, reason,
    }, null, 2) + "\n", { flag: "wx" });
    process.exit(passed ? 0 : 1);
  }
  // Do not write unreviewed paths or raw log/stdout into the artifact.
  function writeCandidate(name, bytes) {
    assert([...formatFiles, ...metaFiles].includes(name));
    const file = path.join(output, "source-qualification-canonical", name);
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, bytes, { flag: "wx", mode: 0o600 });
  }
  // This is the sole public-network boundary. Both official URLs and both
  // exact commits have been reviewed. No user credential variables, HOME,
  // config, helper, redirects, submodule, tags, or moving refs are inherited.
  function upstreamGit(dir, args, env, input = undefined, timeout = 120000) {
    const started = performance.now();
    // Never give a string input with the output encoding sentinel "buffer".
    // The spawn API converts string stdin using that encoding on some Node
    // releases, before a Git process exists. Always transport bytes explicitly
    // and leave output encoding at its default Buffer.
    const stdin = input === undefined ? undefined : Buffer.isBuffer(input) ? input : Buffer.from(input, "utf8");
    let result;
    try {
      result = spawnSync("git", [
      "-c", "credential.helper=", "-c", "http.extraHeader=", "-c", "http.followRedirects=false",
       "-c", "gc.auto=0", "-c", "maintenance.auto=false",
      ...(args[0] === "fetch" && args.includes("--stdin") ? ["-c", "fetch.negotiationAlgorithm=noop"] : []),
      "-C", dir, ...args,
      ], { input: stdin, env, timeout, maxBuffer: cap });
    } catch (error) {
      const value = error && typeof error === "object" ? error : {};
      const known = new Set(["ERR_UNKNOWN_ENCODING", "ERR_INVALID_ARG_TYPE", "ERR_OUT_OF_RANGE", "ERR_INVALID_ARG_VALUE"]);
      stages.push({ id: "fixed-upstream-" + args[0], actualExit: null,
        elapsedMs: Math.round(performance.now() - started), stdinBytes: stdin?.length ?? 0,
        spawnThrown: known.has(value.code) ? value.code : value instanceof TypeError ? "TypeError" : value instanceof RangeError ? "RangeError" : "other" });
      throw new Error("fixed upstream launch failed");
    }
    const stdout = result.stdout ?? Buffer.alloc(0);
    const stderr = result.stderr ?? Buffer.alloc(0);
    stages.push({ id: "fixed-upstream-" + args[0], actualExit: result.status,
      elapsedMs: Math.round(performance.now() - started), stdinBytes: stdin?.length ?? 0,
      normalProcessExit: !result.error && !result.signal && Number.isInteger(result.status),
      stdoutSha256: digest(stdout), stderrSha256: digest(stderr) });
    assert(!result.error && !result.signal && result.status === 0);
    return stdout;
  }
  function bytesAt(commit, file) {
    assert(safe(file));
    return execFileSync("git", ["show", commit + ":" + file], { maxBuffer: cap, timeout: 30_000 });
  }
  const readName = (dir, file) => fs.readFileSync(path.join(dir, file));
  function shadowSet(file, bytes) {
    assert(safe(file));
    const absolute = path.join(shadow, file);
    fs.mkdirSync(path.dirname(absolute), { recursive: true, mode: 0o700 });
    fs.writeFileSync(absolute, bytes, { mode: 0o600 });
  }
  let active = "pinned-source-input";
  try {
    assert(ownedDir(owned));
    fs.mkdirSync(pinsRoot, { mode: 0o700 });
    const pinHome = path.join(pinsRoot, "home");
    fs.mkdirSync(pinHome, { mode: 0o700 });
    const pinTmp = path.join(pinsRoot, "tmp");
    fs.mkdirSync(pinTmp, { mode: 0o700 });
    const networkEnv = {
      PATH: process.env.PATH, HOME: pinHome, TMPDIR: pinTmp, TMP: pinTmp, TEMP: pinTmp,
      XDG_CONFIG_HOME: pinHome, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_SYSTEM: "/dev/null", GIT_CONFIG_COUNT: "0", GIT_TERMINAL_PROMPT: "0",
      GIT_ASKPASS: "/bin/false", SSH_ASKPASS: "/bin/false", GIT_ALLOW_PROTOCOL: "https",
      GIT_NO_REPLACE_OBJECTS: "1", GIT_NO_LAZY_FETCH: "1", GIT_OPTIONAL_LOCKS: "0",
    };
    const offlineEnv = { ...networkEnv, GIT_ALLOW_PROTOCOL: "file" };
    const pins = [
      { name: "ok", url: "https://github.com/inkeep/openknowledge.git", pin: "44a2e0a6acce5952da0764746e3693fded5025b4",
        tree: "1e3b6ed018b5d2145c7faf0e135ccdba4747aa08", expectedFiles: 7621, expectedEntries: 7985,
        ledger: "docs/upstream/ok-parity/vendor-replay.json", projected: 1525 },
      { name: "orca", url: "https://github.com/stablyai/orca.git", pin: "7041ea022826ec19d627cd3a129b665822e7bf0a",
        tree: "490138fe619f9d348d0d9c69a45bfd08f0ce51c9", expectedFiles: 39025, expectedEntries: 41882,
        ledger: "docs/upstream/ok-parity/orca-replay.json", projected: 11 },
    ];
    const catalog = gunzipSync(state(metaFiles[2])).toString("utf8").trimEnd().split("\n").map((line) => JSON.parse(line));
    assert.equal(catalog.length, pins.length);
    const pinDirs = {};
    checks.pinnedCatalog = [];
    pins.forEach((spec, index) => {
      // Retain completed and partial fixed-pin evidence if a later operation
      // fails. No pin is silently counted as complete.
      const proof = { name: spec.name, pin: spec.pin, expectedTree: spec.tree, complete: false };
      checks.pinnedCatalog.push(proof);
      active = "fixed-" + spec.name + "-source-fetch";
      const dir = path.join(pinsRoot, spec.name + ".git");
      fs.mkdirSync(dir, { mode: 0o700 });
      const run = (args, env = offlineEnv, input, timeout) => upstreamGit(dir, args, env, input, timeout);
      run(["init", "--bare", "--template=", "-q"]);
      run(["remote", "add", "origin", spec.url]);
      run(["config", "--local", "remote.origin.promisor", "true"]);
      run(["config", "--local", "remote.origin.partialclonefilter", "blob:none"]);
      assert.equal(run(["remote", "get-url", "origin"]).toString("utf8").trim(), spec.url);
      run(["fetch", "--depth=1", "--filter=blob:none", "--no-tags", "--no-recurse-submodules",
        "origin", spec.pin + ":refs/heads/pinned"], networkEnv);
      run(["symbolic-ref", "HEAD", "refs/heads/pinned"]);
      assert.equal(run(["for-each-ref", "--format=%(refname) %(objectname)"]).toString("utf8").trim(),
        "refs/heads/pinned " + spec.pin);
      active = "fixed-" + spec.name + "-pinned-tree";
      const actualTree = run(["rev-parse", "HEAD^{tree}"]).toString("utf8").trim();
      proof.fixedTreeMatches = actualTree === spec.tree;
      assert.equal(actualTree, spec.tree);
      active = "fixed-" + spec.name + "-complete-ordered-catalog";
      const rows = run(["ls-tree", "-rz", spec.pin]).toString("utf8").split("\0").filter(Boolean).map((row) => {
        const [meta, file] = row.split("\t");
        return [file, meta.split(" ")[2]];
      });
      assert.equal(catalog[index].upstreamCommit, spec.pin);
      assert.equal(rows.length, spec.expectedFiles);
      assert.deepEqual(rows, catalog[index].files.map(({ upstream, blob }) => [upstream, blob]));
      const allTreeRows = run(["ls-tree", "-rz", "-t", spec.pin]).toString("utf8").split("\0").filter(Boolean);
      assert.equal(allTreeRows.length, spec.expectedEntries);
      const treeIds = new Set([spec.tree, ...allTreeRows.map((row) => row.split("\t")[0].split(" "))
        .filter(([, kind]) => kind === "tree").map(([, , oid]) => oid)]);
      proof.catalog = { expectedFiles: spec.expectedFiles, observedFiles: rows.length,
        expectedDirectoryEntries: spec.expectedEntries, observedDirectoryEntries: allTreeRows.length,
        orderedPathAndBlobPairsExact: true, expectedUniqueTrees: treeIds.size };
      active = "fixed-" + spec.name + "-projection-contract";
      const objectMap = new Map(rows);
      const ledger = json(spec.ledger);
      assert.equal(ledger.upstreamCommit, spec.pin);
      const projected = ledger.files.filter((row) => row.upstream);
      assert.equal(projected.length, spec.projected);
      for (const row of projected) {
        assert.equal(objectMap.get(row.upstream), row.blob);
        assert.match(row.blob, /^[a-f0-9]{40}$/u);
      }
      const ids = [...new Set(projected.map((row) => row.blob))];
      const wanted = new Set(ids);
      proof.projected = { sourcePaths: projected.length, uniqueBlobIds: ids.length };
      proof.localObjectCensuses = [];
      proof.projectionStatus = [];
      function verifyLocalObjects(allowedBlobs, phase) {
        active = "fixed-" + spec.name + "-" + phase + "-local-object-census";
        const rows = run(["cat-file", "--batch-all-objects", "--batch-check=%(objectname) %(objecttype)"],
          offlineEnv).toString("utf8").trimEnd().split("\n").filter(Boolean);
        const known = new Set(["tree", "commit", "blob", "tag"]);
        const valid = [];
        let malformed = 0;
        for (const line of rows) {
          const [oid, type, ...extra] = line.split(" ");
          if (extra.length || !/^[a-f0-9]{40}$/u.test(oid) || !known.has(type)) { malformed++; continue; }
          valid.push([oid, type]);
        }
        const commits = valid.filter(([, kind]) => kind === "commit").map(([oid]) => oid);
        const observedTrees = new Set(valid.filter(([, kind]) => kind === "tree").map(([oid]) => oid));
        const observedBlobs = new Set(valid.filter(([, kind]) => kind === "blob").map(([oid]) => oid));
        const unexpected = valid.filter(([oid, kind]) => !(
          (kind === "tree" && treeIds.has(oid)) || (kind === "commit" && oid === spec.pin) ||
            (kind === "blob" && allowedBlobs.has(oid))
        ));
        const duplicateCount = valid.length - new Set(valid.map(([oid]) => oid)).size;
        const missingTrees = [...treeIds].filter((oid) => !observedTrees.has(oid)).length;
        const missingBlobs = [...allowedBlobs].filter((oid) => !observedBlobs.has(oid)).length;
        proof.localObjectCensuses.push({ phase, expectedCommitCount: 1, observedCommitCount: commits.length,
          fixedCommitObserved: commits.includes(spec.pin), expectedTrees: treeIds.size, observedTrees: observedTrees.size,
          missingTrees, expectedBlobs: allowedBlobs.size, observedBlobs: observedBlobs.size, missingBlobs,
          malformed, duplicateCount, unexpectedCount: unexpected.length,
          unexpectedSample: unexpected.slice(0, 8).map(([oid, type]) => ({ oid, type })) });
        assert.equal(malformed, 0);
        assert.equal(duplicateCount, 0);
        assert.deepEqual(commits, [spec.pin]);
        assert.equal(unexpected.length, 0);
        assert.equal(missingTrees, 0);
        assert.equal(missingBlobs, 0);
        return observedBlobs.size;
      }
      const initialBlobCount = verifyLocalObjects(new Set(), "initial");
      assert.equal(initialBlobCount, 0);
      const checkObjects = (phase) => {
        active = "fixed-" + spec.name + "-" + phase + "-projected-batch-status";
        const result = run(["cat-file", "--batch-check=%(objectname) %(objecttype)"], offlineEnv,
          Buffer.from(ids.join("\n") + "\n", "utf8")).toString("utf8").trimEnd().split("\n");
        const malformed = result.filter((row, i) => ![ids[i] + " blob", ids[i] + " missing"].includes(row)).length;
        proof.projectionStatus.push({ phase, expectedRows: ids.length, observedRows: result.length, malformed,
          missing: malformed || result.length !== ids.length ? null : result.filter((row) => row.endsWith(" missing")).length });
        assert.equal(result.length, ids.length);
        assert.equal(malformed, 0);
        return ids.filter((ident, j) => result[j] === ident + " missing");
      };
      const missing = checkObjects("initial");
      let batches = 0;
      active = "fixed-" + spec.name + "-projected-blob-prefetch";
      for (let from = 0; from < missing.length; from += 256) {
        // Explicit blob-only wants for the reviewed selected vendor projection,
        // never the entire upstream tree's blob set or automatic per-blob fetch.
        run(["fetch", "--filter=blob:none", "--no-tags", "--no-recurse-submodules",
          "--no-write-fetch-head", "--stdin", "origin"], networkEnv,
          Buffer.from(missing.slice(from, from + 256).join("\n") + "\n", "utf8"));
        batches++;
      }
      assert.deepEqual(checkObjects("final"), []);
      const finalBlobCount = verifyLocalObjects(wanted, "final");
      assert.equal(finalBlobCount, wanted.size);
      active = "fixed-" + spec.name + "-projected-content";
      const content = run(["cat-file", "--batch"], offlineEnv, Buffer.from(ids.join("\n") + "\n", "utf8"));
      let offset = 0;
      for (const ident of ids) {
        const newline = content.indexOf(10, offset);
        const [hash, kind, n] = content.toString("ascii", offset, newline).split(" ");
        const length = Number(n);
        assert.equal(hash, ident); assert.equal(kind, "blob");
        assert(Number.isSafeInteger(length) && length >= 0);
        const bytes = content.subarray(newline + 1, newline + 1 + length);
        assert.equal(bytes.length, length); assert.equal(content[newline + 1 + length], 10);
        assert.equal(createHash("sha1").update("blob " + length + "\0").update(bytes).digest("hex"), ident);
        offset = newline + length + 2;
      }
      assert.equal(offset, content.length);
      assert.equal(run(["remote", "get-url", "origin"]).toString("utf8").trim(), spec.url);
      assert.equal(run(["for-each-ref", "--format=%(refname) %(objectname)"]).toString("utf8").trim(),
        "refs/heads/pinned " + spec.pin);
      pinDirs[spec.name] = dir;
      Object.assign(proof, { tree: spec.tree, files: spec.expectedFiles, directoryEntries: spec.expectedEntries,
        orderedPathAndBlobPairsExact: true, uniqueProjected: ids.length,
        initiallyMissing: missing.length, initialBlobCount, finalBlobCount, fetchedBatches: batches,
        offlineProjectedObjectBytesVerified: true, complete: true });
    });
    active = "exact-shadow-materialization";
    fs.mkdirSync(shadow, { mode: 0o700 });
    const tracked = execFileSync("git", ["ls-tree", "-rz", "HEAD"], { encoding: "utf8", maxBuffer: cap, timeout: 30_000 })
      .split("\0").filter(Boolean).map((row) => {
        const [meta, file] = row.split("\t");
        const [mode, kind, blob] = meta.split(" ");
        return { mode, kind, blob, file };
      });
    const catalogSelected = new Set(catalog.flatMap((origin) => origin.files.map((file) => file.target).filter(Boolean)));
    const direct = new Set([
      ".oxfmtrc.json", "package.json", ...formatFiles,
      "scripts/ok-patches.mjs", "scripts/ok-parity-paths.mjs",
      ...catalogSelected,
    ]);
    const selected = tracked.filter(({ file }) =>
      file.startsWith(okRoot + "/") || file.startsWith(orcaRoot + "/") ||
      file.startsWith("docs/upstream/ok-parity/") || file.startsWith("patches/") || direct.has(file),
    );
    assert.equal(selected.length, 1651);
    assert.equal(selected.filter(({ file }) => file.startsWith(okRoot + "/")).length, 1592);
    assert.equal(selected.filter(({ file }) => file.startsWith(orcaRoot + "/")).length, 13);
    assert([...direct].every((file) => selected.some((row) => row.file === file)));
    // Exact content-addressed materialization. No glob-selected user files,
    // current-home settings, or untracked worktree data are copied.
    const batch = execFileSync("git", ["cat-file", "--batch"], {
      input: selected.map(({ blob }) => blob + "\n").join(""), maxBuffer: cap, timeout: 60_000,
    });
    let offset = 0;
    for (const { mode, kind, blob, file } of selected) {
      assert.equal(mode, "100644"); assert.equal(kind, "blob"); assert(safe(file));
      const eol = batch.indexOf(10, offset);
      assert(eol >= offset);
      const [observed, type, length] = batch.toString("ascii", offset, eol).split(" ");
      const size = Number(length);
      assert.equal(observed, blob); assert.equal(type, "blob");
      assert(Number.isSafeInteger(size) && size >= 0);
      const bytes = batch.subarray(eol + 1, eol + 1 + size);
      assert.equal(bytes.length, size); assert.equal(batch[eol + 1 + size], 10);
      assert.equal(digest(bytes), digest(state(file)));
      shadowSet(file, bytes);
      offset = eol + size + 2;
    }
    assert.equal(offset, batch.length);
    checks.shadowTrackedFiles = selected.length;
    checks.rootFormatVendorIgnored = json(".oxfmtrc.json").ignorePatterns.includes("packages/editor/src/vendor/**");
    assert(checks.rootFormatVendorIgnored);
    const childTmp = path.join(shadow, "tmp");
    fs.mkdirSync(childTmp, { mode: 0o700 });
    const env = {
      ...process.env,
      OK_SRC: pinDirs.ok, ORCA_SRC: pinDirs.orca, TMPDIR: childTmp, TMP: childTmp, TEMP: childTmp,
      HOME: pinHome, XDG_CONFIG_HOME: pinHome, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_SYSTEM: "/dev/null", GIT_CONFIG_COUNT: "0", GIT_NO_LAZY_FETCH: "1",
      GIT_ALLOW_PROTOCOL: "file", GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0",
      GIT_NO_REPLACE_OBJECTS: "1",
    };
    for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR", "GIT_INDEX_FILE",
      "GIT_OBJECT_DIRECTORY", "GIT_ALTERNATE_OBJECT_DIRECTORIES", "GIT_PREFIX"]) delete env[name];
    function child(id, command, args, cwd, expected = 0) {
      active = id;
      const start = performance.now();
      const result = spawnSync(command, args, { cwd, env, timeout: 120000, maxBuffer: 16 * 1024 * 1024, encoding: "utf8" });
      const stdout = result.stdout ?? "";
      const stderr = result.stderr ?? "";
      stages.push({ id, expectedExit: expected, actualExit: result.status, elapsedMs: Math.round(performance.now() - start),
        stdoutSha256: digest(Buffer.from(stdout)), stderrSha256: digest(Buffer.from(stderr)) });
      assert(!result.error && !result.signal);
      assert.equal(result.status, expected);
      return stdout + stderr;
    }
    // Use the immutable, lock-installed formatter executable; no extra install.
    const formatter = path.resolve("node_modules/.bin/oxfmt");
    const version = child("locked-formatter-version", formatter, ["--version"], process.cwd());
    assert(/(?:^|\s)0\.78\.0(?:\s|$)/u.test(version));
    for (const file of formatFiles) before[file] = digest(state(file));
    child("format-twelve-source-shadow", formatter, formatFiles, shadow);
    child("generate-original-ok-css-shadow", process.execPath, ["scripts/ok-css-build.mjs"], shadow);
    child("format-generated-css-shadow", formatter, ["packages/editor/src/ok/ok-globals.css"], shadow);
    child("check-twelve-source-shadow", formatter, ["--check", ...formatFiles], shadow);
    for (const file of formatFiles) {
      const bytes = readName(shadow, file);
      after[file] = digest(bytes);
      if (after[file] !== before[file]) {
        changedFormat.push(file);
        writeCandidate(file, bytes);
      }
    }
    // This is deliberately a precommit source tree: actual vendor bytes have
    // changed, but its committed reader metadata is still the exact bfc ledger.
    // Count the real tracked vendor set, not a fabricated newer metadata map.
    const old = JSON.parse(bytesAt(oldSupplier, metaFiles[0]).toString("utf8"));
    const oldMap = new Map(old.files.map((row) => [row.target, row.sha256]));
    const actualMap = new Map(selected.filter(({ file }) => file.startsWith(okRoot + "/"))
      .map(({ file }) => [file.slice(okRoot.length + 1), digest(state(file))]));
    const expectedStale = [...new Set([...oldMap.keys(), ...actualMap.keys()])]
      .filter((name) => oldMap.get(name) !== actualMap.get(name)).sort();
    assert.deepEqual(expectedStale, ["PATCHES.md", "app/src/components/DeferredPropertyPanel.tsx", "app/src/components/FrontmatterRow.tsx", "app/src/components/LinksPanel.tsx", "app/src/components/OutlinePanel.tsx", "app/src/components/ProblemsPanel.tsx", "app/src/components/PropertyAddFooter.tsx", "app/src/components/PropertyPanel.tsx", "app/src/components/PropertyPanelController.tsx", "app/src/components/PropertyPanelRows.tsx", "app/src/components/PropertyWidgets.tsx", "app/src/components/ReadonlyPropertyPanel.tsx", "app/src/components/ReadonlyPropertyPanelController.tsx", "app/src/components/ReadonlyPropertyRows.tsx", "app/src/components/hosted-property-row-demand.dom.test.tsx", "app/src/components/property-rows-contract.ts", "app/src/components/property-value-model.ts", "app/src/editor/SourceEditor.tsx", "app/src/editor/TiptapEditor.tsx", "app/src/editor/extensions/markdown-lint-decorations.ts", "app/src/editor/navigation-event-contract.ts", "app/src/editor/source-editor-navigation.ts"]);
    for (const file of metaFiles) {
      assert(state(file).equals(bytesAt(oldSupplier, file)));
      shadowSet(file, state(file));
    }
    const script = ["scripts/ok-patches.mjs"];
    const stale = child("committed-bfc-metadata-refused", process.execPath, [...script, "--replay"], shadow, 1);
    const marker = "Error: 闭包清单与 vendor 不符：\n";
    assert(stale.includes(marker));
    assert.deepEqual(stale.split(marker)[1].split("\n    at ", 1)[0].trimEnd().split("\n").sort(), expectedStale);
    checks.oldStalePaths = expectedStale;
    checks.committedOkReaderRejected = true;
    // The untouched independent ORCA supplier remains valid in the precommit
    // product. The source's stale OK ledger cannot be represented as passed.
    child("committed-replay-orca", process.execPath, [...script, "--replay", "--orca"], process.cwd());
    const rawExpected = [
      "2c8b4a32cc5584b6d33f2c45800c598247925fb2ee37063b3ec7a57ff57ea911",
      "6070ee4821a5ea34e195ec86c83ee51273bb130e78059269aa09081f5a751292",
      "c168ec292649b35dbab492813bcc6ef523c9f9a5be260d459b87b3cec1cf2db6",
    ];
    // Generate once for this exact source and verify a second deterministic
    // pass on the same shadow. Never test a modified product checkout.
    let first, firstRaw;
    function verifyGeneratedFiles(id) {
      const values = metaFiles.map((file) => readName(shadow, file));
      const rawDigests = values.map((bytes, index) => digest(index === 0 ? bytes : gunzipSync(bytes)));
      const hashes = values.map(digest);
      if (id === "refresh-catalog") { first = hashes; firstRaw = rawDigests; }
      else {
        assert.deepEqual(hashes, first);
        assert.deepEqual(rawDigests, firstRaw);
      }
      return values;
    }
    for (const [id, flags] of [
      ["refresh-ok", ["--refresh-replay"]], ["replay-ok", ["--replay"]],
      ["refresh-catalog", ["--refresh-catalog"]], ["check-catalog", ["--check-catalog"]],
      ["check-directories", ["--check-vendor-directories"]], ["check-ledger", ["--check"]],
      ["replay-orca", ["--replay", "--orca"]], ["named-ledger", ["--json"]],
      ["second-refresh-ok", ["--refresh-replay"]], ["second-refresh-catalog", ["--refresh-catalog"]],
    ]) {
      const result = child(id, process.execPath, [...script, ...flags], shadow);
      if (id === "named-ledger") {
        const value = JSON.parse(result);
        assert.deepEqual(Object.keys(value).sort(), ["added", "modified", "removed", "stale", "testsModified", "unregistered"]);
        const counts = Object.fromEntries(Object.entries(value).map(([name, rows]) => [name, rows.length]));
        assert.deepEqual(counts, { modified: 196, testsModified: 49, removed: 12, added: 418, unregistered: 0, stale: 0 });
        assert(value.testsModified.includes("core/src/markdown/fixtures/perf/generate.ts"));
        checks.actualG02 = counts;
      }
      if (id === "refresh-catalog" || id === "second-refresh-catalog") verifyGeneratedFiles(id);
    }
    const values = verifyGeneratedFiles("complete");
    const rawMatches = JSON.stringify(firstRaw) === JSON.stringify(rawExpected);
    checks.supplier = { expectedRawDigests: rawExpected, actualRawDigests: firstRaw, rawMatches,
      deterministicPhysicalDigests: first, canonicalShadowReaderStepsComplete: true, staleCommittedOkReaderNotAccepted: true };
    for (const [index, file] of metaFiles.entries()) {
      if (!values[index].equals(state(file))) {
        changedCanonical.push(file);
        writeCandidate(file, values[index]);
      }
    }
    // Record a genuine Git patch from the exact fixed original files to the
    // qualified shadow output. The private bare index contains no project-wide
    // file set, no user profile, no live .git index; no absolute path is exported.
    active = "exact-allowlisted-delta";
    const deltaDir = path.join(shadow, "delta.git");
    const deltaBefore = path.join(shadow, "delta-before");
    fs.mkdirSync(deltaBefore, { mode: 0o700 });
    for (const file of [...formatFiles, ...metaFiles]) {
      const dest = path.join(deltaBefore, file);
      fs.mkdirSync(path.dirname(dest), { recursive: true, mode: 0o700 });
      fs.writeFileSync(dest, state(file), { mode: 0o600 });
    }
    function deltaGit(cwd, ...args) {
      return execFileSync("git", [
        "-c", "core.autocrlf=false", "-c", "core.fileMode=false", "--git-dir=" + deltaDir, ...args,
      ], { cwd, env, timeout: 30000, maxBuffer: cap });
    }
    execFileSync("git", ["init", "--bare", "--template=", "-q", deltaDir], { cwd: shadow, env, timeout: 30000 });
    deltaGit(deltaBefore, "--work-tree=" + deltaBefore, "add", "-f", ...formatFiles, ...metaFiles);
    const prior = deltaGit(deltaBefore, "write-tree").toString("ascii").trim();
    deltaGit(shadow, "--work-tree=" + shadow, "add", "-f", ...formatFiles, ...metaFiles);
    const changedPaths = deltaGit(shadow, "diff", "--cached", "--name-only", "-z", prior)
      .toString("utf8").split("\0").filter(Boolean).sort();
    assert.deepEqual(changedPaths, [...changedFormat, ...changedCanonical].sort());
    if (changedPaths.length) {
      const patch = deltaGit(shadow, "diff", "--cached", "--binary", "--full-index", "--no-ext-diff", "--no-renames", prior);
      fs.writeFileSync(path.join(output, "source-qualification-exact-allowed.patch"), patch, { flag: "wx", mode: 0o600 });
      checks.allowedDelta = { paths: changedPaths, bytes: patch.length, sha256: digest(patch) };
    }
    // No real product build may run against a different/mutated source.
    assert.equal(git("status", "--porcelain", "--untracked-files=no"), "");
    active = "source-identity-final";
    checks.candidateGenerationQualified = rawMatches;
    assert.equal(changedCanonical.length, 3, "precommit source is expected to carry the old complete supplier");
    reportExit(rawMatches
      ? "canonical candidate delta retained; immutable source NOT accepted; only narrow source-owner qualification allowed"
      : "canonical raw mismatch; exact allowed delta retained, no qualification",
    rawMatches);
  } catch {
    reportExit("source qualification failed at " + active, false);
  }
}


if (process.argv[2] === "--owner-projection-qualification") {
  // Both negative trials use the actual tests-first commits, not a fabricated
  // reverted product. Both positives use the same immutable product commit.
  // These scoped Vite graphs are not complete renderer builds or byte budgets.
  const plans = [{"id":"navigation","old":"3b724abe7989beea5826b6cfdc2a59f9d0fa5c3c","test":"packages/editor/test/editor-navigation-event-ownership.test.ts","name":"closed ordinary and source editor navigation does not ship either hidden upstream presentation owner","paths":["packages/editor/src/vendor/open-knowledge/app/src/editor/TiptapEditor.tsx","packages/editor/src/vendor/open-knowledge/app/src/editor/SourceEditor.tsx","packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/markdown-lint-decorations.ts","packages/editor/src/vendor/open-knowledge/app/src/components/LinksPanel.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/OutlinePanel.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/ProblemsPanel.tsx","packages/editor/src/vendor/open-knowledge/app/src/editor/navigation-event-contract.ts"],"oldMissing":["packages/editor/src/vendor/open-knowledge/app/src/editor/navigation-event-contract.ts"],"oldErrorTokens":["outline","problems","events"],"exactOldEntries":{"package.json":{"blob":"18cf6aa683f496566beaa4d6498dbe0639375399","sha256":"ce9548a9bdcaba097ca322f116edff7ab1bc95fabfd0e7eadd5a64d6770dea25"},"packages/editor/package.json":{"blob":"d8135b5a8f00f8059f8bba9c5a7dd328c4d4e1b6","sha256":"616b99fe2d990e2318c4ad8bb145c699722cc680d7cc9581d3aec3726ffdb5c8"},"packages/editor/src/vendor/open-knowledge/app/src/components/LinksPanel.tsx":{"blob":"c23e6c3fb43e24ed03e1da01623d2b393ebe6689","sha256":"c2a0bf3c86d6ca271e66772946eebb5bce5c5dfb617c0c15d626c6c97788b1e5"},"packages/editor/src/vendor/open-knowledge/app/src/components/OutlinePanel.tsx":{"blob":"c7eb1e313918ff7a270b81a9f9e8cd8bf0d94eae","sha256":"6808c1685c463435920bdfc5e2a1e52aa3918342765a9d1196531d0a73ccda35"},"packages/editor/src/vendor/open-knowledge/app/src/components/ProblemsPanel.tsx":{"blob":"9bc7bdaba5e932fabdcd7d61b486c419c21677e7","sha256":"7ab5200c044edaea9f9e692e512fc9b7b679e07c223163b0fac13c3d7de36405"},"packages/editor/src/vendor/open-knowledge/app/src/editor/SourceEditor.tsx":{"blob":"8c2ccba0fe7ee9d7fa0e2f964d6b0c97a878ba69","sha256":"e0699e46c46c99e30ed7b6fc28148ad08176a930bfc67d8465ffc505c212597e"},"packages/editor/src/vendor/open-knowledge/app/src/editor/TiptapEditor.tsx":{"blob":"53033d819f9950799439615fafe197dd69c40f3b","sha256":"4e309973d8590617a69844f022cd3a59b52840c5cb867b2e085dc3cd5dda297f"},"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/markdown-lint-decorations.ts":{"blob":"8397f0dbeecb993529366620a6f6f3de0aa2b209","sha256":"b13c50451957b314d6f8698e11453e5df583127f6808f6bee7bb436497dd29cf"},"packages/editor/test/editor-navigation-event-ownership.test.ts":{"blob":"581f6e0da4a51a64dfcc256c47f27f977fda1173","sha256":"9e0b98e819a8fcba0b3ee2484858ecf3ba15ff38af344a9ca97b3dc2425d111d"},"packages/editor/test/fixtures/vite-ownership-output.mjs":{"blob":"69dafa01d11dbdbe07b20325988312f33f386005","sha256":"1a421ff1d5cb2ee36b64838d3503a4d498098311b542c46e35168703a69a5140"}},"exactNewEntries":{"package.json":{"blob":"18cf6aa683f496566beaa4d6498dbe0639375399","sha256":"ce9548a9bdcaba097ca322f116edff7ab1bc95fabfd0e7eadd5a64d6770dea25"},"packages/editor/package.json":{"blob":"d8135b5a8f00f8059f8bba9c5a7dd328c4d4e1b6","sha256":"616b99fe2d990e2318c4ad8bb145c699722cc680d7cc9581d3aec3726ffdb5c8"},"packages/editor/src/vendor/open-knowledge/app/src/components/LinksPanel.tsx":{"blob":"e8c4a0faf3469c8ff7a29de0cabd0e96791ad9a3","sha256":"49832497bfa3aa9c97095c5974911744880b42fabaaa2d394ef1542b2246f6ba"},"packages/editor/src/vendor/open-knowledge/app/src/components/OutlinePanel.tsx":{"blob":"dba38d829f33c3cfd22b29941466057928cc674f","sha256":"42f297c3deb8504560e6b0acaca130c32076bf492de382d27c39373c257cba34"},"packages/editor/src/vendor/open-knowledge/app/src/components/ProblemsPanel.tsx":{"blob":"26ae10e6d29f9ce20d5ade8d1374ee406178985e","sha256":"f124a46f6d9871e9d65524c45bc3a71b89451d2b8acd012087057095de79fe77"},"packages/editor/src/vendor/open-knowledge/app/src/editor/SourceEditor.tsx":{"blob":"a468980b8f57858ea22be882c9bdbd3d162d1ea6","sha256":"7a59f31879a7e4a2cd8455e4558acf8365dd9bc10aeed182e46b38321c021b95"},"packages/editor/src/vendor/open-knowledge/app/src/editor/TiptapEditor.tsx":{"blob":"2e81ff2d980c380c5f89613e39c33200e3ee0286","sha256":"434c1d81efb676615acccb4eb092d2bd705cea9706b4ff3d051d8790d2d41f84"},"packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/markdown-lint-decorations.ts":{"blob":"e86d233159e08f32d05db77c49d45c1bcd7fb136","sha256":"9ed37eacbe0124026ea0043a24df4a137e47523e9bbbfbd754b262e7437b55ce"},"packages/editor/src/vendor/open-knowledge/app/src/editor/navigation-event-contract.ts":{"blob":"a4004686369f5b47050d9e1300bdde6b2d4893a9","sha256":"33983c7cd829ee86d9d1c6d89e9137e7f17a6411183df8f2d965cfabdf47703a"},"packages/editor/test/editor-navigation-event-ownership.test.ts":{"blob":"581f6e0da4a51a64dfcc256c47f27f977fda1173","sha256":"9e0b98e819a8fcba0b3ee2484858ecf3ba15ff38af344a9ca97b3dc2425d111d"},"packages/editor/test/fixtures/vite-ownership-output.mjs":{"blob":"69dafa01d11dbdbe07b20325988312f33f386005","sha256":"1a421ff1d5cb2ee36b64838d3503a4d498098311b542c46e35168703a69a5140"}},"oldTree":"5dfc2cb189f43948e4c3a83749b08fef92e8e998"},{"id":"property-rows","old":"68148cfc0ef9ab749572d3f6d68b0341f53e767d","test":"packages/editor/test/hosted-property-row-demand-ownership.test.ts","name":"hosted rich entry leaves actual property rows for property use, including the public readonly export","paths":["packages/editor/src/rich/index.ts","packages/editor/src/rich/RichMarkdownEditor.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/PropertyPanel.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/ReadonlyPropertyPanel.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/PropertyWidgets.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/FrontmatterRow.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/PropertyPanelRows.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/ReadonlyPropertyRows.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/DeferredPropertyPanel.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/property-value-model.ts","packages/editor/src/vendor/open-knowledge/app/src/components/ObjectWidget.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/PropertyPanelController.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/ReadonlyPropertyPanelController.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/PropertyAddFooter.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/AddPropertyNameField.tsx","packages/editor/src/vendor/open-knowledge/app/src/comments/PropertyCommentButton.tsx"],"oldMissing":["packages/editor/src/vendor/open-knowledge/app/src/components/PropertyPanelRows.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/ReadonlyPropertyRows.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/DeferredPropertyPanel.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/property-value-model.ts","packages/editor/src/vendor/open-knowledge/app/src/components/PropertyPanelController.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/ReadonlyPropertyPanelController.tsx","packages/editor/src/vendor/open-knowledge/app/src/components/PropertyAddFooter.tsx"],"oldErrorTokens":["row","widget"],"exactOldEntries":{"package.json":{"blob":"18cf6aa683f496566beaa4d6498dbe0639375399","sha256":"ce9548a9bdcaba097ca322f116edff7ab1bc95fabfd0e7eadd5a64d6770dea25"},"packages/editor/package.json":{"blob":"d8135b5a8f00f8059f8bba9c5a7dd328c4d4e1b6","sha256":"616b99fe2d990e2318c4ad8bb145c699722cc680d7cc9581d3aec3726ffdb5c8"},"packages/editor/src/rich/RichMarkdownEditor.tsx":{"blob":"584bb01eed0d32b3ea5365aef6fd5e2fd8bd82c3","sha256":"8d6f02bd419143cc8775e4e40578c3aa91ac8dc71d1e2072e0fd0566229f3846"},"packages/editor/src/rich/index.ts":{"blob":"c2f73d8ebd6f9ef33cbd9ccad6c80312957305b3","sha256":"c587b9c6c70e76f02a23aa5568b747605dd564ca9f50833b0241f3ad7c1849f7"},"packages/editor/src/vendor/open-knowledge/app/src/comments/PropertyCommentButton.tsx":{"blob":"3013a20f4253e356cffaeb97c575b120c9d184f4","sha256":"50e3098adfc4485475892764df66cd718d6e93ccffc6c00e25c1930a15ec0097"},"packages/editor/src/vendor/open-knowledge/app/src/components/AddPropertyNameField.tsx":{"blob":"9ea6c7dabc6e6485ff2688112904f2935a7a074d","sha256":"42c0651f491a9c8f830373cdb16726b455f8a015392505c56f159e41d228cde1"},"packages/editor/src/vendor/open-knowledge/app/src/components/FrontmatterRow.tsx":{"blob":"a2dbd21c3af3a90be862d0eab62f1bff9852ccbb","sha256":"d74bd209c2d6b55c3e721101320ffb0b48a0ff09209e8322bf02772573fce9dd"},"packages/editor/src/vendor/open-knowledge/app/src/components/ObjectWidget.tsx":{"blob":"d7a5524f6b7e7fd71b46aa94cda825c216d8359b","sha256":"685c2514b97cd3aad428fb58ea714c55a67e11157a23acc6e901e7239749c2de"},"packages/editor/src/vendor/open-knowledge/app/src/components/PropertyPanel.tsx":{"blob":"38dc9c5bd70684d3294e502791801e6e4de744f3","sha256":"79d3995a0c87b696e4cd8dc575a729bb3608c82230d12ed96fdb559d974a966c"},"packages/editor/src/vendor/open-knowledge/app/src/components/PropertyWidgets.tsx":{"blob":"3ec5325f9a0c63dcb0f2730395e848cb258bd5f1","sha256":"fc73f9923adbeceebb87695f0d7716f006f7a99abeda51410527499b198769ab"},"packages/editor/src/vendor/open-knowledge/app/src/components/ReadonlyPropertyPanel.tsx":{"blob":"183ac32d6c8c123c25ae0c3cc36453c4bc819595","sha256":"d952016c430ce1170a58e840695364466f944d6eda9332e0dd6a2a1c234f6d7b"},"packages/editor/test/fixtures/vite-ownership-output.mjs":{"blob":"69dafa01d11dbdbe07b20325988312f33f386005","sha256":"1a421ff1d5cb2ee36b64838d3503a4d498098311b542c46e35168703a69a5140"},"packages/editor/test/hosted-property-row-demand-ownership.test.ts":{"blob":"86bca5e5c667b181955ca10f09d3ec3083325aea","sha256":"d3480dbe4a9da50cd85a9d1163a2124d4e49e192371b3aa151ac3d9e4c4e60c8"}},"exactNewEntries":{"package.json":{"blob":"18cf6aa683f496566beaa4d6498dbe0639375399","sha256":"ce9548a9bdcaba097ca322f116edff7ab1bc95fabfd0e7eadd5a64d6770dea25"},"packages/editor/package.json":{"blob":"d8135b5a8f00f8059f8bba9c5a7dd328c4d4e1b6","sha256":"616b99fe2d990e2318c4ad8bb145c699722cc680d7cc9581d3aec3726ffdb5c8"},"packages/editor/src/rich/RichMarkdownEditor.tsx":{"blob":"1f1186ad21bbca08d01b90972c29270d867e0a4e","sha256":"2bc4dec94b6ad7f18321f2d2dc39684ed22e23a6a719c5f4c14b14bc1202cb74"},"packages/editor/src/rich/index.ts":{"blob":"6c556111bf72db0eca0d6edbf34a3c5e0797b51c","sha256":"55b6880a731576f11d4008523c224fa91bfefdfee0cb21080fefa5c5b9109ad2"},"packages/editor/src/vendor/open-knowledge/app/src/comments/PropertyCommentButton.tsx":{"blob":"3013a20f4253e356cffaeb97c575b120c9d184f4","sha256":"50e3098adfc4485475892764df66cd718d6e93ccffc6c00e25c1930a15ec0097"},"packages/editor/src/vendor/open-knowledge/app/src/components/AddPropertyNameField.tsx":{"blob":"9ea6c7dabc6e6485ff2688112904f2935a7a074d","sha256":"42c0651f491a9c8f830373cdb16726b455f8a015392505c56f159e41d228cde1"},"packages/editor/src/vendor/open-knowledge/app/src/components/DeferredPropertyPanel.tsx":{"blob":"7594b7af314f98e243c3f11f162c3ae6268b8c8e","sha256":"282334d298c5a1314210f99b0a9c0a5bcdcc3159c77fb8d620da22734d1c7705"},"packages/editor/src/vendor/open-knowledge/app/src/components/FrontmatterRow.tsx":{"blob":"57ce9ad281a18495c20fe51fa0d0a5cf7927e0d5","sha256":"12ac0364459cd95f2e965693dae91df49e6e7b570e8f2b2020b2e3a01d9a46f7"},"packages/editor/src/vendor/open-knowledge/app/src/components/ObjectWidget.tsx":{"blob":"d7a5524f6b7e7fd71b46aa94cda825c216d8359b","sha256":"685c2514b97cd3aad428fb58ea714c55a67e11157a23acc6e901e7239749c2de"},"packages/editor/src/vendor/open-knowledge/app/src/components/PropertyAddFooter.tsx":{"blob":"1cdf314bd93cc2149b22a6cd902bc970a5beadc2","sha256":"d812e34bfe46e7f2f694aff1d88008279c5efbb5ff51fcd03621f368b3f3b212"},"packages/editor/src/vendor/open-knowledge/app/src/components/PropertyPanel.tsx":{"blob":"7c2e7cfefaa390f73e09bccdad0ce707ab623ae4","sha256":"f49fa30d8a2e53588b1b7d6574c4b8f33415620446949642f7774fa99ceb923d"},"packages/editor/src/vendor/open-knowledge/app/src/components/PropertyPanelController.tsx":{"blob":"729315d762928a34f8c9d522627a989cd1643abe","sha256":"30f71632330644f5ca13746d0e4814d4881ff712160309adf1fbf977e7b3fad0"},"packages/editor/src/vendor/open-knowledge/app/src/components/PropertyPanelRows.tsx":{"blob":"2bdb8cfdd6eecaddca6034bd98777b1d3d00cfeb","sha256":"8bd1973936de8b38c60d43a27a8be27f4cc5250e3e61f96f4c6c81d1096e6f89"},"packages/editor/src/vendor/open-knowledge/app/src/components/PropertyWidgets.tsx":{"blob":"9a30c88cc20e1332a738cbab0bb35f7bc15fa8fe","sha256":"baa88d683e26996ff83559e58b444e899516a144fc1d37839e3be07dce160d46"},"packages/editor/src/vendor/open-knowledge/app/src/components/ReadonlyPropertyPanel.tsx":{"blob":"6495fda8deaa62752a87652d6898f4eeaf35d372","sha256":"5b8fc28d8fc63eb1e1403d75665f78aa833d70854150b452cb57c9c34ebdba3a"},"packages/editor/src/vendor/open-knowledge/app/src/components/ReadonlyPropertyPanelController.tsx":{"blob":"0fd09d09b50521497fcabd0bf98ad67ed1fc3d08","sha256":"073e7f462630ba208e0582aa7f5ee803360bdf15f9973d5c4f5fa1ce0c8afcf9"},"packages/editor/src/vendor/open-knowledge/app/src/components/ReadonlyPropertyRows.tsx":{"blob":"5cfa109839d143be7788f8846b7a1241683b913a","sha256":"e087c6f151650e521c366923a3a54c0e94944cdc081ec190a7f7642c25be5076"},"packages/editor/src/vendor/open-knowledge/app/src/components/property-value-model.ts":{"blob":"02c7955f0560e56f23b851fd84049097979a6ead","sha256":"f98c3b86a9d6a2ed59e1f6445e986ad48d66c4369a76b95938de2d8f334a7b54"},"packages/editor/test/fixtures/vite-ownership-output.mjs":{"blob":"69dafa01d11dbdbe07b20325988312f33f386005","sha256":"1a421ff1d5cb2ee36b64838d3503a4d498098311b542c46e35168703a69a5140"},"packages/editor/test/hosted-property-row-demand-ownership.test.ts":{"blob":"86bca5e5c667b181955ca10f09d3ec3083325aea","sha256":"d3480dbe4a9da50cd85a9d1163a2124d4e49e192371b3aa151ac3d9e4c4e60c8"}},"oldTree":"8d89e46cce2222f29475a77b856709d5161481a9"}];
  const proof = [];
  let active = "owner-projection-preflight";
  const ownerRoot = path.join(runRoot, "owner-projection");
  const productNodeModules = path.join(process.cwd(), "node_modules");
  const digest = rendererDigest;
  const lock = fs.readFileSync("pnpm-lock.yaml");
  const lockHash = digest(lock);
  function report(passed) {
    fs.writeFileSync(path.join(output, "owner-projection-qualification.json"), JSON.stringify({
      product, candidate, scope: "actual tests-first negative and actual same-product scoped Vite positive",
      nativeFirstUse: false, fullRendererBuild: false, productAccepted: false,
      passed, active, lockHash, proof,
    }, null, 2) + "\n", { flag: "wx" });
    process.exit(passed ? 0 : 1);
  }
  function bytesAt(commit, file, expected) {
    assert(!path.isAbsolute(file) && file.split("/").every(p => p && p !== "." && p !== ".." && p !== ".git"));
    const value = execFileSync("git", ["show", commit + ":" + file], { timeout: 20000, maxBuffer: 2 * 1024 * 1024 });
    assert.equal(createHash("sha1").update("blob " + value.length + "\0").update(value).digest("hex"), expected.blob);
    assert.equal(digest(value), expected.sha256);
    return value;
  }
  try {
    assert.equal(fs.realpathSync.native(productNodeModules), productNodeModules);
    assert(fs.lstatSync(productNodeModules).isDirectory());
    assert.equal(json(path.join(productNodeModules, "vite/package.json")).version, "8.3.7");
    assert.equal(json(path.join(productNodeModules, "vitest/package.json")).version, "3.2.7");
    assert.equal(json(path.join(productNodeModules, "typescript/package.json")).version, "5.9.3");
    fs.mkdirSync(ownerRoot, { mode: 0o700 });
    for (const plan of plans) {
      assert.equal(git("show", "-s", "--format=%T", plan.old), plan.oldTree);
      git("merge-base", "--is-ancestor", plan.old, product);
      for (const trial of ["old", "new"]) {
        active = plan.id + "-" + trial;
        const commit = trial === "old" ? plan.old : product;
        const expected = trial === "old" ? plan.exactOldEntries : plan.exactNewEntries;
        assert.equal(digest(execFileSync("git", ["show", commit + ":pnpm-lock.yaml"], { maxBuffer: 8 * 1024 * 1024 })), lockHash);
        const dir = path.join(ownerRoot, active);
        fs.mkdirSync(dir, { mode: 0o700 });
        const paths = ["package.json", "packages/editor/package.json", "packages/editor/test/fixtures/vite-ownership-output.mjs", plan.test, ...plan.paths];
        const absent = paths.filter(name => !expected[name]);
        assert.deepEqual(absent.sort(), (trial === "old" ? [...plan.oldMissing] : []).sort());
        const actualRows = execFileSync("git", ["ls-tree", "-rz", commit, "--", ...paths], { maxBuffer: 2 * 1024 * 1024 })
          .toString("utf8").split("\0").filter(Boolean).map(line => {
            const [meta, name] = line.split("\t");
            const [mode, kind, oid] = meta.split(" ");
            assert.equal(mode, "100644"); assert.equal(kind, "blob");
            assert.equal(oid, expected[name]?.blob);
            return name;
          });
        assert.deepEqual(actualRows.sort(), Object.keys(expected).sort());
        for (const [name, identity] of Object.entries(expected)) {
          const dst = path.join(dir, name);
          fs.mkdirSync(path.dirname(dst), { recursive: true, mode: 0o700 });
          fs.writeFileSync(dst, bytesAt(commit, name, identity), { flag: "wx", mode: 0o600 });
        }
        // The same lock-installed read-only dependency closure serves each
        // independent graph. Vite/runner caches belong only to this trial.
        fs.symlinkSync(productNodeModules, path.join(dir, "node_modules"), "dir");
        const config = path.join(dir, "owner-qualification.config.mjs");
        const reportFile = path.join(dir, "vitest.json");
        fs.writeFileSync(config, "export default " + JSON.stringify({
          cacheDir: path.join(dir, ".owner-cache"),
          test: { include: [plan.test], environment: "node", maxWorkers: 1, minWorkers: 1, watch: false },
        }) + ";\n", { flag: "wx", mode: 0o600 });
        const started = performance.now();
        const child = spawnSync(process.execPath, [
          path.join(productNodeModules, "vitest/vitest.mjs"), "run", plan.test,
          "--config", config, "--root", dir, "--maxWorkers=1", "--minWorkers=1",
          "--reporter=default", "--reporter=json", "--outputFile.json=" + reportFile,
        ], { cwd: dir, env: { ...process.env, NO_COLOR: "1", CI: "true" },
          timeout: 120000, maxBuffer: 8 * 1024 * 1024 });
        const item = {
          id: active, commit, tree: git("show", "-s", "--format=%T", commit),
          sourceFiles: actualRows.length, absentExact: absent,
          expectedExit: trial === "old" ? 1 : 0, actualExit: child.status,
          processExited: !child.error && !child.signal && Number.isInteger(child.status),
          elapsedMs: Math.round(performance.now() - started),
          stdoutSha256: digest(child.stdout ?? Buffer.alloc(0)), stderrSha256: digest(child.stderr ?? Buffer.alloc(0)),
        };
        proof.push(item);
        assert(item.processExited);
        assert(fs.lstatSync(reportFile).isFile());
        const raw = fs.readFileSync(reportFile);
        assert(raw.length <= 2 * 1024 * 1024);
        item.reportSha256 = digest(raw);
        const observed = JSON.parse(raw.toString("utf8"));
        assert.equal(observed.testResults.length, 1);
        const found = observed.testResults[0];
        assert.equal(path.isAbsolute(found.name) ? path.resolve(found.name) : path.resolve(dir, found.name), path.join(dir, plan.test));
        assert.equal(found.assertionResults.length, 1);
        const assertion = found.assertionResults[0];
        assert.equal(assertion.fullName, plan.name);
        item.caseName = assertion.fullName;
        item.caseStatus = assertion.status;
        item.counts = { total: observed.numTotalTests, passed: observed.numPassedTests, failed: observed.numFailedTests,
          pending: observed.numPendingTests, todo: observed.numTodoTests };
        assert.equal(item.actualExit, item.expectedExit);
        assert.equal(observed.numTotalTests, 1);
        assert.equal(observed.numPendingTests, 0);
        assert.equal(observed.numTodoTests ?? 0, 0);
        assert.equal(observed.numFailedTests, trial === "old" ? 1 : 0);
        assert.equal(observed.numPassedTests, trial === "old" ? 0 : 1);
        if (trial === "old") {
          // A parser/module/fixture failure does not count as a true red
          // ownership test. Require the actual assertion's observed graph fields.
          const messages = assertion.failureMessages.join("\n");
          item.observedGraphTokens = plan.oldErrorTokens.filter(token => messages.includes(token));
          item.ownershipAssertionMatched = /AssertionError|expected[\s\S]+to (?:deeply )?equal/u.test(messages) &&
            item.observedGraphTokens.length === plan.oldErrorTokens.length;
          assert.equal(assertion.status, "failed");
          assert(item.ownershipAssertionMatched);
        } else {
          assert.equal(assertion.status, "passed");
          assert.equal(assertion.failureMessages.length, 0);
        }
      }
    }
    assert.equal(git("status", "--porcelain", "--untracked-files=no"), "");
    active = "exact-all-four-scoped-projections";
    report(true);
  } catch {
    report(false);
  }
}

if (process.argv[2] === "--lint-set") {
  const cmds = [
    ["oxlint", ["oxlint", "-c", "oxlint.json", "."]],
    ["check-lint-rules", ["node", "scripts/check-lint-rules.mjs"]],
    ["stylelint", ["stylelint", "packages/*/src/**/*.css", "plugins/*/src/**/*.css", "apps/*/src/**/*.css"]],
    ...[
      "check-ui-colors",
      "check-css-layers",
      "check-css-classes",
      "check-css-ownership",
      "check-css-duplicates",
      "check-ui-authors",
      "check-homecli-terminal-boundary",
    ].map((id) => [id, ["node", "scripts/" + id + ".mjs"]]),
  ];
  const original = cmds
    .map(([, argv]) => argv.map((s) => (s.includes("*") ? JSON.stringify(s) : s)).join(" "))
    .join(" && ");
  assert.equal(
    json("package.json").scripts.lint,
    original,
    "unrecognized lint gates must never be replaced by an incomplete set",
  );
  const statuses = [];
  for (const [id, argv] of cmds) {
    console.log("HUHU-CHECK start " + id);
    const child = spawnSync("pnpm", ["exec", ...argv], {
      cwd: process.cwd(),
      env: { ...process.env, NO_COLOR: "1" },
      stdio: "inherit",
      timeout: 18 * 60 * 1000,
    });
    assert(
      !child.error && !child.signal && Number.isInteger(child.status),
      "diagnostic subprocess did not finish normally",
    );
    const ok = child.status === 0;
    statuses.push({ id, exit: child.status });
    console.log("HUHU-CHECK " + (ok ? "passed " : "failed ") + id);
  }
  fs.writeFileSync(
    path.join(output, "lint-set-status.json"),
    JSON.stringify({ source: product, candidate, checks: statuses }, null, 2) + "\n",
    { flag: "wx" },
  );
  process.exit(statuses.every((s) => s.exit === 0) ? 0 : 1);
}

function fullNotesClosure(live, inv) {
  const ok = (v, cls) => { if (!v) throw new Error("A14 full-Notes ownership: " + cls); };
  const additive = v => Number.isSafeInteger(v) && v >= 0;
  ok(inv.product === live.source && inv.candidate === live.candidate, "source/candidate identity");
  const rr = live.cases.filter(c => c.scenario === "direct-notes");
  ok(rr.length === 1 && rr[0].host === "web" && rr[0].observedPages === 1 && rr[0].networkDocuments === 1, "single real direct document");
  const c = rr[0], observed = c.assets.filter(a => a.kind === "js" || a.kind === "css");
  const map = new Map();
  for (const a of observed) {
    ok(typeof a.name === "string" && !map.has(a.name) && /^[a-f0-9]{64}$/.test(a.sha256), "unique named assets and digest");
    ok(a.requestCountLowerBound > 0 && (a.networkResponses > 0 || a.resourceTimingEntries > 0) && additive(a.raw) && (a.kind==="css" ? a.gzip9===null : additive(a.gzip9)), "positive observation and complete byte units");
    map.set(a.name,a);
  }
  const records = p => new Map([...p.js.map(x=>[x.name,{...x,kind:"js"}]), ...p.css.map(x=>[x.name,{...x,kind:"css"}])]);
  const matches = (m,a) => {const b=m.get(a.name); return !!b && a.kind === b.kind && a.sha256 === b.sha256 && a.raw === b.raw && (a.kind==="css" || a.gzip9 === b.gzip9);};
  const matching = Object.fromEntries(inv.projections.map(p=>{const m=records(p);return [p.kind,observed.filter(a=>!matches(m,a)).length];}));
  ok(Object.hasOwn(matching,"dual-web") && matching["dual-web"] === 0, "actual served dual-host projection and every observed byte");
  const p=inv.projections.find(p=>p.kind==="dual-web"), m=records(p);
  ok(observed.every(a=>m.get(a.name).required === a.required), "required projection identity");
  const totals = ns => {
    let cssRaw=0, jsGzip9=0, count=0;
    for (const n of ns) { const a=map.get(n);ok(a,"known observed asset");if(a.kind==="css")cssRaw+=a.raw;else jsGzip9+=a.gzip9;count++; }
    return {count,cssRaw,jsGzip9};
  };
  // Only actual JS static imports are traversed. Vite assets may merely contain a ?url:
  // report such relationships only for *observed* files and never infer network or CSS use from them.
  const reach = seeds => {
    const found=new Set(), jsWalk=new Set(), absent=new Set(), q=[...seeds].filter(n=>map.has(n));
    for(let i=0;i<q.length;i++){
      const n=q[i]; if(jsWalk.has(n))continue; jsWalk.add(n);found.add(n);
      const e=m.get(n);if(!e || e.kind!=="js")continue;
      for(const dep of e.staticImports ?? []) { if(map.get(dep)?.kind==="js"){if(!jsWalk.has(dep))q.push(dep);}else absent.add(dep); }
      for(const dep of e.assets ?? []) if(map.get(dep)?.kind==="css")found.add(dep);
    }
    return {found,unobservedStaticJs:absent.size};
  };
  const core="packages/editor/src/vendor/open-knowledge/app/src/";
  const sourceKeys={
    rich:"packages/editor/src/rich/RichMarkdownEditor.tsx",fileTree:"packages/editor/src/host/explorer.tsx",
    notes:"plugins/notes/src/ui/NotesModule.tsx",noteSurface:"plugins/notes/src/ui/documents/NoteEditorSurface.tsx",hostFetch:"packages/editor/src/host/host-fetch.ts",
    sourceEditor:core+"editor/SourceEditor.tsx",rawMdx:core+"editor/extensions/RawMdxFallbackCMView.tsx",
    nestedCM:core+"editor/extensions/nested-cm-extensions.ts",codeLanguages:core+"editor/markdown-code-languages.ts",
    blockJSX:core+"editor/extensions/JsxComponentView.tsx",inlineJSX:core+"editor/extensions/JsxInlineView.tsx",mathInline:core+"editor/extensions/MathInlineView.tsx",
    property:core+"editor/components/PropPanel.tsx",propertyCM:core+"editor/components/CodeMirrorPropInput.tsx",codeFence:core+"editor/extensions/code-block.ts",
    selectedEnglish:core+"locales/en/messages.po",selectedChinese:core+"locales/zh-Hans/messages.po",
    katex:"packages/editor/src/math/katex-renderer.mjs",
  };
  const owners={};for(const [label,id] of Object.entries(sourceKeys)){
    const all=p.js.filter(x=>x.trackedSources?.includes(id)).map(x=>x.name), requested=all.filter(n=>map.get(n)?.kind==="js");
    owners[label]={emitted:all,observed:requested,observedWholeChunkTotals:totals(requested)};
  }
  ok(owners.rich.observed.length>0 && owners.noteSurface.observed.length>0 && owners.notes.observed.length>0,"first editable document and Notes surface owners");
  const required=new Set(observed.filter(a=>a.required).map(a=>a.name));
  const closures={};for(const [label,heads] of Object.entries({rich:owners.rich.observed,explorer:owners.fileTree.observed,notesShell:owners.notes.observed,noteSurface:owners.noteSurface.observed})){
    const v=reach(heads);closures[label]={found:v.found,heads:[...heads],unobservedStaticJs:v.unobservedStaticJs};
  }
  const buckets=new Map(), entries=[];
  for(const a of observed){
    const by=Object.entries(closures).filter(([,x])=>x.found.has(a.name)).map(([k])=>k);
    const key=required.has(a.name)?"required-root":by.length?by.join("+"):"other-observed";
    if(!buckets.has(key))buckets.set(key,new Set());buckets.get(key).add(a.name);
    // The names below are digest-matched emitted file names, never network URLs or response bodies.
    entries.push({kind:a.kind,name:m.get(a.name).name,sha256:a.sha256,bytes:a.kind==="css"?a.raw:a.gzip9,required:a.required,heads:by,partition:key});
  }
  const whole=totals(map.keys());
  const partitions=Object.fromEntries([...buckets].sort(([x],[y])=>x.localeCompare(y)).map(([key,ns])=>[key,totals(ns)]));
  ok(whole.cssRaw===c.cssRaw && whole.jsGzip9===c.jsGzip9 && additive(c.injectedStyleTextBytes) && whole.cssRaw+c.injectedStyleTextBytes===c.cssIncludingInjected,"complete CSS/JS and injected totals");
  ok(Object.values(partitions).reduce((n,x)=>n+x.count,0)===whole.count && Object.values(partitions).reduce((n,x)=>n+x.cssRaw,0)===whole.cssRaw && Object.values(partitions).reduce((n,x)=>n+x.jsGzip9,0)===whole.jsGzip9,"disjoint exact route partition");
  return {source:live.source,candidate:live.candidate,host:"dual-web",scenario:"direct-notes",projectionMismatches:matching,
    measures:{...whole,injectedStyleTextBytes:c.injectedStyleTextBytes,cssIncludingInjected:c.cssIncludingInjected,
      cssOver120000:Math.max(0,c.cssIncludingInjected-120000),jsOver600000:Math.max(0,c.jsGzip9-600000)},sourceChunks:owners,
    staticRelations:Object.fromEntries(Object.entries(closures).map(([k,v])=>[k,{heads:v.heads,...totals(v.found),unobservedStaticJs:v.unobservedStaticJs}])),
    partitions,assets:entries,scope:"All requested JS/CSS identities from the same observed document, plus separately measured injected styles. Static JS edges/observed associated CSS and shared chunks are relationships, not per-source bytes, first-paint CSS usage, transfer estimates or an additive savings claim."};
}

if (process.argv[2] === "--budgets") {
  const structure = json(path.join(output, "renderer-structure.json"));
  assert.equal(structure.product, product);
  assert.equal(structure.candidate, candidate);
  const map = structure.projections.map((p) => ({
    kind: p.kind,
    css: p.requiredCssRawBytes,
    js: p.requiredJsGzipLevel9Bytes,
    within: p.requiredCssRawBytes <= 120000 && p.requiredJsGzipLevel9Bytes <= 600000,
  }));
  assert.deepEqual(
    map.map((p) => p.kind),
    ["desktop", "dual-web", "standalone-web"],
  );
  const receipt = path.join(output, "home-entry-observed-budgets.json");
  const live = fs.existsSync(receipt) ? json(receipt) : null;
  if (live) {
    assert.equal(live.source, product);
    assert.equal(live.candidate, candidate);
  }
  const expectedEntries = [
    "no-vault",
    "restored-home",
    "login",
    "direct-notes",
    "notes-to-home",
    "vault-to-home",
    "login-to-home",
  ];
  const explicitReveals = [
    ["no-vault", "vault-to-home"],
    ["login", "login-to-home"],
  ];
  // Reference is an observed older failed artifact, never a source of current measurements.
  const frozen = {
    run: "51716219977",
    number: 478,
    candidate: "2e75db3a564880f91cbaab7bd0357a8efe07463a",
    product: "49546ae8b10ca59adc036430969816720fa42e2f",
    archiveSha256: "71c45c744366c58d79fd73527dc7c890ed8f49c370233dc9a680567876fd9b88",
    met: false,
    projections: {
      desktop: {
        css: 166523,
        js: 362860,
      },
      "dual-web": {
        css: 167968,
        js: 361990,
      },
      "standalone-web": {
        css: 167953,
        js: 353036,
      },
    },
    entries: {
      "no-vault": {
        css: 181439,
        js: 362860,
        inline: 14916,
      },
      "restored-home": {
        css: 250923,
        js: 415946,
        inline: 14916,
      },
      login: {
        css: 182884,
        js: 361990,
        inline: 14916,
      },
      "direct-notes": {
        css: 604404,
        js: 2188901,
        inline: 16245,
      },
      "notes-to-home": {
        css: 638465,
        js: 2235132,
        inline: 16245,
      },
    },
    notesHomeIncrement: {
      cssRaw: 34061,
      jsGzip9: 46231,
      positiveInlineDelta: 0,
    },
  };
  const delta = (css, js, orig) => (orig ? { css: css - orig.css, js: js - orig.js } : null);
  const comparison = {
    baseline: frozen,
    graph: map.map((x) => ({
      kind: x.kind,
      css: x.css,
      js: x.js,
      delta: delta(x.css, x.js, frozen.projections[x.kind]),
    })),
    entries: live
      ? live.cases.map((x) => ({
          scenario: x.scenario,
          css: x.cssIncludingInjected,
          js: x.jsGzip9,
          inline: x.injectedStyleTextBytes,
          delta: delta(x.cssIncludingInjected, x.jsGzip9, frozen.entries[x.scenario]),
        }))
      : null,
    notesHome: live?.homeReveal
      ? {
          cssRaw: live.homeReveal.cssRaw - frozen.notesHomeIncrement.cssRaw,
          jsGzip9: live.homeReveal.jsGzip9 - frozen.notesHomeIncrement.jsGzip9,
          positiveInlineDelta: live.homeReveal.positiveInlineDelta - frozen.notesHomeIncrement.positiveInlineDelta,
        }
      : null,
  };
  const complete =
    !!live &&
    live.schema === 3 &&
    live.missing.length === 0 &&
    live.cases.length === 7 &&
    expectedEntries.every(
      (name) =>
        live.cases.filter((x) => x.scenario === name && x.observedPages === 1 && x.networkDocuments === 1).length === 1,
    ) &&
    live.homeReveal?.from === "direct-notes" &&
    live.homeReveal?.to === "notes-to-home" &&
    Array.isArray(live.gateReveals) &&
    live.gateReveals.length === 2 &&
    explicitReveals.every(
      ([from, to]) => live.gateReveals.filter((r) => r?.from === from && r?.to === to).length === 1,
    );
  const met = complete && live.met && map.every((x) => x.within);
  fs.writeFileSync(
    path.join(output, "entry-and-graph-budget-verdict.json"),
    JSON.stringify(
      {
        source: product,
        candidate,
        projections: map,
        actualComplete: complete,
        actualMet: live?.met ?? false,
        missing: live?.missing ?? expectedEntries,
        gateToHomeReveals: live?.gateReveals ?? null,
        comparisonTo478: comparison,
        actualExceeded: live?.primaryExceeded ?? null,
        cumulativeHomeReturn: live?.homeReveal ?? null,
        met,
        scope: "byte gates only; not A14 or A24 acceptance",
      },
      null,
      2,
    ) + "\n",
    { flag: "wx" },
  );
  const expected500 = {"no-vault":{"cssIncludingInjected":118433,"jsGzip9":299588,"injectedStyleTextBytes":14916},"vault-to-home":{"cssIncludingInjected":193449,"jsGzip9":424200,"injectedStyleTextBytes":14916},"restored-home":{"cssIncludingInjected":193449,"jsGzip9":424200,"injectedStyleTextBytes":14916},"login":{"cssIncludingInjected":119975,"jsGzip9":302779,"injectedStyleTextBytes":14916},"login-to-home":{"cssIncludingInjected":194991,"jsGzip9":422957,"injectedStyleTextBytes":14916},"direct-notes":{"cssIncludingInjected":555625,"jsGzip9":1970311,"injectedStyleTextBytes":16245},"notes-to-home":{"cssIncludingInjected":572158,"jsGzip9":2017830,"injectedStyleTextBytes":16245}};
  const invPath = path.join(output, "emitted-css-and-editor-source-inventory.json");
  if (!complete || !fs.existsSync(invPath)) {
    fs.writeFileSync(path.join(output, "direct-notes-asset-owners.json"), JSON.stringify({source:product,candidate,status:"missing-original-receipt-or-inventory",measures:null})+"\n",{flag:"wx"});
    process.exit(1);
  }
  const budgetOwners=fullNotesClosure(live,json(invPath));
  budgetOwners.status="matched-on-real-entry";
  budgetOwners.comparisonTo500={run:"51732037932",number:500,source:"98bc36fafbd8b62e4455580cb49c134bbbed2232",candidate:"24292d2ba24982e054322e0bf6de80c84a67b194",archiveSha256:"0a0e0ec9f676e71300f2d07694be9335282bdde69cc6c7fa9695cb4d56e7a623",cases:live.cases.map(c=>({scenario:c.scenario,...Object.fromEntries(Object.entries(expected500[c.scenario]).map(([k,old])=>[k,{old,next:c[k],change:c[k]-old}]))}))};
  const expected534 = {"no-vault":{"cssIncludingInjected":120386,"cssRaw":105470,"jsGzip9":300021,"injectedStyleTextBytes":14916,"fontRaw":423684},"vault-to-home":{"cssIncludingInjected":190989,"cssRaw":176073,"jsGzip9":425808,"injectedStyleTextBytes":14916,"fontRaw":668468},"restored-home":{"cssIncludingInjected":190989,"cssRaw":176073,"jsGzip9":425808,"injectedStyleTextBytes":14916,"fontRaw":611008},"login":{"cssIncludingInjected":121928,"cssRaw":107012,"jsGzip9":303212,"injectedStyleTextBytes":14916,"fontRaw":428668},"login-to-home":{"cssIncludingInjected":192531,"cssRaw":177615,"jsGzip9":424568,"injectedStyleTextBytes":14916,"fontRaw":673452},"direct-notes":{"cssIncludingInjected":544577,"cssRaw":528332,"jsGzip9":1819263,"injectedStyleTextBytes":16245,"fontRaw":612220},"notes-to-home":{"cssIncludingInjected":561110,"cssRaw":544865,"jsGzip9":1867116,"injectedStyleTextBytes":16245,"fontRaw":673408}};
  budgetOwners.comparisonTo534 = {number:534, source:"b90b90ae26ce1af01f7caaaccb5a3482403c980b", candidate:"b8d04ac82f7e433feb5e59d0299b8520df689e77", archiveSha256:"04fcbf4b5df25f33430fc20c2575be96d400bca90aced71802aa3cf48f864e14", cases:live.cases.map(c=>({scenario:c.scenario,...Object.fromEntries(Object.entries(expected534[c.scenario]).map(([k,old])=>[k,{old,next:c[k],change:c[k]-old}]))}))};
  const expected546 = {"no-vault":{"cssIncludingInjected":114874,"cssRaw":99958,"jsGzip9":303553,"injectedStyleTextBytes":14916,"fontRaw":423684},"vault-to-home":{"cssIncludingInjected":193620,"cssRaw":178704,"jsGzip9":429927,"injectedStyleTextBytes":14916,"fontRaw":668468},"restored-home":{"cssIncludingInjected":193620,"cssRaw":178704,"jsGzip9":429927,"injectedStyleTextBytes":14916,"fontRaw":611008},"login":{"cssIncludingInjected":116416,"cssRaw":101500,"jsGzip9":306749,"injectedStyleTextBytes":14916,"fontRaw":428668},"login-to-home":{"cssIncludingInjected":195162,"cssRaw":180246,"jsGzip9":428545,"injectedStyleTextBytes":14916,"fontRaw":673452},"direct-notes":{"cssIncludingInjected":547208,"cssRaw":530963,"jsGzip9":1601064,"injectedStyleTextBytes":16245,"fontRaw":612220},"notes-to-home":{"cssIncludingInjected":563741,"cssRaw":547496,"jsGzip9":1648951,"injectedStyleTextBytes":16245,"fontRaw":673408}};
  budgetOwners.comparisonTo546 = {number:546, source:"99e078429463d2194489bc86eb233532a8a6820b", candidate:"ef3849fec92eaf1bbfef0ef6d44ac82f86cbcb7c", archiveSha256:"6cfafbcb494da70be3ddd08cc1b7be43dadd53cbc4fcf3a46db81b7ce98fcbf7", cases:live.cases.map(c=>({scenario:c.scenario,...Object.fromEntries(Object.entries(expected546[c.scenario]).map(([k,old])=>[k,{old,next:c[k],change:c[k]-old}]))}))};
  fs.writeFileSync(path.join(output, "direct-notes-asset-owners.json"),JSON.stringify(budgetOwners,null,2)+"\n",{flag:"wx"});
  process.exit(met ? 0 : 1);
}
const buildInfo = json("apps/desktop/out/build-info.json");
assert.equal(buildInfo.commit, product);
assert.equal(buildInfo.version, json("package.json").version);
assert(Number.isFinite(Date.parse(buildInfo.builtAt)));

// Optional attribution from the actual emitted graph. The package-name/version pairs below were
// derived from this source's immutable lockfile, limited to reviewed public registry packages.
// Never publish unrecognized IDs, filesystem paths, manifests, module names or inferred gzip costs.
function rendererPackageGroups(root, listed) {
  const trusted = new Set(listed);
  const names = new Set(listed.map(x => x.slice(0, x.lastIndexOf("@"))));
  const memo = new Map();
  function sourceOwner(id) {
    if (typeof id !== "string" || /[\\:\0?#%]/.test(id) || path.isAbsolute(id)) return null;
    const parts = id.split("/");
    if (parts.some(x => !x || x === "." || x === "..")) return null;
    const at = parts.lastIndexOf("node_modules");
    if (at < 0 || !parts[at + 1]) return null;
    const scoped = parts[at + 1].startsWith("@"), end = at + (scoped ? 3 : 2);
    const name = parts.slice(at + 1, end).join("/");
    if (!names.has(name) || parts.length <= end) return null;
    const dir = path.join(root, ...parts.slice(0, end));
    if (!memo.has(dir)) {
      let result = null;
      try {
        const file = path.join(dir, "package.json");
        const stat = fs.lstatSync(file);
        if (stat.isFile() && stat.size <= 524288 && fs.realpathSync.native(file) === file) {
          const value = JSON.parse(fs.readFileSync(file,"utf8"));
          if(value.name === name && typeof value.version === "string" && trusted.has(name+"@"+value.version)) result=name+"@"+value.version;
        }
      } catch { /* A diagnostic gap is explicitly counted, never a resource or product pass. */ }
      memo.set(dir, result);
    }
    return memo.get(dir);
  }
  return (sources, tracked) => {
    const counts = new Map();
    let unattributed = 0;
    for (const id of sources) {
      if (tracked.has(id)) continue;
      const owner = sourceOwner(id);
      if (owner) counts.set(owner,(counts.get(owner) ?? 0) + 1);
      else unattributed++;
    }
    return { unit:"emitted module IDs, not bytes", lockedPublicPackages:Object.fromEntries([...counts].sort(([a],[b])=>a<b?-1:a>b?1:0)), unattributed };
  };
}

function loadGraph(root, entries) {
  const bytes = fs.readFileSync(path.join(root, "renderer-graph.json"));
  const value = JSON.parse(bytes.toString("utf8"));
  assert.deepEqual(value.entries, entries);
  assert(value.graph && typeof value.graph === "object" && Array.isArray(value.runtimeAssets));
  const nodes = Object.keys(value.graph).length;
  assert(nodes > 0, "missing emitted graph nodes");
  return { root, value, sha256: rendererDigest(bytes), nodes, entries: Object.keys(entries).length };
}
const dual = loadGraph("apps/desktop/out/renderer-graph", {
  desktop: "desktop/src/renderer/desktop.html",
  web: "web/web.html",
});
const standalone = loadGraph("apps/web/out/renderer-graph", { web: "web.html" });
const projections = [
  { kind: "desktop", host: "desktop", root: "apps/desktop/out/renderer", graph: dual },
  { kind: "dual-web", host: "web", root: "apps/web/dist", graph: dual },
  { kind: "standalone-web", host: "web", root: "apps/web/out/standalone", graph: standalone },
];

function inspect({ kind, host, root, graph }) {
  const manifest = loadRendererManifest(root, host);
  verifyRendererEntry(root, manifest);
  const files = Object.entries(manifest.files);
  assert.deepEqual(listRendererFiles(root), [RENDERER_MANIFEST, ...Object.keys(manifest.files)].sort());
  const counts = {
    kind,
    host,
    manifestSha256: rendererDigest(fs.readFileSync(path.join(root, RENDERER_MANIFEST))),
    files: files.length,
    required: 0,
    shared: 0,
    graphNodes: 0,
    requiredCssFiles: 0,
    requiredCssRawBytes: 0,
    requiredJsFiles: 0,
    requiredJsRawBytes: 0,
    requiredJsGzipLevel9Bytes: 0,
    bytes: 0,
  };
  for (const runtime of graph.value.runtimeAssets) assert(manifest.files[runtime], "runtime asset missing");
  for (const [name, meta] of files) {
    const bytes = fs.readFileSync(rendererAssetFile(root, name, meta));
    assert.equal(rendererDigest(bytes), meta.sha256, "projected file digest mismatch");
    counts.bytes += bytes.byteLength;
    if (meta.shared) counts.shared++;
    if (meta.required) {
      counts.required++;
      if (name.endsWith(".css")) {
        counts.requiredCssFiles++;
        counts.requiredCssRawBytes += bytes.byteLength;
      }
      if (name.endsWith(".js")) {
        counts.requiredJsFiles++;
        counts.requiredJsRawBytes += bytes.byteLength;
        counts.requiredJsGzipLevel9Bytes += gzipSync(bytes, { level: 9 }).byteLength;
      }
    }
    // The product projector already enforces source provenance (including CSS
    // url dependencies and native adapter isolation) while deriving these
    // manifests. Independently check emitted chunk edges and inherited flags.
    const node = graph.value.graph[name];
    if (!node) continue;
    counts.graphNodes++;
    assert(
      Array.isArray(node.modules) &&
        Array.isArray(node.imports) &&
        Array.isArray(node.assets) &&
        Array.isArray(node.dynamicImports),
      "malformed emitted chunk graph",
    );
    for (const next of [...node.imports, ...node.assets]) {
      assert(manifest.files[next], "missing static graph dependency");
      if (meta.required) assert(manifest.files[next].required, "required graph edge became optional");
    }
    for (const next of node.dynamicImports) assert(manifest.files[next], "missing dynamic graph dependency");
  }
  assert(counts.graphNodes > 0 && counts.requiredCssFiles > 0 && counts.requiredJsFiles > 0);
  return { manifest, counts };
}
const inspected = projections.map(inspect);
const desktop = inspected[0].manifest;
const web = inspected[1].manifest;
for (const [left, right] of [
  [desktop, web],
  [web, desktop],
]) {
  for (const [name, meta] of Object.entries(left.files)) {
    const other = right.files[name];
    assert.equal(meta.shared, Boolean(other), "dual projection shared relation mismatch");
    if (other) {
      assert.equal(other.shared, true);
      assert.equal(meta.sha256, other.sha256, "dual projection shared digest mismatch");
      assert.equal(meta.size, other.size);
    }
  }
}
assert.equal(inspected[2].counts.shared, 0);
assert(inspected[0].counts.shared > 0, "dual projection unexpectedly has no shared assets");

// Packed desktop is sparse, not a fourth runnable renderer projection.
const sparseRoot = "apps/desktop/dist/renderer";
assert.equal(
  rendererDigest(fs.readFileSync(path.join(sparseRoot, RENDERER_MANIFEST))),
  inspected[0].counts.manifestSha256,
);
assert.deepEqual(
  listRendererFiles(sparseRoot),
  [
    RENDERER_MANIFEST,
    ...Object.entries(desktop.files)
      .filter(([, meta]) => !meta.shared)
      .map(([name]) => name),
  ].sort(),
);
for (const [name, meta] of Object.entries(desktop.files)) {
  if (!meta.shared)
    assert.equal(rendererDigest(fs.readFileSync(rendererAssetFile(sparseRoot, name, meta))), meta.sha256);
}
const evidence = {
  purpose: "A14 same-source renderer structure, not E1 transfer/timing or final acceptance",
  product,
  candidate,
  buildInfo,
  os: process.platform,
  arch: process.arch,
  node: process.version,
  graphs: {
    dual: { sha256: dual.sha256, nodes: dual.nodes, entries: dual.entries },
    standalone: { sha256: standalone.sha256, nodes: standalone.nodes, entries: standalone.entries },
  },
  projections: inspected.map(({ counts }) => counts),
  sparseDesktopVerified: true,
};
if (process.argv[2] === "--source-inventory") {
  // Inventory only: emitted source IDs (filtered against the immutable Git tree)
  // and exact bytes of served CSS. A containing JS chunk is not a claim that a
  // module owns a particular CSS rule. No source text, selectors, URLs or logs.
  const trackedEditor = new Set(
    execFileSync("git", ["ls-tree", "-rz", "--name-only", "HEAD", "--", "packages/editor/src"], {
      encoding: "utf8",
      maxBuffer: 4 * 1024 * 1024,
    })
      .split("\0")
      .filter(Boolean),
  );
  function emittedEditorModules(bundle) {
    const modules = new Set();
    for (const chunk of Object.values(bundle.value.graph))
      for (const id of chunk.modules ?? []) if (trackedEditor.has(id)) modules.add(id);
    return [...modules].sort();
  }
  const layerFamilies = new Set(["theme", "tokens", "base", "vendor", "components", "shell", "modules", "properties"]);
  const postcss = createRequire(path.resolve("package.json"))("postcss");
  const fingerprints = new Map();
  function cssStructure(root, name, meta) {
    let result = fingerprints.get(meta.sha256);
    if (!result) {
      const bytes = fs.readFileSync(rendererAssetFile(root, name, meta));
      const layers = {};
      const add = (label, n) => {
        layers[label] = (layers[label] ?? 0) + n;
      };
      // Keep container-free CSS bytes apart: report top-level syntactic-node
      // spans by first @layer, with all separators/BOM accounted explicitly.
      const css = postcss.parse(bytes.toString("utf8"));
      let nodes = 0;
      for (const n of css.nodes) {
        const size = Buffer.byteLength(n.toString());
        nodes += size;
        if (n.type === "atrule" && n.name === "layer" && n.nodes) {
          const key = n.params.trim().split(".")[0];
          add(layerFamilies.has(key) ? key : "other-layer", size);
        } else add(n.type === "atrule" && n.name === "layer" ? "layer-order-or-import" : "unlayered-or-other", size);
      }
      const palettes = new Set(),
        modes = new Set();
      let groupedPaletteRules = 0,
        fallback = false,
        darkFallback = false;
      css.walkAtRules("layer", (layer) => {
        if (layer.params !== "theme" || !layer.nodes) return;
        layer.walkRules((rule) => {
          const present = new Set();
          for (const sel of rule.selectors) {
            for (const v of sel.matchAll(/\[data-theme=["']?(claude|apple|notion|vercel)["']?\]/g)) {
              palettes.add(v[1]);
              present.add(v[1]);
            }
            for (const v of sel.matchAll(/\[data-mode=["']?(light|dark)["']?\]/g)) modes.add(v[1]);
            if (sel.includes(":root:not([data-theme])")) {
              let ancestor = rule.parent;
              fallback = true;
              while (ancestor) {
                if (
                  ancestor.type === "atrule" &&
                  ancestor.name === "media" &&
                  /prefers-color-scheme\s*:\s*dark/.test(ancestor.params)
                )
                  darkFallback = true;
                ancestor = ancestor.parent;
              }
            }
          }
          if (present.size > 1) groupedPaletteRules++;
        });
      });
      result = {
        layers,
        separators: bytes.length - nodes,
        themeStructure: {
          palettes: [...palettes].sort(),
          modes: [...modes].sort(),
          groupedPaletteRules,
          fallback,
          darkFallback,
        },
      };
      assert(result.separators >= 0);
      fingerprints.set(meta.sha256, result);
    }
    return result;
  }
  const npmOwners = rendererPackageGroups(fs.realpathSync.native(process.cwd()), ["@codemirror/autocomplete@6.20.4","@codemirror/commands@6.11.1","@codemirror/lang-css@6.3.1","@codemirror/lang-html@6.4.11","@codemirror/lang-html@6.4.12","@codemirror/lang-javascript@6.2.5","@codemirror/lang-json@6.0.2","@codemirror/lang-markdown@6.5.0","@codemirror/lang-python@6.2.1","@codemirror/lang-rust@6.0.2","@codemirror/lang-yaml@6.1.3","@codemirror/language@6.13.1","@codemirror/legacy-modes@6.5.3","@codemirror/lint@6.9.7","@codemirror/lint@6.9.8","@codemirror/search@6.7.2","@codemirror/state@6.7.6","@codemirror/streamparser@6.0.0","@codemirror/view@6.43.15","@floating-ui/core@1.8.0","@floating-ui/dom@1.8.0","@floating-ui/react-dom@2.1.9","@floating-ui/utils@0.2.12","@lezer/common@1.5.5","@lezer/css@1.3.9","@lezer/highlight@1.2.5","@lezer/html@1.3.13","@lezer/javascript@1.5.6","@lezer/json@1.0.3","@lezer/lr@1.4.12","@lezer/markdown@1.8.1","@lezer/python@1.1.19","@lezer/rust@1.0.3","@lezer/yaml@1.0.4","@lingui/babel-plugin-extract-messages@6.12.0","@lingui/babel-plugin-lingui-macro@6.12.0","@lingui/babel-plugin-lingui-macro@6.5.0","@lingui/cli@6.12.0","@lingui/conf@6.12.0","@lingui/conf@6.5.0","@lingui/core@6.12.0","@lingui/core@6.5.0","@lingui/format-po@6.12.0","@lingui/message-utils@6.12.0","@lingui/message-utils@6.5.0","@lingui/native-tools-android-arm64@0.2.0","@lingui/native-tools-darwin-arm64@0.2.0","@lingui/native-tools-darwin-x64@0.2.0","@lingui/native-tools-linux-arm64-gnu@0.2.0","@lingui/native-tools-linux-arm64-musl@0.2.0","@lingui/native-tools-linux-x64-gnu@0.2.0","@lingui/native-tools-linux-x64-musl@0.2.0","@lingui/native-tools-win32-arm64-msvc@0.2.0","@lingui/native-tools-win32-x64-msvc@0.2.0","@lingui/native-tools@0.2.0","@lingui/react@6.5.0","@lingui/vite-plugin@6.12.0","@orama/orama@3.1.18","@radix-ui/number@1.1.1","@radix-ui/primitive@1.1.3","@radix-ui/primitive@1.1.7","@radix-ui/react-accessible-icon@1.1.7","@radix-ui/react-accordion@1.2.12","@radix-ui/react-alert-dialog@1.1.15","@radix-ui/react-arrow@1.1.15","@radix-ui/react-arrow@1.1.7","@radix-ui/react-aspect-ratio@1.1.7","@radix-ui/react-avatar@1.1.10","@radix-ui/react-checkbox@1.3.3","@radix-ui/react-collapsible@1.1.12","@radix-ui/react-collection@1.1.15","@radix-ui/react-collection@1.1.7","@radix-ui/react-compose-refs@1.1.2","@radix-ui/react-compose-refs@1.1.5","@radix-ui/react-context-menu@2.2.16","@radix-ui/react-context@1.1.2","@radix-ui/react-context@1.2.2","@radix-ui/react-dialog@1.1.15","@radix-ui/react-dialog@1.1.23","@radix-ui/react-direction@1.1.1","@radix-ui/react-direction@1.1.4","@radix-ui/react-dismissable-layer@1.1.11","@radix-ui/react-dismissable-layer@1.1.19","@radix-ui/react-dropdown-menu@2.1.16","@radix-ui/react-focus-guards@1.1.3","@radix-ui/react-focus-guards@1.1.6","@radix-ui/react-focus-scope@1.1.16","@radix-ui/react-focus-scope@1.1.7","@radix-ui/react-form@0.1.8","@radix-ui/react-hover-card@1.1.15","@radix-ui/react-id@1.1.1","@radix-ui/react-id@1.1.4","@radix-ui/react-label@2.1.7","@radix-ui/react-menu@2.1.16","@radix-ui/react-menubar@1.1.16","@radix-ui/react-navigation-menu@1.2.14","@radix-ui/react-one-time-password-field@0.1.8","@radix-ui/react-password-toggle-field@0.1.3","@radix-ui/react-popover@1.1.15","@radix-ui/react-popover@1.1.23","@radix-ui/react-popper@1.2.8","@radix-ui/react-popper@1.3.7","@radix-ui/react-portal@1.1.17","@radix-ui/react-portal@1.1.9","@radix-ui/react-presence@1.1.10","@radix-ui/react-presence@1.1.5","@radix-ui/react-primitive@2.1.10","@radix-ui/react-primitive@2.1.3","@radix-ui/react-progress@1.1.7","@radix-ui/react-radio-group@1.3.8","@radix-ui/react-roving-focus@1.1.11","@radix-ui/react-roving-focus@1.1.19","@radix-ui/react-scroll-area@1.2.10","@radix-ui/react-select@2.2.6","@radix-ui/react-separator@1.1.7","@radix-ui/react-slider@1.3.6","@radix-ui/react-slot@1.2.3","@radix-ui/react-slot@1.3.3","@radix-ui/react-switch@1.2.6","@radix-ui/react-switch@1.3.7","@radix-ui/react-tabs@1.1.13","@radix-ui/react-toast@1.2.15","@radix-ui/react-toggle-group@1.1.11","@radix-ui/react-toggle@1.1.10","@radix-ui/react-toolbar@1.1.11","@radix-ui/react-tooltip@1.2.16","@radix-ui/react-tooltip@1.2.8","@radix-ui/react-use-callback-ref@1.1.1","@radix-ui/react-use-callback-ref@1.1.4","@radix-ui/react-use-controllable-state@1.2.2","@radix-ui/react-use-controllable-state@1.2.6","@radix-ui/react-use-effect-event@0.0.2","@radix-ui/react-use-effect-event@0.0.5","@radix-ui/react-use-escape-keydown@1.1.1","@radix-ui/react-use-is-hydrated@0.1.0","@radix-ui/react-use-is-hydrated@0.1.3","@radix-ui/react-use-layout-effect@1.1.1","@radix-ui/react-use-layout-effect@1.1.4","@radix-ui/react-use-previous@1.1.1","@radix-ui/react-use-rect@1.1.1","@radix-ui/react-use-rect@1.1.4","@radix-ui/react-use-size@1.1.1","@radix-ui/react-use-size@1.1.4","@radix-ui/react-visually-hidden@1.2.11","@radix-ui/react-visually-hidden@1.2.3","@radix-ui/rect@1.1.1","@radix-ui/rect@1.1.3","@tanstack/query-core@5.101.2","@tanstack/query-core@5.107.1","@tanstack/react-query@5.101.2","@tanstack/react-query@5.107.1","@tanstack/react-table@8.21.3","@tanstack/react-virtual@3.13.12","@tanstack/table-core@8.21.3","@tanstack/virtual-core@3.13.12","@tiptap/core@3.22.3","@tiptap/extension-blockquote@3.22.3","@tiptap/extension-bold@3.22.3","@tiptap/extension-bubble-menu@3.22.3","@tiptap/extension-bullet-list@3.22.3","@tiptap/extension-code-block@3.22.3","@tiptap/extension-code@3.22.3","@tiptap/extension-collaboration@3.22.3","@tiptap/extension-document@3.22.3","@tiptap/extension-drag-handle@3.22.3","@tiptap/extension-dropcursor@3.22.3","@tiptap/extension-file-handler@3.22.3","@tiptap/extension-floating-menu@3.22.3","@tiptap/extension-gapcursor@3.22.3","@tiptap/extension-hard-break@3.22.3","@tiptap/extension-heading@3.22.3","@tiptap/extension-highlight@3.22.3","@tiptap/extension-horizontal-rule@3.22.3","@tiptap/extension-image@3.22.3","@tiptap/extension-italic@3.22.3","@tiptap/extension-link@3.22.3","@tiptap/extension-list-item@3.22.3","@tiptap/extension-list-keymap@3.22.3","@tiptap/extension-list@3.22.3","@tiptap/extension-node-range@3.22.3","@tiptap/extension-ordered-list@3.22.3","@tiptap/extension-paragraph@3.22.3","@tiptap/extension-placeholder@3.22.3","@tiptap/extension-strike@3.22.3","@tiptap/extension-table@3.22.3","@tiptap/extension-text-style@3.22.3","@tiptap/extension-text@3.22.3","@tiptap/extension-underline@3.22.3","@tiptap/extensions@3.22.3","@tiptap/pm@3.22.4","@tiptap/react@3.22.3","@tiptap/starter-kit@3.22.3","@tiptap/suggestion@3.22.3","@tiptap/y-tiptap@3.0.3","ajv-formats@2.1.1","ajv-formats@3.0.1","ajv@8.20.0","date-fns@4.4.0","dayjs@1.11.23","diff@8.0.4","diff@9.0.0","frimousse@0.3.0","highlight.js@11.11.1","highlight.js@11.11.2","katex@0.16.47","lib0@0.2.117","lowlight@3.3.0","lucide-react@1.70.0","markdownlint@0.41.1","mdast-util-from-markdown@2.0.3","mdast-util-from-markdown@2.1.0","mdast-util-math@3.0.0","mdast-util-mdx-expression@2.0.1","mdast-util-mdx-jsx@3.2.0","mdast-util-mdx@3.0.0","mdast-util-to-hast@13.2.1","mdast-util-to-markdown@2.1.2","mdast-util-to-string@4.0.0","mermaid@11.12.2","micromark-extension-mdx@2.1.0","micromark-util-classify-character@2.0.1","micromark-util-decode-numeric-character-reference@2.0.2","micromark-util-sanitize-uri@2.0.1","micromark-util-types@2.0.2","micromark-util-types@2.0.3","micromark@4.0.2","micromark@4.0.3","pdfjs-dist@6.3.289","picomatch@2.3.2","picomatch@4.0.7","prosemirror-changeset@2.4.1","prosemirror-commands@1.7.1","prosemirror-dropcursor@1.8.3","prosemirror-gapcursor@1.4.1","prosemirror-history@1.5.0","prosemirror-keymap@1.2.3","prosemirror-model@1.25.4","prosemirror-schema-list@1.5.1","prosemirror-state@1.4.4","prosemirror-tables@1.8.5","prosemirror-transform@1.12.0","prosemirror-view@1.41.8","react-day-picker@9.14.0","react-dom@19.3.1","react-is@16.13.1","react-is@17.0.2","react-is@18.3.1","react@19.3.1","rehype-parse@9.0.1","rehype-remark@10.0.1","rehype-stringify@10.0.1","remark-frontmatter@5.0.0","remark-gfm@4.0.1","remark-github-alerts@0.1.1","remark-math@6.0.0","remark-parse@11.0.0","remark-rehype@11.1.2","remark-stringify@11.0.0","scheduler@0.28.0","unified@11.0.5","y-codemirror.next@0.3.5","y-protocols@1.0.7","yaml@2.9.1","yjs@13.6.31","zod@3.25.76","zod@4.6.7"]);
  const trackedSources = new Set(
    execFileSync("git", ["ls-tree", "-rz", "--name-only", "HEAD"], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 })
      .split("\0")
      .filter(Boolean),
  );
  const inventory = {
    purpose: "shipping source-file reachability and emitted bytes, not CSS usage or per-feature byte attribution",
    product,
    candidate,
    editorModules: { dual: emittedEditorModules(dual), standalone: emittedEditorModules(standalone) },
    projections: projections.map(({ kind, root, graph }, index) => {
      const manifest = inspected[index].manifest;
      return {
        kind,
        js: Object.entries(manifest.files)
          .filter(([name]) => /\.m?js$/.test(name))
          .map(([name, m]) => {
            const buf = fs.readFileSync(rendererAssetFile(root, name, m));
            const node = graph.value.graph[name];
            const sources = node?.modules ?? [];
            const tracked = sources.filter((id) => trackedSources.has(id)).sort();
            return {
              name,
              sha256: m.sha256,
              required: m.required,
              raw: m.size,
              gzip9: gzipSync(buf, { level: 9 }).byteLength,
              graphNode: !!node,
              trackedSources: tracked,
              otherSourceCount: sources.length - tracked.length,
              publicDependencyGroups: npmOwners(sources, trackedSources),
              staticImports: node?.imports ?? null,
              dynamicImports: node?.dynamicImports ?? null,
              assets: node?.assets ?? null,
            };
          }),
        css: Object.entries(manifest.files)
          .filter(([name]) => name.endsWith(".css"))
          .map(([name, m]) => ({
            name,
            raw: m.size,
            sha256: m.sha256,
            required: m.required,
            ...cssStructure(root, name, m),
            directAssetReferrers: Object.entries(graph.value.graph)
              .filter(([, node]) => node.assets?.includes(name))
              .map(([key]) => key)
              .sort(),
          })),
      };
    }),
  };
  inventory.requiredTheme = inventory.projections.map(({ kind, css }) => {
    const entries = css.filter((c) => c.required && c.layers.theme);
    const bytes = entries.reduce((n, c) => n + c.layers.theme, 0),
      palettes = [...new Set(entries.flatMap((c) => c.themeStructure.palettes))].sort(),
      modes = [...new Set(entries.flatMap((c) => c.themeStructure.modes))].sort();
    return {
      kind,
      bytes,
      referenceRun470Bytes: 25944,
      changeFrom470: bytes - 25944,
      palettes,
      modes,
      groupedPaletteRules: entries.reduce((n, c) => n + c.themeStructure.groupedPaletteRules, 0),
      fallback: entries.some((c) => c.themeStructure.fallback),
      darkFallback: entries.some((c) => c.themeStructure.darkFallback),
    };
  });
  inventory.editorCoverage = Object.fromEntries(
    Object.entries(inventory.editorModules).map(([key, ids]) => [
      key,
      {
        explorer: ids.includes("packages/editor/src/host/explorer.tsx"),
        vendor: ids.some((id) => id.startsWith("packages/editor/src/vendor/open-knowledge/")),
      },
    ]),
  );
  fs.writeFileSync(
    path.join(output, "emitted-css-and-editor-source-inventory.json"),
    JSON.stringify(inventory, null, 2) + "\n",
    { flag: "wx" },
  );

  for (const t of inventory.requiredTheme) {
    assert.deepEqual(t.palettes, ["apple", "claude", "notion", "vercel"], "shipped palette coverage");
    assert.deepEqual(t.modes, ["dark", "light"], "shipped explicit mode coverage");
    assert(t.fallback && t.darkFallback, "shipped no-JS theme fallback coverage");
    assert(
      t.groupedPaletteRules > 0 && t.bytes > 0 && t.changeFrom470 < 0,
      "shipped grouped theme and byte reduction unavailable",
    );
  }
  process.exit(0);
}
fs.writeFileSync(path.join(output, "renderer-structure.json"), JSON.stringify(evidence, null, 2) + "\n", {
  flag: "wx",
});
console.log("A14 structural source and digest checks passed", evidence.projections.length);
