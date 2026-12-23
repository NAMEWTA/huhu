import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import type { MailOAuthIssuer } from "../../src/engine/oauth-provider.js";

export async function startWebOAuthIssuer() {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const clientId = "web-gmail-fixture";
  const secret = "fixture-web-client-secret";
  const issuerId = "https://provider.example.test";
  const tickets = new Map<string, URLSearchParams>();
  const exchanges: { verifier: string; redirect: string }[] = [];
  const server = createServer(async (request, response) => {
    response.setHeader("content-type", "application/json");
    if (request.url === "/jwks") {
      response.end(JSON.stringify({ keys: [{ ...publicKey.export({ format: "jwk" }), kid: "key", use: "sig" }] }));
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const body = new URLSearchParams(Buffer.concat(chunks).toString());
    const code = body.get("code") ?? "";
    const ticket = tickets.get(code);
    tickets.delete(code);
    const verifier = body.get("code_verifier") ?? "";
    const redirect = body.get("redirect_uri") ?? "";
    if (
      !ticket ||
      request.url !== "/token" ||
      body.get("client_secret") !== secret ||
      body.get("client_id") !== clientId ||
      ticket.get("redirect_uri") !== redirect ||
      createHash("sha256").update(verifier).digest("base64url") !== ticket.get("code_challenge")
    ) {
      response.writeHead(400).end(JSON.stringify({ error: "invalid_grant" }));
      return;
    }
    exchanges.push({ verifier, redirect });
    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: "RS256", kid: "key" })).toString("base64url");
    const payload = Buffer.from(
      JSON.stringify({
        iss: issuerId,
        sub: "fixture-user",
        aud: clientId,
        iat: now,
        exp: now + 600,
        nonce: ticket.get("nonce"),
        email: ticket.get("login_hint"),
        email_verified: true,
      }),
    ).toString("base64url");
    const signature = sign("RSA-SHA256", Buffer.from(header + "." + payload), privateKey).toString("base64url");
    response.end(
      JSON.stringify({
        token_type: "Bearer",
        access_token: "fixture-access",
        refresh_token: "fixture-refresh",
        expires_in: 3600,
        scope: "openid email https://mail.google.com/",
        id_token: [header, payload, signature].join("."),
      }),
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("测试邮箱服务未启动");
  const network = "http://127.0.0.1:" + address.port;
  const issuer: MailOAuthIssuer = {
    clientId,
    clientSecret: secret,
    authorize: issuerId + "/authorize",
    issuer: issuerId,
    token: network + "/token",
    jwks: network + "/jwks",
    callbackHost: "127.0.0.1",
    scopes: ["openid", "email", "https://mail.google.com/"],
  };
  return {
    issuer,
    exchanges,
    callback(authorization: string) {
      const pending = new URL(authorization).searchParams;
      const code = randomUUID();
      tickets.set(code, pending);
      const callback = new URL(pending.get("redirect_uri")!);
      callback.searchParams.set("state", pending.get("state")!);
      callback.searchParams.set("code", code);
      return callback;
    },
    close: () => new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve()))),
  };
}
