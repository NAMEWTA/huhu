// Shared by direct CLI calls and Vault endpoint discovery. Both validate
// the same protocol as the engine without evaluating unrelated domain catalogs.
export * from "./capability.js";
export * from "./errors.js";
export * from "./public-host.js";
export { TaskCategorySchema } from "./dto/task.js";
export { TaskEarlyCompletionDisclosure } from "./task-mutations.js";
