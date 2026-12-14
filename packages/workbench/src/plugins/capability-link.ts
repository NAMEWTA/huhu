import type { EngineClient } from "../engine-client/client.js";

// Only carry public identifiers between the two views of the same connection.
// Both views resolve them against the current catalog after navigation.
export const pluginInspection = new WeakMap<EngineClient, { plugin: string; capability: string }>();
export const catalogReturn = new WeakMap<EngineClient, string>();
