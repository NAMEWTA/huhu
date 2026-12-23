import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { SystemDeletion, VaultFiles, type SystemTrashPort } from "../src/index.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function setup(port: SystemTrashPort, now = Date.now) {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-system-delete-"));
  roots.push(root);
  const files = new VaultFiles(root);
  mkdirSync(files.abs("Folder"));
  writeFileSync(files.abs("Folder/note.md"), "original");
  return { files, deletion: new SystemDeletion(files, port, now) };
}

test("a refusal preserves the item and confirmation verifies owner, revision and live policy", async () => {
  let allowed = true;
  const beforeCommit = () => {
    if (!allowed) throw new Error("authorization revoked");
  };
  const port = vi.fn(async () => false);
  const { files, deletion } = setup(port);
  const first = await deletion.remove("Folder", { owner: "a", beforeCommit });
  if (first.status !== "confirm-permanent") throw new Error("fixture requires refusal");
  const confirmation = { token: first.token, revision: first.revision };
  await expect(deletion.remove("Folder", { owner: "b", confirmation })).rejects.toMatchObject({
    code: "INVALID_INPUT",
  });
  allowed = false;
  await expect(deletion.remove("Folder", { owner: "a", confirmation, beforeCommit })).rejects.toThrow(
    "authorization revoked",
  );
  expect(files.read("Folder/note.md")?.bytes.toString()).toBe("original");

  allowed = true;
  await files.write("Folder/note.md", Buffer.from("changed"));
  await expect(deletion.remove("Folder", { owner: "a", confirmation, beforeCommit })).rejects.toMatchObject({
    code: "VERSION_CONFLICT",
  });
  const second = await deletion.remove("Folder", { owner: "a" });
  if (second.status !== "confirm-permanent") throw new Error("fixture requires refusal");
  expect(
    await deletion.remove("Folder", {
      owner: "a",
      confirmation: { revision: second.revision, token: second.token },
      beforeCommit,
    }),
  ).toEqual({ path: "Folder", status: "removed", disposition: "deleted" });
  expect(files.exists("Folder")).toBe(false);
  expect(port).toHaveBeenCalledTimes(2);
});

test("a stale file revision, protected child or unknown OS result grants no confirmation", async () => {
  const port = vi.fn(async () => {
    throw new Error("lost reply");
  });
  const { files, deletion } = setup(port);
  await expect(deletion.remove("Folder/note.md", { owner: "a", expectedVersion: "stale" })).rejects.toMatchObject({
    code: "VERSION_CONFLICT",
  });
  mkdirSync(files.abs("Folder/.git"));
  await expect(deletion.remove("Folder", { owner: "a" })).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
  expect(port).not.toHaveBeenCalled();
  await expect(deletion.remove("Folder/note.md", { owner: "a" })).rejects.toThrow("lost reply");
  expect(files.exists("Folder/note.md")).toBe(true);
});

test("system removal reserves the directory until the host reply", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const port = vi.fn(async () => {
    await gate;
    renameSync(files.abs("Folder"), files.abs("System fixture"));
    return true;
  });
  const { files, deletion } = setup(port);
  const version = files.currentVersion("Folder/note.md");
  const removing = deletion.remove("Folder", { owner: "a" });
  await vi.waitFor(() => expect(port).toHaveBeenCalledOnce());
  const stale = expect(
    files.write("Folder/note.md", Buffer.from("late"), { expectedVersion: version }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  release();
  expect(await removing).toMatchObject({ status: "removed", disposition: "trash" });
  await stale;
  expect(files.read("System fixture/note.md")?.bytes.toString()).toBe("original");
});
