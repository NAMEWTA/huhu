import { expect, test, vi } from "vitest";
import {
  bindDocumentProviderScope,
  captureDocumentProviderScope,
  releaseDocumentProviders,
} from "./document-provider-lifetime.js";

test("releasing a never-mounted rich scope does nothing; switching confirmed scope releases only its original provider", () => {
  const first = vi.fn();
  const duplicate = vi.fn();
  const second = vi.fn();
  releaseDocumentProviders("never-mounted");
  bindDocumentProviderScope("vault-a:1", first);
  bindDocumentProviderScope("vault-a:1", duplicate);
  expect(first).not.toHaveBeenCalled();
  expect(duplicate).not.toHaveBeenCalled();
  bindDocumentProviderScope("vault-b:1", second);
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
  expect(captureDocumentProviderScope(key)).toBeUndefined();
  bindDocumentProviderScope(key, vi.fn());
  const original = captureDocumentProviderScope(key)!;
  expect(original()).toBe(true);
  expect(captureDocumentProviderScope("fixture:2")).toBeUndefined();
  bindDocumentProviderScope(key, vi.fn());
  expect(original()).toBe(true);
  releaseDocumentProviders(key);
  expect(original()).toBe(false);
  bindDocumentProviderScope(key, vi.fn());
  try {
    expect(original()).toBe(false);
    expect(captureDocumentProviderScope(key)?.()).toBe(true);
  } finally {
    releaseDocumentProviders(key);
  }
});
