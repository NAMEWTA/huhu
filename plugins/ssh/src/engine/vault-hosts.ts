import { createHmac, randomUUID } from "node:crypto";
import { errors, HuhuError } from "@huhu/contracts";
import {
  CredentialError,
  credentialCipher,
  sshCredentialPaths,
  sshCredentialStorage,
  type CredentialAction,
  type CredentialState,
  type CredentialSummary,
  type HuhuApi,
} from "@huhu/kernel";
import { HostDefinition } from "./auth-profile.js";
import {
  checkedPath,
  corrupt,
  readUnlock,
  readWrapping,
  unlockFile,
  VaultKey,
  wrappingFile,
  type KeyMaterial,
  type LockState,
} from "./vault-key.js";

type Files = HuhuApi["vault"]["files"];
const [hostFile] = sshCredentialPaths;
const { document, parseHosts, target, aad, applicable, openBinding } = sshCredentialStorage;
type Document = ReturnType<typeof parseHosts>;
type Entry = Document["entries"][number];
type Change = { signal?: AbortSignal; isCurrent?: () => boolean };
type Save = Change & {
  entityId: string;
  expectedRevision: string | null;
  definition: HostDefinition;
  actions: CredentialAction[];
  vaultPassphrase?: string;
};

function load(files: Files) {
  checkedPath(files, hostFile);
  const file = files.read(hostFile, "sha256");
  if (!file) return { data: { format: 1, keyId: null, entries: [] } as Document, version: null, sha256: null };
  try {
    const data = parseHosts(file.bytes);
    return { data, version: file.version, sha256: file.sha256 };
  } catch {
    return corrupt();
  }
}

export function readHostDefinitions(files: Files) {
  return load(files).data.entries.map(({ entityId, revision, definition, bindings }) => ({
    entityId,
    revision,
    definition,
    configured: bindings.map(({ purpose }) => purpose),
  }));
}

export function hostPackageFiles(files: Files, fullBackup = false) {
  const { data, sha256 } = load(files);
  const key = readWrapping(files);
  if (data.keyId !== (key?.value.id ?? null)) corrupt();
  const selected: { path: (typeof sshCredentialPaths)[number]; sha256: string | null }[] = [
    { path: hostFile, sha256 },
    { path: wrappingFile, sha256: key?.sha256 ?? null },
  ];
  if (fullBackup) {
    const record = readUnlock(files, key?.value);
    if (record) {
      try {
        if (!data.keyId) corrupt();
        validateKey(data, record.key, data.keyId);
      } finally {
        record.key.fill(0);
      }
    }
    selected.push({ path: unlockFile, sha256: record?.sha256 ?? null });
  }
  return selected;
}

function summary(row: Entry, state: LockState) {
  const authState: Record<string, CredentialState> = {};
  for (const name of applicable(row.definition)) {
    const ref = row.bindings.find((item) => item.purpose === name);
    authState[name] = !ref
      ? "unconfigured"
      : ref.ciphertext === null
        ? "needs-reconfiguration"
        : state === "ready"
          ? "configured"
          : state === "corrupt"
            ? "corrupt"
            : "temporarily-unavailable";
  }
  return { entityId: row.entityId, revision: row.revision, definition: row.definition, authState };
}

function guard(options: Change) {
  if (options.signal?.aborted) throw new CredentialError("cancelled");
  if (options.isCurrent && !options.isCurrent()) throw new CredentialError("conflict");
}

function decrypt(row: Entry, name: string, keyId: string, key: Buffer) {
  const ref = row.bindings.find((item) => item.purpose === name);
  if (!ref?.ciphertext) throw new CredentialError("unbound");
  try {
    return openBinding(row, ref, keyId, key);
  } catch {
    return corrupt();
  }
}

function validateKey(data: Document, key: Buffer, id: string) {
  try {
    sshCredentialStorage.validateKey(data, key, id);
  } catch {
    corrupt();
  }
}

// Keep each host definition and all its sealed values in the same compare-and-swap publication.
export class VaultHosts {
  private readonly key: VaultKey;

  constructor(private readonly files: Files) {
    this.key = new VaultKey(files, (key, id) => validateKey(load(files).data, key, id));
  }

  dispose() {
    this.key.dispose();
  }

  status() {
    return this.key.status(load(this.files).data.keyId);
  }

  async unlock(phrase: string, signal: AbortSignal) {
    const { data, version } = load(this.files);
    await this.key.unlock(phrase, data.keyId, () => {
      guard({ signal });
      if (this.files.currentVersion(hostFile) !== version) throw new CredentialError("conflict");
    });
  }

  // External intent receipts never contain a plaintext credential or an
  // unkeyed digest. The Vault key is already required for these writes.
  async withIntentSeal<T>(run: (seal: (value: unknown) => string) => T) {
    const { data } = load(this.files);
    const material = await this.key.acquire(data.keyId);
    try {
      return run((value) =>
        createHmac("sha256", material.key)
          .update(JSON.stringify(["huhu/ssh/receipt/v1", material.id, value]))
          .digest("hex"),
      );
    } finally {
      material.key.fill(0);
    }
  }

  async list() {
    const { data } = load(this.files);
    const state = await this.key.status(data.keyId);
    return data.entries.map((row) => summary(row, state));
  }

  private async publish(data: Document, version: string | null, options: Change, material?: KeyMaterial) {
    this.files.assertWritable();
    const beforeCommit = () => {
      guard(options);
      checkedPath(this.files, hostFile);
      if (material) this.key.assertCurrent(material);
      else if (data.keyId && readWrapping(this.files)?.value.id !== data.keyId) corrupt();
    };
    try {
      const bytes = Buffer.from(JSON.stringify(document.parse(data)));
      const publish = (write: Files["write"]) => write(hostFile, bytes, { expectedVersion: version, beforeCommit });
      if (material?.bootstrap) {
        await this.key.initialize(
          hostFile,
          material,
          () => {
            guard(options);
            if (this.files.currentVersion(hostFile) !== version) throw new CredentialError("conflict");
          },
          publish,
        );
      } else {
        beforeCommit();
        await publish(this.files.write.bind(this.files));
      }
    } catch (error) {
      if (error instanceof HuhuError && ["VERSION_CONFLICT", "NAME_CONFLICT", "NOT_FOUND"].includes(error.code))
        throw new CredentialError("conflict");
      if (error instanceof CredentialError || error instanceof HuhuError) throw error;
      throw new CredentialError("storage-failed");
    }
  }

  async save(input: Save): Promise<CredentialSummary> {
    this.files.assertWritable();
    guard(input);
    const { data, version } = load(this.files);
    const { entityId, actions } = input;
    const definition = HostDefinition.parse(input.definition);
    const current = data.entries.find((row) => row.entityId === entityId);
    if ((current?.revision ?? null) !== input.expectedRevision) throw new CredentialError("conflict");
    const next: Entry = { entityId, revision: randomUUID(), definition, bindings: [] };
    const saving = actions.some((patch) => patch.action === "replace");
    if (
      input.vaultPassphrase &&
      actions.some(
        (patch) =>
          patch.action === "replace" && patch.value.normalize("NFKC") === input.vaultPassphrase?.normalize("NFKC"),
      )
    ) {
      throw errors.invalidInput("SSH 加密口令须独立于登录凭据。");
    }
    const check = () => {
      guard(input);
      if (this.files.currentVersion(hostFile) !== version) throw new CredentialError("conflict");
    };
    const material = saving ? await this.key.acquire(data.keyId, input.vaultPassphrase, check) : undefined;
    try {
      if (material) data.keyId = material.id;
      for (const name of applicable(definition)) {
        const action = actions.find((patch) => patch.purpose === name);
        if (!action || action.action === "clear") continue;
        const previous = current?.bindings.find((item) => item.purpose === name);
        if (previous?.ciphertext && material && current) decrypt(current, name, material.id, material.key);
        if (action.action === "replace" && material) {
          const id = randomUUID();
          const ciphertext = credentialCipher
            .seal(material.key, action.value, aad(material.id, entityId, definition, name, id))
            .toString("base64");
          next.bindings.push({ purpose: name, ciphertext, id });
        } else if (current && previous) {
          next.bindings.push(
            target(current.definition) === target(definition)
              ? previous
              : { purpose: name, ciphertext: null, id: randomUUID() },
          );
        }
      }
      if (current) data.entries[data.entries.indexOf(current)] = next;
      else data.entries.push(next);
      await this.publish(data, version, input, material);
      return summary(next, await this.key.status(data.keyId));
    } finally {
      material?.key.fill(0);
    }
  }

  async editDefinitions(
    targets: readonly { entityId: string; expectedRevision: string }[],
    prepare: (entries: Pick<Entry, "entityId" | "definition">[]) => ReadonlyMap<string, HostDefinition>,
    signal: AbortSignal,
    isCurrent?: () => boolean,
  ) {
    this.files.assertWritable();
    const options = { signal, ...(isCurrent && { isCurrent }) };
    guard({ signal });
    const { data, version } = load(this.files);
    const selected = new Map<string, Entry>();
    for (const { entityId, expectedRevision } of targets) {
      const current = data.entries.find((row) => row.entityId === entityId);
      if (!current) throw new CredentialError("not-found");
      if (current.revision !== expectedRevision) throw new CredentialError("conflict");
      selected.set(entityId, current);
    }
    const changes = prepare(
      data.entries.map(({ entityId, definition }) => ({ entityId, definition: structuredClone(definition) })),
    );
    for (const [id, definition] of changes) {
      const row = selected.get(id);
      if (!row || target(row.definition) !== target(definition)) throw new CredentialError("invalid-input");
      row.definition = definition;
      row.revision = randomUUID();
    }
    if (changes.size) await this.publish(data, version, options);
    return [...changes.keys()];
  }

  async delete(entityId: string, revision: string, signal: AbortSignal, isCurrent?: () => boolean) {
    const { data, version } = load(this.files);
    const row = data.entries.find((item) => item.entityId === entityId);
    if (row?.revision !== revision) throw new CredentialError("conflict");
    data.entries.splice(data.entries.indexOf(row), 1);
    await this.publish(data, version, { signal, ...(isCurrent && { isCurrent }) });
  }

  async use<R>(
    id: string,
    names: readonly string[],
    operation: (definition: HostDefinition, values: ReadonlyMap<string, string>, revision: string) => Promise<R>,
  ) {
    this.files.assertWritable();
    const { data, version } = load(this.files);
    const row = data.entries.find((item) => item.entityId === id);
    if (!row) throw new CredentialError("not-found");
    const values = new Map<string, string>();
    try {
      if (names.length) {
        if (!data.keyId) throw new CredentialError("unconfigured");
        const material = await this.key.acquire(data.keyId);
        try {
          for (const name of names) values.set(name, decrypt(row, name, material.id, material.key));
        } finally {
          material.key.fill(0);
        }
      }
      if (this.files.currentVersion(hostFile) !== version) throw new CredentialError("conflict");
      return await operation(row.definition, values, row.revision);
    } finally {
      values.clear();
    }
  }
}
