// Rich editing can count problems and handle navigation before a host provides any lint configuration.
export type * from './index.ts';
export { isFrontmatterScoped } from './types.ts';
export { countDiagnosticsBySource } from './validation-counts.ts';
export { lintDocument } from './run-selected.ts';
