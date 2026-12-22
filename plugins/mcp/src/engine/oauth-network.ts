import type { FetchLike } from "@modelcontextprotocol/sdk/shared/transport.js";

import { assertTarget, sourceFetch, type EngineEndpoint } from "./network.js";

export function oauthUrl(value: string | URL, source: URL, endpoint: EngineEndpoint): URL {
  const url = new URL(value);
  assertTarget(source, url, "oauth", endpoint());
  return url;
}

export function oauthFetch(source: URL, signal: AbortSignal, endpoint: EngineEndpoint): FetchLike {
  return (input, init) => {
    const lifetime = init?.signal ? AbortSignal.any([signal, init.signal]) : signal;
    return sourceFetch(source, "oauth", input, { ...init, signal: lifetime }, endpoint);
  };
}
