import { browserSessionLifetime, type EngineClient } from "@huhu/workbench";

type PublicCatalogView = {
  generation: number;
  vaultId: string;
  display: string;
  capability: string | null;
};
const retiring = new WeakMap<EngineClient, PublicCatalogView>();

function displayScope(engine: EngineClient) {
  const host = engine.endpoint.host;
  return host.kind === "desktop" ? "desktop" : JSON.stringify([host.sessionId, host.draftScopeId, host.generation]);
}
export function currentPublicCatalogView(engine: EngineClient, intent: PublicCatalogView) {
  // WeakMap key is the exact EngineClient; no endpoint/token is retained.
  return (
    engine.connectionGeneration === intent.generation &&
    engine.vaultId === intent.vaultId &&
    displayScope(engine) === intent.display &&
    !browserSessionLifetime(engine.endpoint)?.signal.aborted
  );
}

/** The current active pane is retiring in the same synchronous policy-event
 * commit. Only its ordinary non-data route survives, and only for this turn.
 * A future unrelated mount cannot consume an old view preference. */
export function rememberPublicCatalogView(engine: EngineClient, capability: string | null) {
  const intent = {
    generation: engine.connectionGeneration,
    vaultId: engine.vaultId,
    display: displayScope(engine),
    capability,
  };
  if (!currentPublicCatalogView(engine, intent)) return;
  retiring.set(engine, intent);
  queueMicrotask(() => {
    if (retiring.get(engine) === intent) retiring.delete(engine);
  });
}

export function takePublicCatalogView(engine: EngineClient) {
  const intent = retiring.get(engine);
  if (!intent) return undefined;
  retiring.delete(engine);
  return currentPublicCatalogView(engine, intent) ? intent : undefined;
}
