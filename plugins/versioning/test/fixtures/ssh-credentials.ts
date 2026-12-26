import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { credentialCipher } from "@huhu/kernel";

// Exercise the on-disk contract without depending on the SSH plugin or a real Vault.
export async function sshCredentials() {
  const id = randomUUID();
  const salt = randomBytes(16).toString("base64");
  const kek = await credentialCipher.derive("synthetic SSH wrapping phrase", { ...credentialCipher.defaults, salt });
  const key = credentialCipher.newDataKey();
  try {
    const encoded = key.toString("base64");
    const wrapped = credentialCipher.seal(kek, encoded, JSON.stringify(["huhu/ssh/key/v1", id])).toString("base64");
    const header = { format: 1, id, salt, wrapped };
    const checksum = createHash("sha256").update(JSON.stringify(header)).digest("hex");
    const proof = createHmac("sha256", key)
      .update(JSON.stringify(["huhu/ssh/unlock/v1", id, checksum]))
      .digest("hex");
    const entityId = "host-owned-" + randomUUID().replaceAll("-", "");
    const definition = {
      format: 1,
      configId: randomUUID(),
      name: "合成主机",
      authKind: "password",
      host: "Example.invalid",
      user: "fixture",
      port: 22,
      tags: [],
      jumpHostIds: [],
    };
    const target = JSON.stringify(["password", "example.invalid", 22, "fixture"]);
    const binding = randomUUID();
    const aad = JSON.stringify(["huhu/ssh/credential/v1", id, entityId, target, "password", binding]);
    const ciphertext = credentialCipher.seal(key, "synthetic SSH password", aad).toString("base64");
    const bindings = [{ purpose: "password", id: binding, ciphertext }];
    const hosts = { format: 1, keyId: id, entries: [{ entityId, revision: randomUUID(), definition, bindings }] };
    return { hosts, wrapping: { ...header, checksum }, unlock: { format: 1, id, key: encoded, proof } };
  } finally {
    key.fill(0);
    kek.fill(0);
  }
}

export function sshFiles(group: { hosts?: unknown; wrapping?: unknown; unlock?: unknown }) {
  const files = new Map<string, Buffer>();
  if (group.hosts !== undefined) files.set(".huhu/ssh/hosts/index.json", Buffer.from(JSON.stringify(group.hosts)));
  if (group.wrapping !== undefined)
    files.set(".huhu/ssh/credentials/key.json", Buffer.from(JSON.stringify(group.wrapping)));
  if (group.unlock !== undefined)
    files.set(".huhu/ssh/credentials/unlock.json", Buffer.from(JSON.stringify(group.unlock)));
  return files;
}
