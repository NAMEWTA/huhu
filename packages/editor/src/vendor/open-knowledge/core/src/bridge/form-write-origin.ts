/** Shared transaction identity for writes from the property form. */
export const FORM_WRITE_ORIGIN = Object.freeze({
  source: 'local' as const,
  skipStoreHooks: false,
  context: Object.freeze({ origin: 'form-write' as const }),
});
