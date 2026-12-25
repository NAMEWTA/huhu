import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { directoryIdentity, Vault } from "../src/index.js";

test("已确认普通父目录被用户移走后创建必须拒绝且不复生空父目录", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-existing-parent-"));
  const vault = await Vault.open(root, { create: true });
  const parent = path.join(root, "普通目录");
  const moved = path.join(root, "原目录移走");
  try {
    mkdirSync(parent);
    writeFileSync(path.join(parent, "原笔记.md"), "保留原稿");
    const identity = directoryIdentity(parent);
    // Ordinary user moves a directory after a previously confirmed path.
    renameSync(parent, moved);
    let rejection: unknown;
    try {
      await vault.files.write("普通目录/未来.md", Buffer.from("new"), {
        expectedVersion: null,
        expectedParentIdentity: identity,
        beforeCommit: () => {
          if (directoryIdentity(parent) !== identity) throw new Error("confirmed parent changed");
        },
      });
    } catch (error) {
      rejection = error;
    }
    expect(rejection).toBeDefined();
    // This is the substantive old failure: the original write recreated an
    // empty parent before its callback could reject the new identity.
    expect(existsSync(parent)).toBe(false);
    expect(readFileSync(path.join(moved, "原笔记.md"), "utf8")).toBe("保留原稿");
    expect(rejection).toMatchObject({ code: "VERSION_CONFLICT" });
  } finally {
    try {
      await vault.close();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

test("明确绑定真实未变父目录可正常独占新建；不影响相邻文件与原普通默认创建", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-existing-parent-ok-"));
  const vault = await Vault.open(root, { create: true });
  const parent = path.join(root, "普通目录");
  try {
    mkdirSync(parent);
    writeFileSync(path.join(parent, "原笔记.md"), "相邻原稿");
    const identity = directoryIdentity(parent);
    let checked = false;
    await vault.files.write("普通目录/未来.md", Buffer.from("已确认正文"), {
      expectedVersion: null,
      expectedParentIdentity: identity,
      beforeCommit: () => {
        checked = true;
        expect(directoryIdentity(parent)).toBe(identity);
      },
    });
    expect(checked).toBe(true);
    expect(readFileSync(path.join(parent, "未来.md"), "utf8")).toBe("已确认正文");
    expect(readFileSync(path.join(parent, "原笔记.md"), "utf8")).toBe("相邻原稿");
    // No accidental generic-use of this narrowly confirmed-parent flag.
    await expect(
      vault.files.write("普通目录/无确认.md", Buffer.from("no"), {
        expectedVersion: null,
        expectedParentIdentity: identity,
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(existsSync(path.join(parent, "无确认.md"))).toBe(false);
    await expect(
      vault.files.write("普通目录/原笔记.md", Buffer.from("no"), {
        expectedVersion: vault.files.currentVersion("普通目录/原笔记.md"),
        expectedParentIdentity: identity,
        beforeCommit: () => undefined,
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(readFileSync(path.join(parent, "原笔记.md"), "utf8")).toBe("相邻原稿");
    // This opt-in must not change the existing generic create semantics.
    await vault.files.write("普通默认/仍可新建.md", Buffer.from("原默认行为"), { expectedVersion: null });
    expect(readFileSync(path.join(root, "普通默认/仍可新建.md"), "utf8")).toBe("原默认行为");
  } finally {
    try {
      await vault.close();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});
