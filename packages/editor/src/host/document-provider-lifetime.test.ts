import { expect, test, vi } from "vitest";
import {
  bindDocumentProviderScope,
  captureDocumentProviderDrop,
  releaseDocumentProviders,
} from "./document-provider-lifetime.js";

test("releasing a never-mounted rich scope does nothing; switching confirmed scope releases only its original provider", () => {
  const first = vi.fn();
  const duplicate = vi.fn();
  const second = vi.fn();
  releaseDocumentProviders("never-mounted");
  bindDocumentProviderScope("vault-a:1", first, vi.fn());
  bindDocumentProviderScope("vault-a:1", duplicate, vi.fn());
  expect(first).not.toHaveBeenCalled();
  expect(duplicate).not.toHaveBeenCalled();
  bindDocumentProviderScope("vault-b:1", second, vi.fn());
  expect(first).toHaveBeenCalledOnce();
  expect(duplicate).not.toHaveBeenCalled();
  releaseDocumentProviders("vault-a:1");
  expect(second).not.toHaveBeenCalled();
  releaseDocumentProviders("vault-b:1");
  releaseDocumentProviders("vault-b:1");
  expect(second).toHaveBeenCalledOnce();
});

test("closing a tab only targets the same mounted scope, even after a same-key rebind", () => {
  const key = "fixture:1";
  expect(captureDocumentProviderDrop(key)).toBeUndefined();
  const drop = vi.fn();
  const replacement = vi.fn();
  bindDocumentProviderScope(key, vi.fn(), drop);
  const original = captureDocumentProviderDrop(key)!;
  original("one");
  expect(captureDocumentProviderDrop("fixture:2")).toBeUndefined();
  bindDocumentProviderScope(key, vi.fn(), replacement);
  original("two");
  releaseDocumentProviders(key);
  original("released");
  bindDocumentProviderScope(key, vi.fn(), replacement);
  try {
    original("stale");
    captureDocumentProviderDrop(key)?.("live");
    expect(drop.mock.calls).toEqual([["one"], ["two"]]);
    expect(replacement.mock.calls).toEqual([["live"]]);
  } finally {
    releaseDocumentProviders(key);
  }
});
