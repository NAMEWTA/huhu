import { expect, test, vi } from "vitest";
import { bindDocumentProviderScope, releaseDocumentProviders } from "./document-provider-lifetime.js";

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
