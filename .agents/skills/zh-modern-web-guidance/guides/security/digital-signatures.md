<a id="sign-and-verify-data-with-webcrypto"></a>
# 使用 WebCrypto 对数据签名和验签

当验证方需要在不持有共享秘密的情况下验证真实性时，可使用 Web Cryptography API（`crypto.subtle`）和抗量子（ML-DSA）或经典（`'ECDSA'`、`'Ed25519'`）非对称密钥，在浏览器中对消息、令牌或产物签名和验签。同一方签发和验证的令牌或带签名的会话 Cookie 宜用不透明的随机会话 ID 或服务端对称 `'HMAC'`（`'SHA-256'`）。对称 MAC 已具有抗量子能力且紧凑，ML-DSA 签名（原始 2.4–4.6 KB，Base64url 编码后约 3.2–6.2 KB，单是 `'ML-DSA-65'` 就有 4.4 KB）会接近或超过 RFC 6265 的 4,096 字节 Cookie 上限。建立共享秘密和加密机密载荷见 `client-side-encryption`（运行 `npx -y modern-web-guidance@latest retrieve "client-side-encryption"`）。

<a id="1-choose-an-algorithm-and-generate-a-key-pair"></a>
## 1. 选择算法并生成密钥对

ML-DSA（基于模格的数字签名算法，由 NIST FIPS 204 标准化）提供基于格的后量子数字签名，能够抵御经典计算机和量子计算机的攻击。

通用签名默认使用 **`'ML-DSA-65'`**。在带宽受限的通道中，如果需要更小的公钥与签名，且 128 位安全性已足够，选择 `'ML-DSA-44'`；如果安全策略要求符合 NIST 第 5 类（CNSA 2.0），选择 `'ML-DSA-87'`。

| 算法名称 | 安全级别与使用场景 | 公钥（`'raw-public'`） | 签名大小 |
|---|---|---|---|
| `'ML-DSA-44'` | NIST 第 2 类（约 128 位安全性）；最小的密钥与签名 | 1312 字节 | 2420 字节 |
| **`'ML-DSA-65'`** | **NIST 第 3 类（约 192 位安全性）；推荐的默认选择** | 1952 字节 | 3309 字节 |
| `'ML-DSA-87'` | NIST 第 5 类（约 256 位安全性）；最高安全余量 | 2592 字节 | 4627 字节 |

- 算法名传 `'ML-DSA-44'`、`'ML-DSA-65'` 或 `'ML-DSA-87'`（标准化之前的名称如 `'Dilithium'` 或 `'CRYSTALS-Dilithium'` 会触发 `NotSupportedError`）。WebCrypto 没有定义复合混合签名算法（可用 `SubtleCrypto.supports()` 检查 SLH-DSA / FIPS 205 等其他草案算法是否可用）。一般 Web 应用直接部署独立 ML-DSA，无需等复合混合签名就绪，除非 BSI 或 ANSSI 等区域监管规范要求双签。
- ML-DSA 不接收 `hash` 参数。`'ECDSA'` 在 `sign()` 和 `verify()` 时需要 `hash` 参数，例如 `'P-384'` 对应 `{ name: 'ECDSA', hash: 'SHA-384' }`。
- 使用 `generateKey()` 生成密钥对时，传入 `['sign', 'verify']`：

```javascript
const signerKeyPair = await crypto.subtle.generateKey(
  'ML-DSA-65',
  false,
  ['sign', 'verify'],
);
```

<a id="2-export-and-import-keys"></a>
## 2. 导出和导入密钥

`'ML-DSA-44'`、`'ML-DSA-65'` 和 `'ML-DSA-87'` 在 `importKey()` 和 `exportKey()` 中会**拒绝旧的 `'raw'` 格式**，并抛出 `NotSupportedError`。始终使用明确的格式导出或导入密钥：

- **`'raw-public'`**：公钥字节（`1312`、`1952` 或 `2592` 字节）。导入公钥时，将 `['verify']` 作为密钥用途传入。
- **`'raw-seed'`**：三种 ML-DSA 算法都使用 32 字节私钥种子。ML-DSA 的 `'raw'` 和 `'raw-private'` 都会抛出 `NotSupportedError`，应使用 `'raw-seed'`、`'pkcs8'`（54 字节）或 `'jwk'`（`kty: 'AKP'`）存储或传输私钥。导入私钥时，将 `['sign']` 作为密钥用途传入；向 `importKey()` 传入 `['sign', 'verify']` 会抛出 `SyntaxError`。
- **`'spki'`、`'pkcs8'` 和 `'jwk'`**：三种 ML-DSA 算法均支持。

始终使用 `'raw-public'` 导出验签公钥，以便序列化公钥字节或将其分享给验证方：

```javascript
// Export the public key bytes on the signer
const publicKeyBytes = await crypto.subtle.exportKey(
  'raw-public',
  signerKeyPair.publicKey,
);

// Import the public key bytes on the verifier (usage must be ['verify'] only)
const verifierPublicKey = await crypto.subtle.importKey(
  'raw-public',
  publicKeyBytes,
  'ML-DSA-65',
  true,
  ['verify'],
);
```

如果你只持有一个签名私钥 `CryptoKey`（即使其 `extractable: false`），但需要对应的公钥 `CryptoKey`，调用 `crypto.subtle.getPublicKey()` 并传入 `['verify']`：

```javascript
const publicKey = await crypto.subtle.getPublicKey(
  signerKeyPair.privateKey,
  ['verify'],
);
```

<a id="3-sign-and-verify-payloads"></a>
## 3. 对载荷签名和验签

使用私钥调用 `crypto.subtle.sign()` 生成签名，使用公钥调用 `crypto.subtle.verify()` 检查签名：

```javascript
const payloadBytes = new TextEncoder().encode(
  '{"artifact":"release-v2.4.0.tar.gz","sha256":"9f86d08..."}',
);

const signatureBuffer = await crypto.subtle.sign(
  'ML-DSA-65',
  signerKeyPair.privateKey,
  payloadBytes,
);

const isValid = await crypto.subtle.verify(
  'ML-DSA-65',
  verifierPublicKey,
  signatureBuffer,
  payloadBytes,
);
```

<a id="domain-separation-with-contextparams"></a>
### 使用 `ContextParams` 进行域分离

为防止针对某个用途创建的签名，在应用或协议中共享同一密钥对的其他部分被重放，应将签名绑定到用于域分离的 `context`。

向 `sign()` 和 `verify()` 传入 `ContextParams` 字典（`{ name, context }`），而不是仅传入算法名称字符串。其中 `context` 是一个 `BufferSource`，可以是 `Uint8Array` 或 `ArrayBuffer`：

```javascript
const contextBytes = new TextEncoder().encode('release-manifest-v1');

const signatureBuffer = await crypto.subtle.sign(
  {
    name: 'ML-DSA-65',
    context: contextBytes,
  },
  signerKeyPair.privateKey,
  payloadBytes,
);

const isValid = await crypto.subtle.verify(
  {
    name: 'ML-DSA-65',
    context: contextBytes,
  },
  verifierPublicKey,
  signatureBuffer,
  payloadBytes,
);
```

- **255 字节上限**：`context` 接受 `0` 到 `255` 字节（省略等同传空的 `new Uint8Array(0)`）。超过 `255` 字节会以 `OperationError` 拒绝。`context` 只放简短、固定的应用或协议标签，切勿把变长头部或密钥 ID 序列化到 `context`。
- **JOSE / COSE 互通（RFC 9964）**：生成或验证标准 JWS 或 COSE 的 ML-DSA 签名时，省略 `context` 或传 `new Uint8Array(0)`。RFC 9964 要求 FIPS 204 的 `ctx` 为空，所有元数据均在已签名的受保护头部中认证。
- **必须完全匹配**：只有验证方传入与 `crypto.subtle.sign()` 时完全相同的 `context` 字节，`crypto.subtle.verify()` 才会返回 `true`。

<a id="authenticate-envelope-metadata-and-pin-keys"></a>
### 认证信封元数据并固定密钥

切勿从公钥字节长度推断签名算法，也不要信任传输中未经固定的 `suite` 或 `alg` 头部。

- **传输原始头部字节**：将 `{ version, suite, keyId }` 序列化为 UTF-8 的 `protectedHeaderBytes`，随签名发送这些原始字节，让双方避开跨语言 JSON 重新序列化不一致的问题。
- **用受信任的固定密钥验证**：解析 `protectedHeaderBytes`，在验证方的信任库中查找 `header.keyId`，确认 `header.suite` 符合固定套件和允许列表。

  ```javascript
  // Allowlisted suites; add policy-specific suites (e.g. ML-DSA-87 for CNSA 2.0) here.
  export const SIGNATURE_SUITES = new Map([['ml-dsa-65', { mlDsa: 'ML-DSA-65', fmt: 'raw-public' }]]);

  export function resolvePinnedKey(trustedKeys, protectedHeaderBytes) {
    let header;
    try { header = JSON.parse(new TextDecoder().decode(protectedHeaderBytes)); } catch { return null; }
    const trusted = header?.version === 1 ? trustedKeys.get(header.keyId) : undefined;
    const cfg = trusted && trusted.suite === header.suite ? SIGNATURE_SUITES.get(trusted.suite) : undefined;
    return cfg ? { header, trusted, cfg } : null;
  }
  ```

- **对带长度前缀的实际头部字节和载荷一起签名**：在 `protectedHeaderBytes` 前加 4 字节大端序长度前缀，整体放到 `payloadBytes` 前面，避开 FIPS 204 的 255 字节 `context` 限制和边界歧义。

  ```javascript
  export function encodeSigningInput(protectedHeaderBytes, payloadBytes) {
    const input = new Uint8Array(4 + protectedHeaderBytes.byteLength + payloadBytes.byteLength);
    new DataView(input.buffer).setUint32(0, protectedHeaderBytes.byteLength, false);
    input.set(protectedHeaderBytes, 4);
    input.set(payloadBytes, 4 + protectedHeaderBytes.byteLength);
    return input;
  }
  ```

<a id="upgrading-existing-implementations"></a>
## 升级现有实现

将现有非对称签名系统迁移到 ML-DSA 时，遵循以下做法。

- **双重验证期间把算法绑定到密钥**：在签名方迁移到 ML-DSA 的过程中，将验证方信任库中的每个可信 `keyId` 映射到预期算法或套件。绝不根据调用方提供的 `alg` 或 `suite` 头部选择验证算法。
- **及时停用旧信任锚**：验证方信任库若仍保留旧的 256 位签名密钥（`'P-256'` 或 `'Ed25519'`），旧密钥一旦泄露，攻击者在信任锚轮换并移除前仍可伪造有效签名。
- **签名与加密用不同密钥**：为 ML-DSA 签名和 ML-KEM 封装分别生成密钥。后量子签名密钥与加密密钥不能相互转换或跨用途复用。
- **尽量省去经典方案中间迁移**：在部署环境支持的情况下从旧 256 位曲线直接转向 ML-DSA，跳过中间的 `'P-384'`。仅在尚无法部署 ML-DSA 的环境使用 `'P-384'`。

<a id="fallback-strategies"></a>
## 回退策略

Web Cryptography 的 Baseline 状态：广泛可用。自 2017-09-19 起纳入 Baseline。
支持的浏览器：Chrome 37（2014 年 8 月）、Edge 12（2015 年 7 月）、Firefox 34（2014 年 12 月）和 Safari 11（2017 年 9 月）。

若 Baseline 目标尚不支持 `SubtleCrypto.supports()` 或 ML-DSA，用**静态**方法 `SubtleCrypto.supports()` 检测支持情况，再按互操作性和安全要求选择回退方案。

- **现阶段跨浏览器后量子签名和验签（经审查的 JS/WASM 回退）**：运行环境没有原生支持时，ML-DSA 密钥和签名会触发 `NotSupportedError`。若现在就需要跨浏览器后量子验签，优先使用原生 WebCrypto。若 `SubtleCrypto.supports()` 不可用或返回 `false`，再**按条件加载**经审查的 JavaScript/WebAssembly ML-DSA 实现（用动态 `import()` 拆包，使已有支持的运行环境无需下载）。
- **过渡期经典 WebCrypto 方案（`'ECDSA'` 搭配 `'P-384'` 和 `'SHA-384'`）**：过渡期间若允许零依赖的经典回退，使用 `'P-384'` 和 `'SHA-384'` 的 `'ECDSA'`。临时经典方案优先选用 `'P-384'`，其次才是 `'P-256'` 或 `'Ed25519'` 等 256 位曲线，但它**没有**后量子保护。WebCrypto 的 `'ECDSA'` 产生 96 字节原始 `r || s`（IEEE P1363）签名和 97 字节未压缩 `'raw'` 公钥。
- **回退时的域分离**：经典 `'ECDSA'` 会静默忽略 `EcdsaParams` 中的 `context`（WebIDL 丢弃未知字典属性）。在回退路径中，先给 `context`（0–255 字节）加 1 字节长度前缀，再置于签名输入前，使不同套件的域分离行为一致。
- **在 `SubtleCrypto` 构造函数上调用 `SubtleCrypto.supports()` 检测支持情况，不能在 `crypto.subtle` 上调用**：可探测 `'sign'`、`'verify'`、`'generateKey'`、`'importKey'`、`'exportKey'` 或 `'getPublicKey'`，也可传入 `ContextParams` 字典，例如 `SubtleCrypto.supports('sign', { name: 'ML-DSA-65', context })`。
- **回退时使用 `'raw'` 密钥格式**：支持现代 WebCrypto 的环境也允许 `'ECDSA'` 使用 `'raw-public'`。经典回退路径为兼容更多环境使用 `'raw'`。

```javascript
// Register the interim classical stopgap (non-PQ) alongside ML-DSA from Section 3:
const ECDSA_P384 = { name: 'ECDSA', namedCurve: 'P-384' };
SIGNATURE_SUITES.set('ecdsa-p384-sha384', { hash: 'SHA-384', fmt: 'raw' });

function frameFallbackInput(signingInput, contextBytes) {
  if (contextBytes.byteLength > 255) {
    throw new DOMException('Context must not exceed 255 bytes', 'OperationError');
  }
  const framed = new Uint8Array(1 + contextBytes.byteLength + signingInput.byteLength);
  framed[0] = contextBytes.byteLength;
  framed.set(contextBytes, 1);
  framed.set(signingInput, 1 + contextBytes.byteLength);
  return framed;
}

export function supportsPostQuantumSignatures() {
  return typeof globalThis.SubtleCrypto?.supports === 'function' && SubtleCrypto.supports('sign', 'ML-DSA-65');
}

export async function generateSigningKeyPair(keyId = 'signer-1') {
  const suite = supportsPostQuantumSignatures() ? 'ml-dsa-65' : 'ecdsa-p384-sha384';
  const { mlDsa, fmt } = SIGNATURE_SUITES.get(suite);
  const keyPair = await crypto.subtle.generateKey(mlDsa ?? ECDSA_P384, false, ['sign', 'verify']);
  const publicKeyBytes = new Uint8Array(await crypto.subtle.exportKey(fmt, keyPair.publicKey));
  return { version: 1, suite, keyId, keyFormat: fmt, keyPair, publicKeyBytes };
}

export async function signPayload(signerRecord, payloadBytes, contextBytes = new Uint8Array(0)) {
  const cfg = SIGNATURE_SUITES.get(signerRecord.suite);
  if (!cfg) throw new DOMException(`Unsupported suite: ${signerRecord.suite}`, 'NotSupportedError');
  const header = { version: signerRecord.version ?? 1, suite: signerRecord.suite, keyId: signerRecord.keyId };
  const protectedHeaderBytes = new TextEncoder().encode(JSON.stringify(header));
  const signingInput = encodeSigningInput(protectedHeaderBytes, payloadBytes);
  const sig = cfg.mlDsa
    ? await crypto.subtle.sign({ name: cfg.mlDsa, context: contextBytes }, signerRecord.keyPair.privateKey, signingInput)
    : await crypto.subtle.sign(
        { name: 'ECDSA', hash: cfg.hash },
        signerRecord.keyPair.privateKey,
        frameFallbackInput(signingInput, contextBytes),
      );
  return { header, protectedHeaderBytes, signatureBytes: new Uint8Array(sig) };
}

export async function verifyPayload(
  trustedKeys, // Map<keyId, { suite, publicKeyBytes | publicKey }>
  envelope,    // { protectedHeaderBytes, signatureBytes }
  payloadBytes,
  contextBytes = new Uint8Array(0),
) {
  const { protectedHeaderBytes, signatureBytes } = envelope ?? {};
  const pinned = protectedHeaderBytes && signatureBytes ? resolvePinnedKey(trustedKeys, protectedHeaderBytes) : null;
  if (!pinned) return false;

  const { trusted, cfg } = pinned;
  const signingInput = encodeSigningInput(protectedHeaderBytes, payloadBytes);
  const publicKey = trusted.publicKey ?? await crypto.subtle.importKey(
    cfg.fmt, trusted.publicKeyBytes, cfg.mlDsa ?? ECDSA_P384, true, ['verify'],
  );
  return cfg.mlDsa
    ? crypto.subtle.verify({ name: cfg.mlDsa, context: contextBytes }, publicKey, signatureBytes, signingInput)
    : crypto.subtle.verify(
        { name: 'ECDSA', hash: cfg.hash },
        publicKey,
        signatureBytes,
        frameFallbackInput(signingInput, contextBytes),
      );
}
```
