// 生成文件（scripts/ok-barrel-gen.mjs）——不要手改。上游 core 根入口的精确子集（只含 server-bridge 实际用到的符号）。
export { type BridgeComposition, composeWithDerivedBody } from "../vendor/open-knowledge/core/src/bridge/compose.ts";
export {
  type BridgeInvariantSite,
  type BridgeInvariantViolation,
  BridgeInvariantViolationError,
  toBridgeInvariantLog,
} from "../vendor/open-knowledge/core/src/bridge/bridge-invariant.ts";
export {
  BridgeMergeContentLossError,
  findDroppedContent,
  findDroppedSourceContentInRange,
  mergeThreeWay,
} from "../vendor/open-knowledge/core/src/bridge/merge-three-way.ts";
export {
  type BridgeToleranceSignal,
  PARSE_EQUIVALENCE_TOLERANCE,
  isParseEquivalentBridge,
} from "../vendor/open-knowledge/core/src/bridge/parse-equivalence.ts";
export {
  DEFAULT_DOC_EXTENSION,
  type DocExtension,
  SUPPORTED_DOC_EXTENSIONS,
} from "../vendor/open-knowledge/core/src/constants/doc-extensions.ts";
export {
  DUPLICATION_GATE_MIN_LINE_LENGTH,
  overMultipliedBodyLines,
} from "../vendor/open-knowledge/core/src/bridge/growth-detect.ts";
export {
  type LfProjection,
  type LineEnding,
  documentBodyLineEnding,
  projectToLf,
  spellLineEndings,
} from "../vendor/open-knowledge/core/src/bridge/line-endings.ts";
export { MarkdownManager, type SerializeCallOptions } from "../vendor/open-knowledge/core/src/markdown/index.ts";
export {
  type PmStructuralNode,
  type StructuralDivergenceReason,
  comparePmStructural,
} from "../vendor/open-knowledge/core/src/bridge/pm-structural-equivalence.ts";
export {
  addsBlankLines,
  detectAppliedToleranceClasses,
  normalizeBridge,
} from "../vendor/open-knowledge/core/src/bridge/normalize.ts";
export { applyFastDiff, applyIncrementalDiff } from "../vendor/open-knowledge/core/src/bridge/apply-diff.ts";
export {
  createMergeBoundarySpace,
  docEdgeRunsDiffer,
  splitFmBoundarySlot,
} from "../vendor/open-knowledge/core/src/bridge/doc-boundary-space.ts";
export { emitToleranceFire } from "../vendor/open-knowledge/core/src/bridge/tolerance-telemetry.ts";
export { fnv1aDigest } from "../vendor/open-knowledge/core/src/bridge/hash-util.ts";
export {
  fragmentHoldsPendingContent,
  pendingContentLines,
} from "../vendor/open-knowledge/core/src/bridge/intraline-predicate.ts";
export { isEditableTextDocFile } from "../vendor/open-knowledge/core/src/constants/code-languages.ts";
export { isExcalidrawDocFile, isMermaidDocFile } from "../vendor/open-knowledge/core/src/constants/upload.ts";
export { locateBridgeDivergence } from "../vendor/open-knowledge/core/src/bridge/divergence-locate.ts";
export { prependFrontmatter, stripFrontmatter } from "../vendor/open-knowledge/core/src/extensions/frontmatter.ts";
export { resolveAssetProjectPath } from "../vendor/open-knowledge/core/src/utils/link-targets.ts";
export { sharedExtensions } from "../vendor/open-knowledge/core/src/extensions/shared.ts";
