// Client processes only discover and probe an existing Vault. Keep server watches off this import path.
export { findVaultRoot } from "./vault-metadata.js";
export {
  engineHostControl,
  probeEngine,
  readEngineEndpoint,
  type EngineEndpointRecord,
  type EngineMode,
  type EngineStatus,
} from "./engine-endpoint.js";
