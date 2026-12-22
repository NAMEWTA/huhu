import type { FetchLike } from "@modelcontextprotocol/sdk/shared/transport.js";

import { assertTarget, sourceFetch } from "./network.js";

export function oauthUrl(value: string | URL, source: URL): URL {
  const url = new URL(value);
  assertTarget(source, url, "oauth");
  return url;
}

export function oauthFetch(source: URL, signal: AbortSignal): FetchLike {
  return (input, init) => {
    const url = oauthUrl(input, source);
    const lifetime = init?.signal ? AbortSignal.any([signal, init.signal]) : signal;
    return sourceFetch(source, "oauth", url, { ...init, signal: lifetime });
  };
}
