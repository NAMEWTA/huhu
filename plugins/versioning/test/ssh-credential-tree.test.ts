import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { sshCredentialPaths, validateSshCredentialGroup } from "@huhu/kernel";
import { beforeAll, expect, test } from "vitest";
import { sshCredentials, sshFiles } from "./fixtures/ssh-credentials.js";

let group: Awaited<ReturnType<typeof sshCredentials>>;
beforeAll(async () => {
  group = await sshCredentials();
});

function invalid(files: ReadonlyMap<string, Buffer>) {
  expect(() => validateSshCredentialGroup(files)).toThrow(
    expect.objectContaining({
      code: "INVALID_INPUT",
      message: "SSH 主机与凭据文件不完整或损坏",
      details: undefined,
    }),
  );
}

test("真实加密主机可自动解锁或仅保留口令封装，缺项、孤立凭据和额外文件均拒绝", () => {
  const { hosts, wrapping, unlock } = group;
  const files = sshFiles(group);
  expect(sshCredentialPaths).toEqual([...files.keys()]);
  const original = Buffer.from(files.get(sshCredentialPaths[2])!);
  validateSshCredentialGroup(files);
  expect(files.get(sshCredentialPaths[2])!.equals(original)).toBe(true);
  validateSshCredentialGroup(sshFiles({ hosts, wrapping }));
  validateSshCredentialGroup(new Map());
  for (const subset of [{ hosts }, { wrapping }, { unlock }, { hosts, unlock }, { wrapping, unlock }])
    invalid(sshFiles(subset));
  invalid(files.set(".huhu/ssh/credentials/other.json", Buffer.from("{}")));
});

test("无密码、仅代理、引用密钥库、待重配以及删完最后一台主机均可同步", () => {
  const { hosts, wrapping } = group;
  const row = hosts.entries[0]!;
  const direct = { ...row, bindings: [] };
  const agent = { ...direct, definition: { ...row.definition, authKind: "agent" } };
  const key = { ...direct, definition: { ...row.definition, authKind: "key", keyId: randomUUID() } };
  const pending = { ...row, bindings: [{ ...row.bindings[0]!, ciphertext: null }] };
  for (const entry of [direct, agent, key, pending]) {
    const plain = { ...hosts, keyId: null, entries: [entry] };
    validateSshCredentialGroup(sshFiles({ hosts: plain }));
    invalid(sshFiles({ hosts: plain, wrapping }));
  }
  validateSshCredentialGroup(sshFiles({ ...group, hosts: { ...hosts, entries: [] } }));
});

test("主机类型、用途、主机标识、未知明文字段和密钥引用按 SSH 结构检查", () => {
  const { hosts } = group;
  const row = hosts.entries[0]!;
  const ref = row.bindings[0]!;
  for (const entries of [
    [row, row],
    [{ ...row, bindings: [ref, ref] }],
    [{ ...row, bindings: [{ ...ref, purpose: "privateKey" }] }],
    [{ ...row, entityId: "invalid" }],
    [{ ...row, definition: { ...row.definition, password: "synthetic SSH password" } }],
    [{ ...row, definition: { ...row.definition, keyId: randomUUID(), authKind: "key" } }],
    [{ ...row, definition: { ...row.definition, port: 65536 } }],
  ]) {
    invalid(sshFiles({ hosts: { ...hosts, entries }, wrapping: group.wrapping }));
  }
  invalid(sshFiles({ hosts: { ...hosts, keyId: null } }));
  invalid(sshFiles({ ...group, hosts: { ...hosts, keyId: randomUUID() } }));
});

test("手动解锁分支仍核对封装校验和、固定长度及每份密文的信封结构", () => {
  const { hosts, wrapping } = group;
  const row = hosts.entries[0]!;
  const ref = row.bindings[0]!;
  invalid(sshFiles({ hosts, wrapping: { ...wrapping, checksum: "0".repeat(64) } }));
  const malformed = randomBytes(Buffer.from(wrapping.wrapped, "base64").length).toString("base64");
  for (const wrapped of [ref.ciphertext, malformed]) {
    const header = { format: 1, id: wrapping.id, salt: wrapping.salt, wrapped };
    const checksum = createHash("sha256").update(JSON.stringify(header)).digest("hex");
    invalid(sshFiles({ hosts, wrapping: { ...header, checksum } }));
  }
  for (const ciphertext of ["", "not-base64!", "YWJj", Buffer.alloc(100).toString("base64")]) {
    const entries = [{ ...row, bindings: [{ ...ref, ciphertext }] }];
    invalid(sshFiles({ hosts: { ...hosts, entries }, wrapping }));
  }
});

test("自动解锁拒绝伪造证明、错误密钥、目标替换和认证标签失效，保留不影响认证的编辑", () => {
  const { hosts, unlock, wrapping } = group;
  const row = hosts.entries[0]!;
  const ref = row.bindings[0]!;
  for (const patch of [{ id: randomUUID() }, { key: wrapping.salt }, { proof: "0".repeat(64) }])
    invalid(sshFiles({ ...group, unlock: { ...unlock, ...patch } }));
  const key = randomBytes(32);
  const proof = createHmac("sha256", key)
    .update(JSON.stringify(["huhu/ssh/unlock/v1", unlock.id, wrapping.checksum]))
    .digest("hex");
  invalid(sshFiles({ ...group, unlock: { ...unlock, key: key.toString("base64"), proof } }));
  const damaged = Buffer.from(ref.ciphertext, "base64");
  damaged[damaged.length - 1] = damaged.at(-1)! ^ 1;
  for (const patch of [
    { definition: { ...row.definition, user: "other" } },
    { bindings: [{ ...ref, id: randomUUID() }] },
    { bindings: [{ ...ref, ciphertext: damaged.toString("base64") }] },
  ]) {
    invalid(sshFiles({ ...group, hosts: { ...hosts, entries: [{ ...row, ...patch }] } }));
  }
  const definition = { ...row.definition, name: "新名称", host: row.definition.host.toLowerCase() };
  validateSshCredentialGroup(sshFiles({ ...group, hosts: { ...hosts, entries: [{ ...row, definition }] } }));
});

test("任意文件格式错误与超过 SSH 大小限制的解锁记录均失败且不附出原始内容", () => {
  for (const file of sshCredentialPaths) invalid(sshFiles(group).set(file, Buffer.from("synthetic SSH password")));
  const oversized = Buffer.from(JSON.stringify(group.unlock).padEnd(1025));
  invalid(sshFiles(group).set(sshCredentialPaths[2], oversized));
});
