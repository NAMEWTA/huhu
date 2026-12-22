/** A per-copy verifier. Never retain the password or compare against a later account revision. */
export interface ClipboardProof {
  salt: Uint8Array;
  digest: Uint8Array;
}

async function digest(salt: Uint8Array, text: string) {
  const encoded = new TextEncoder().encode(text);
  const bytes = new Uint8Array(salt.length + encoded.length);
  try {
    bytes.set(salt);
    bytes.set(encoded, salt.length);
    return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  } finally {
    bytes.fill(0);
    encoded.fill(0);
  }
}

export async function clipboardProof(value: string): Promise<ClipboardProof | null> {
  try {
    if (!globalThis.crypto?.subtle) return null;
    const salt = crypto.getRandomValues(new Uint8Array(16));
    return { salt, digest: await digest(salt, value) };
  } catch {
    // Copy still works without Web Crypto, but clearing must stay disabled.
    return null;
  }
}

export async function matchesCopy(proof: ClipboardProof, text: string): Promise<boolean> {
  const actual = await digest(proof.salt, text);
  let different = 0;
  // SHA-256 always produces 32 bytes. Scan all of them without an early exit.
  for (let i = 0; i < 32; i++) different |= actual[i]! ^ proof.digest[i]!;
  actual.fill(0);
  return different === 0;
}
