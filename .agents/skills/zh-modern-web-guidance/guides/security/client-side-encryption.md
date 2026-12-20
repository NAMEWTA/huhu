<a id="encrypt-data-client-side-with-webcrypto"></a>
# 使用 WebCrypto 在客户端加密数据

使用 Web Cryptography API（`crypto.subtle`）完成客户端加密或端到端加密（E2EE）。通过抗量子密钥封装机制（KEM）或经典密钥协商在不可信网络上建立共享秘密，再用带关联数据的认证加密（AEAD）加密载荷。浏览器、CDN 与源站之间的传输层后量子密钥交换由 TLS 1.3 负责，独立于 WebCrypto。现有对称加密与散列（`'AES-GCM'`、`'ChaCha20-Poly1305'`、`'SHA-256'`），包括口令加密中的对称密码层，已有抗量子能力，无需 KEM。仅对消息或产物签名验签时，参见 `digital-signatures`（运行 `npx -y modern-web-guidance@latest retrieve "digital-signatures"`）。

端到端信封加密流程分为两个阶段：

- **接收方一次性设置（步骤 1–2）**：接收方生成密钥对，将 `CryptoKeyPair` 持久化到 IndexedDB 供以后会话使用，并将公钥（`'raw-public'`）连同套件和密钥 ID 导出，共享给发送方。
- **逐条消息加密（步骤 3–4）**：对每个载荷，发送方导入接收方公钥，调用 `encapsulateKey()` 生成新的一次性共享密钥与密文胶囊，使用新的 12 字节 IV 和经过认证的信封元数据加密载荷，向接收方发送 `{ protectedHeaderBytes, capsuleBytes, iv, ciphertext }`。

<a id="1-choose-a-kem-algorithm-and-generate-a-recipient-key-pair"></a>
## 1. 选择 KEM 算法并生成接收方密钥对

Diffie-Hellman 密钥协商（`deriveKey()`）由双方结合各自的密钥；密钥封装机制（KEM）则使用接收方公钥，在一次 `encapsulateKey()` 调用中同时生成随机共享秘密和密文胶囊。接收方使用 `decapsulateKey()` 从密文胶囊恢复出相同的共享密钥。

默认使用 **`'MLKEM768-X25519'`**。它组合后量子 ML-KEM（由 NIST FIPS 203 标准化）与经典 `'X25519'`，只要任一算法仍然安全，共享秘密就仍然安全。政策要求纯 FIPS 203 输出且不能包含混合成分时，单独选用 `'ML-KEM-768'`。政策强制 CNSA 2.0 时，选用 `'ML-KEM-1024'` 搭配 256 位 `'AES-GCM'` 和 `'SHA-384'`/`'SHA-512'`。（CNSA 2.0 将这些更大的对称和散列参数作为统一合规要求，128 位对称密钥和 `'SHA-256'` 仍有抗量子能力。）

| 算法名称 | 安全级别与使用场景 | 公钥（`'raw-public'`） | 私钥种子（`'raw-seed'`） | 密文大小 |
|---|---|---|---|---|
| **`'MLKEM768-X25519'`** | **混合后量子（`'ML-KEM-768'`）与经典算法（`'X25519'`）；推荐的默认选择** | 1216 字节 | 32 字节 | 1120 字节 |
| `'ML-KEM-768'` | NIST 第 3 类（约 192 位安全性）；独立的后量子 KEM | 1184 字节 | 64 字节 | 1088 字节 |
| `'ML-KEM-1024'` | NIST 第 5 类（约 256 位安全性）；最高安全余量 | 1568 字节 | 64 字节 | 1568 字节 |

- 将 `'MLKEM768-X25519'`、`'ML-KEM-768'` 或 `'ML-KEM-1024'` 作为算法名传入；`'X-Wing'` 或 `'X25519MLKEM768'` 等别名，以及 `'ML-KEM-512'`，都会抛出 `NotSupportedError`。
- 生成 KEM 密钥对时，传入 `extractable: false` 和 `['encapsulateKey', 'decapsulateKey']`，或 `['encapsulateBits', 'decapsulateBits']`。不可导出的 `CryptoKey` 和 `CryptoKeyPair` 对象，可通过结构化克隆直接在 IndexedDB 中跨会话持久化（`objectStore.put(recipientKeyPair, 'recipient-kem-key')`），无需导出私钥字节：

```javascript
const recipientKeyPair = await crypto.subtle.generateKey(
  'MLKEM768-X25519',
  false,
  ['encapsulateKey', 'decapsulateKey'],
);
```

<a id="2-export-and-import-keys"></a>
## 2. 导出和导入密钥

现代 WebCrypto 算法（`'MLKEM768-X25519'`、`'ML-KEM-768'`、`'ML-KEM-1024'` 和 `'ChaCha20-Poly1305'`）在 `importKey()` 和 `exportKey()` 中会**拒绝旧的 `'raw'` 格式**，并抛出 `NotSupportedError`。始终显式指定密钥格式：

- **`'raw-public'`**：公钥字节（`1216`、`1184` 或 `1568` 字节）。导入 KEM 公钥时传入 `['encapsulateKey']` 或 `['encapsulateBits']`。
- **`'raw-seed'`**：私钥种子字节（`'MLKEM768-X25519'` 为 `32` 字节；`'ML-KEM-768'` 和 `'ML-KEM-1024'` 为 `64` 字节）。导入 KEM 私钥时，传入 `['decapsulateKey']` 或 `['decapsulateBits']`；向 `importKey()` 或 `getPublicKey()` 传入 `['encapsulateKey', 'decapsulateKey']` 会抛出 `SyntaxError`。对于 KEM 私钥，`'raw'` 和 `'raw-private'` 都会抛出 `NotSupportedError`。注意，`'MLKEM768-X25519'` 只支持 `'raw-public'`、`'raw-seed'` 和 `'jwk'`，**不支持** `'spki'` 或 `'pkcs8'`。
- **`'raw-secret'`**：对称秘密密钥字节，用于 `'ChaCha20-Poly1305'`，也可用于 `'AES-GCM'` 和 `'HKDF'`。

使用 `'raw-public'` 导出接收方公钥，以便将公钥字节序列化，例如通过 `new Uint8Array(recipientPublicKeyBytes).toBase64()` 编码为 Base64，或编码为十六进制，再分享给发送方：

```javascript
// Export the recipient's public key bytes
const recipientPublicKeyBytes = await crypto.subtle.exportKey(
  'raw-public',
  recipientKeyPair.publicKey,
);

// Import the recipient's public key on the sender (usage must be ['encapsulateKey'])
const importedPublicKey = await crypto.subtle.importKey(
  'raw-public',
  recipientPublicKeyBytes,
  'MLKEM768-X25519',
  true,
  ['encapsulateKey'],
);
```

如果你只持有一个私钥 `CryptoKey`（即使其 `extractable: false`），但需要对应的公钥 `CryptoKey`，调用 `crypto.subtle.getPublicKey()`：

```javascript
const publicKey = await crypto.subtle.getPublicKey(
  recipientKeyPair.privateKey,
  ['encapsulateKey'],
);
```

<a id="3-encapsulate-and-decapsulate-a-shared-key"></a>
## 3. 封装和解封装共享密钥

`encapsulateKey()` 和 `decapsulateKey()` 会使用 `sharedKeyAlgorithm` 指定的算法，以 `'raw-secret'` 格式将 32 字节（256 位）的 KEM 共享秘密导入为 `CryptoKey`。直接传入 `'ChaCha20-Poly1305'` 或 `'AES-GCM'` 即可生成 AEAD 加密密钥：

```javascript
// Sender encapsulates a 256-bit AEAD key and produces a ciphertext capsule
const { sharedKey: senderKey, ciphertext: encapsulatedCiphertext } =
  await crypto.subtle.encapsulateKey(
    'MLKEM768-X25519',
    importedPublicKey,
    'ChaCha20-Poly1305', // Or 'AES-GCM'
    false,
    ['encrypt', 'decrypt'],
  );

// Recipient decapsulates the ciphertext capsule to recover the identical AEAD key
const recipientKey = await crypto.subtle.decapsulateKey(
  'MLKEM768-X25519',
  recipientKeyPair.privateKey,
  encapsulatedCiphertext,
  'ChaCha20-Poly1305',
  false,
  ['encrypt', 'decrypt'],
);
```

<a id="domain-separation-with-hkdf"></a>
### 使用 `'HKDF'` 进行域分离

要将共享密钥绑定到特定协议上下文（`info` 和 `salt`），或从一次封装派生多个子密钥，将 `'HKDF'` 作为 `sharedKeyAlgorithm` 传入，指定 `['deriveKey']` 用途，然后调用 `crypto.subtle.deriveKey()`：

```javascript
const { sharedKey: hkdfBaseKey, ciphertext } = await crypto.subtle.encapsulateKey(
  'MLKEM768-X25519',
  importedPublicKey,
  'HKDF',
  false,
  ['deriveKey'],
);

const aeadKey = await crypto.subtle.deriveKey(
  {
    name: 'HKDF',
    hash: 'SHA-384', // Matches CNSA 2.0 and P-384 fallback; existing SHA-256 apps remain PQ-safe
    salt: new Uint8Array(0), // Empty salt expands to HashLen zeros per RFC 5869 §2.2
    info: new TextEncoder().encode('envelope-v1'),
  },
  hkdfBaseKey,
  { name: 'AES-GCM', length: 256 }, // Or 'ChaCha20-Poly1305'
  false,
  ['encrypt', 'decrypt'],
);
```

<a id="4-encrypt-and-decrypt-payloads-chacha20-poly1305-and-aes-gcm"></a>
## 4. 加密和解密载荷（`'ChaCha20-Poly1305'` 和 `'AES-GCM'`）

使用 AEAD 算法（`'ChaCha20-Poly1305'` 或 `'AES-GCM'`）加密载荷，每次操作都使用密码学安全随机生成的全新 **12 字节（96 位）初始化向量（`iv`）**。绝不能重复使用同一 `(iv, key)` 组合。设备没有专用 AES 硬件加速时，选择 `'ChaCha20-Poly1305'` 可获得一致的常量时间性能。需要与现有 WebCrypto、FIPS 140 或 CNSA 2.0 部署互通时选 `'AES-GCM'`。

- **`'ChaCha20-Poly1305'`**：使用固定的 256 位（32 字节）密钥。`generateKey('ChaCha20-Poly1305', extractable, ['encrypt', 'decrypt'])` 接受字符串或 `{ name: 'ChaCha20-Poly1305' }`，**不带 `length` 属性**。`iv` 必须恰好为 12 字节，128 位 Poly1305 认证标签会追加在密文末尾。
- **`'AES-GCM'`**：调用 `generateKey()` 或 `deriveKey()` 时传入 `{ name: 'AES-GCM', length: 256 }`；调用 `encrypt()` 和 `decrypt()` 时传入 12 字节的 `iv`。
- **`additionalData`（AAD）**：通过 `additionalData` 将未加密的元数据（序列化的受保护头部 `{ version, suite, keyId }`、胶囊字节及记录 ID 或接收方 ID 等调用方元数据）绑定到认证标签。这样，篡改密文、胶囊或元数据会使 `decrypt()` 以 `OperationError` 拒绝。

```javascript
/**
 * Encrypts UTF-8 text with an AEAD CryptoKey ('ChaCha20-Poly1305' or 'AES-GCM').
 * @param {CryptoKey} key
 * @param {string} plaintext
 * @param {Uint8Array} [additionalData]
 */
export async function encryptMessage(key, plaintext, additionalData = new Uint8Array(0)) {
  // Always generate a fresh 12-byte (96-bit) IV per message
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);

  const ciphertextBuffer = await crypto.subtle.encrypt(
    {
      name: key.algorithm.name,
      iv,
      additionalData,
    },
    key,
    encoded,
  );

  return { iv, ciphertext: new Uint8Array(ciphertextBuffer) };
}

/**
 * Decrypts and authenticates an AEAD payload. Throws OperationError if tampered.
 * @param {CryptoKey} key
 * @param {Uint8Array} iv
 * @param {Uint8Array} ciphertext
 * @param {Uint8Array} [additionalData]
 */
export async function decryptMessage(key, iv, ciphertext, additionalData = new Uint8Array(0)) {
  const plaintextBuffer = await crypto.subtle.decrypt(
    {
      name: key.algorithm.name,
      iv,
      additionalData,
    },
    key,
    ciphertext,
  );

  return new TextDecoder().decode(plaintextBuffer);
}
```

<a id="authenticate-envelope-headers-and-pin-suites"></a>
### 认证信封头部并固定套件

切勿从公钥字节长度推断 KEM 算法，也不要信任传输中未经固定的 `suite` 字段。

- **传输原始头部字节**：将 `{ version, suite, keyId }` 序列化为 UTF-8 的 `protectedHeaderBytes`，随信封发送这段原始字节，让双方避开跨语言 JSON 重新序列化不一致的问题。
- **按固定的允许列表验证**：解析 `protectedHeaderBytes`，解封装前先对照明确的允许列表和接收方固定的密钥记录核验 `version`、`suite`、`keyId`。

  ```javascript
  // Allowlisted suites; add policy-specific suites (e.g. ML-KEM-1024 + AES-GCM for CNSA 2.0) here.
  export const ENVELOPE_SUITES = new Map([
    ['mlkem768-x25519-hkdf-sha384-chacha20poly1305', { kem: 'MLKEM768-X25519', aead: 'ChaCha20-Poly1305', fmt: 'raw-public' }],
  ]);

  export function parseAndVerifyHeader(protectedHeaderBytes, recipientRecord) {
    let header;
    try { header = JSON.parse(new TextDecoder().decode(protectedHeaderBytes)); }
    catch { throw new DOMException('Malformed envelope header', 'OperationError'); }
    if (header?.version !== 1 || header.suite !== recipientRecord.suite || header.keyId !== recipientRecord.keyId) {
      throw new DOMException('Envelope header does not match pinned recipient key', 'OperationError');
    }
    const cfg = ENVELOPE_SUITES.get(recipientRecord.suite);
    if (!cfg) throw new DOMException(`Unsupported suite: ${recipientRecord.suite}`, 'NotSupportedError');
    return { header, cfg };
  }
  ```

- **把实际传输的字节绑定到 AAD 和 HKDF 的 `info`**：给实际传输的 `protectedHeaderBytes`、`capsuleBytes` 和调用方元数据加长度前缀，使套件降级或篡改元数据导致认证失败。

  ```javascript
  export function encodeEnvelopeAad(protectedHeaderBytes, capsuleBytes, extraAad = new Uint8Array(0)) {
    // 4-byte big-endian length prefixes prevent boundary ambiguity across wire fields.
    const aad = new Uint8Array(8 + protectedHeaderBytes.byteLength + capsuleBytes.byteLength + extraAad.byteLength);
    const view = new DataView(aad.buffer);
    view.setUint32(0, protectedHeaderBytes.byteLength, false);
    aad.set(protectedHeaderBytes, 4);
    const capOffset = 4 + protectedHeaderBytes.byteLength;
    view.setUint32(capOffset, capsuleBytes.byteLength, false);
    aad.set(capsuleBytes, capOffset + 4);
    aad.set(extraAad, capOffset + 4 + capsuleBytes.byteLength);
    return aad;
  }
  ```

<a id="upgrading-existing-implementations"></a>
## 升级现有实现

将现有客户端加密系统迁移到后量子 KEM 时，遵循以下做法。

- **先部署兼容旧解密、新加密使用后量子的方案**：继续解密旧密文（绑定相应存储密钥的 ID 和套件），同时将新密钥生成和新加密切换到 `'MLKEM768-X25519'`（或 `'ML-KEM-768'`/`'ML-KEM-1024'`）。待存储载荷全部重新加密后再停用旧解密。
- **考虑“先收集，后解密”（HNDL）保护无法追溯既往**：重新加密存量数据只能保护未来，无法保护已经公开传输或被记录的旧密文。轮换可能已经暴露的底层秘密。
- **仅使用对称加密时避免无谓更换**：现有对称加密与散列（128 位或 256 位 `'AES-GCM'`、`'ChaCha20-Poly1305'`、`'SHA-256'`）包括口令加密中的对称密码层，已有抗量子能力。只有 CNSA 2.0 等合规配置要求 256 位 AES 和 `'SHA-384'`/`'SHA-512'` 时才需要迁移。
- **加密与签名用不同密钥**：为 ML-KEM 封装和 ML-DSA 签名分别生成密钥。后量子加密密钥与签名密钥不能相互转换或跨用途复用。
- **尽量省去经典方案中间迁移**：从旧 256 位曲线（`'P-256'` 或 `'X25519'`）迁移时，直接转向 `'MLKEM768-X25519'`，跳过中间的 `'P-384'`。仅在尚无法部署后量子 KEM 的环境中使用 `'P-384'`。

<a id="fallback-strategies"></a>
## 回退策略

Web Cryptography 的 Baseline 状态：广泛可用。自 2017-09-19 起纳入 Baseline。
支持的浏览器：Chrome 37（2014 年 8 月）、Edge 12（2015 年 7 月）、Firefox 34（2014 年 12 月）和 Safari 11（2017 年 9 月）。

如果 Baseline 目标尚不支持 `SubtleCrypto.supports()`、`encapsulateKey()` 或 `'ChaCha20-Poly1305'`，用**静态**方法 `SubtleCrypto.supports()` 检测支持情况，再按威胁模型选择回退方案。

- **现阶段跨浏览器的后量子与 HNDL 保护（经审查的 JS/WASM 回退）**：原生后量子 WebCrypto 生成的密钥和胶囊在缺少原生支持的环境中会触发 `NotSupportedError`，静默回退到经典加密会丢失长期秘密的“先收集，后解密”（HNDL）保护。现在就需要跨浏览器的后量子保密性时，优先用原生 WebCrypto。若 `SubtleCrypto.supports()` 不可用或返回 `false`，则**按条件加载**经审查的 JavaScript/WebAssembly ML-KEM 实现（用动态 `import()` 拆包，使已有支持的运行环境无需下载），或安全地停止操作，禁止静默降级。
- **过渡期经典 WebCrypto 方案（`'ECDH'` `'P-384'` + `'HKDF'` `'SHA-384'` + 256 位 `'AES-GCM'`）**：过渡期允许零依赖的经典回退时，可选用 `'P-384'` 上的临时与静态密钥 `'ECDH'`。临时经典方案优先选 `'P-384'`，其次才是 `'P-256'` 或 `'X25519'` 等 256 位曲线，但它**没有**后量子保护。为发送方生成临时 `'ECDH'` `'P-384'` 密钥对，导出 97 字节未压缩的 `'raw'` 公钥作为胶囊，用 `deriveBits({ name: 'ECDH', public: peerPublicKey }, privateKey, 384)` 派生 384 位，再经 `'HKDF'`（`'SHA-384'`）派生 256 位 `'AES-GCM'` 密钥。
- **在 `SubtleCrypto` 构造函数上调用 `SubtleCrypto.supports()` 检测支持情况，不能在 `crypto.subtle` 上调用**：探测 `'encapsulateKey'`、`'decapsulateKey'`、`'generateKey'`、`'importKey'`、`'exportKey'` 和 `'getPublicKey'` 可只传算法字符串。探测 `'deriveKey'`、`'encrypt'` 或 `'decrypt'` 需要完整操作参数。`'HKDF'` 应传 `{ name: 'HKDF', hash: 'SHA-384', salt: new Uint8Array(0), info: new Uint8Array(0) }`，省略 `salt` 或 `info` 会直接返回 `false`。探测 `'encrypt'`/`'decrypt'` 时传入 `iv`，如 `{ name: 'ChaCha20-Poly1305', iv: new Uint8Array(12) }`。
- **回退时使用 `'raw'` 密钥格式**：支持现代 WebCrypto 的环境也允许 `'ECDH'` 使用 `'raw-public'`。经典回退路径为兼容更多环境使用 `'raw'`。

```javascript
// Register the interim classical stopgap (non-PQ) alongside the PQ suite from Section 4:
const ECDH_P384 = { name: 'ECDH', namedCurve: 'P-384' };
ENVELOPE_SUITES.set('ecdh-p384-hkdf-sha384-aes256gcm', {
  aead: { name: 'AES-GCM', length: 256 },
  fmt: 'raw',
});

export function supportsPostQuantumEnvelope() {
  // Full HkdfParams (hash, salt, info) are required or supports('deriveKey', ...) returns false.
  const hkdf = { name: 'HKDF', hash: 'SHA-384', salt: new Uint8Array(0), info: new Uint8Array(0) };
  return (
    typeof globalThis.SubtleCrypto?.supports === 'function' &&
    SubtleCrypto.supports('encapsulateKey', 'MLKEM768-X25519', 'HKDF') &&
    SubtleCrypto.supports('deriveKey', hkdf, 'ChaCha20-Poly1305')
  );
}

export async function generateRecipientKeys(keyId = 'recipient-1') {
  const suite = supportsPostQuantumEnvelope()
    ? 'mlkem768-x25519-hkdf-sha384-chacha20poly1305'
    : 'ecdh-p384-hkdf-sha384-aes256gcm';
  const { kem, fmt } = ENVELOPE_SUITES.get(suite);
  const keyPair = await crypto.subtle.generateKey(
    kem ?? ECDH_P384,
    false,
    kem ? ['encapsulateKey', 'decapsulateKey'] : ['deriveBits'],
  );
  const publicKeyBytes = new Uint8Array(await crypto.subtle.exportKey(fmt, keyPair.publicKey));
  return { version: 1, suite, keyId, keyFormat: fmt, keyPair, publicKeyBytes };
}

async function deriveAeadKey(hkdfKey, aead, info) {
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-384', salt: new Uint8Array(0), info },
    hkdfKey,
    aead,
    false,
    ['encrypt', 'decrypt'],
  );
}

async function deriveEcdhAeadKey(privateKey, peerPublicKey, aead, info) {
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: peerPublicKey }, privateKey, 384);
  const hkdfKey = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return deriveAeadKey(hkdfKey, aead, info);
}

export async function encapsulateEnvelopeKey(recipientPublic, extraAad = new Uint8Array(0)) {
  const cfg = ENVELOPE_SUITES.get(recipientPublic.suite);
  if (!cfg) throw new DOMException(`Unsupported suite: ${recipientPublic.suite}`, 'NotSupportedError');
  const header = { version: recipientPublic.version ?? 1, suite: recipientPublic.suite, keyId: recipientPublic.keyId };
  const protectedHeaderBytes = new TextEncoder().encode(JSON.stringify(header));
  const pubKey = recipientPublic.publicKey ?? await crypto.subtle.importKey(
    cfg.fmt, recipientPublic.publicKeyBytes, cfg.kem ?? ECDH_P384, true, cfg.kem ? ['encapsulateKey'] : [],
  );

  if (cfg.kem) {
    // Route native KEM output through HKDF so both paths bind header + capsule + AAD consistently.
    const { sharedKey: hkdfKey, ciphertext } = await crypto.subtle.encapsulateKey(
      cfg.kem, pubKey, 'HKDF', false, ['deriveKey'],
    );
    const capsuleBytes = new Uint8Array(ciphertext);
    const aadBytes = encodeEnvelopeAad(protectedHeaderBytes, capsuleBytes, extraAad);
    return {
      header,
      protectedHeaderBytes,
      aadBytes,
      sharedKey: await deriveAeadKey(hkdfKey, cfg.aead, aadBytes),
      capsuleBytes,
    };
  }
  // Classical fallback: ephemeral ECDH P-384 key pair; send 97-byte raw public key as capsule
  const eph = await crypto.subtle.generateKey(ECDH_P384, false, ['deriveBits']);
  const capsuleBytes = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const aadBytes = encodeEnvelopeAad(protectedHeaderBytes, capsuleBytes, extraAad);
  return {
    header,
    protectedHeaderBytes,
    aadBytes,
    sharedKey: await deriveEcdhAeadKey(eph.privateKey, pubKey, cfg.aead, aadBytes),
    capsuleBytes,
  };
}

export async function decapsulateEnvelopeKey(
  recipientRecord,
  protectedHeaderBytes,
  capsuleBytes,
  extraAad = new Uint8Array(0),
) {
  const { cfg } = parseAndVerifyHeader(protectedHeaderBytes, recipientRecord);
  const aadBytes = encodeEnvelopeAad(protectedHeaderBytes, capsuleBytes, extraAad);

  if (cfg.kem) {
    const hkdfKey = await crypto.subtle.decapsulateKey(
      cfg.kem, recipientRecord.keyPair.privateKey, capsuleBytes, 'HKDF', false, ['deriveKey'],
    );
    return { sharedKey: await deriveAeadKey(hkdfKey, cfg.aead, aadBytes), aadBytes };
  }
  const ephPub = await crypto.subtle.importKey('raw', capsuleBytes, ECDH_P384, true, []);
  return {
    sharedKey: await deriveEcdhAeadKey(recipientRecord.keyPair.privateKey, ephPub, cfg.aead, aadBytes),
    aadBytes,
  };
}
```
