export interface RendererGraphNode {
  modules: string[];
  imports: string[];
  dynamicImports: string[];
  assets: string[];
}
export interface RendererProjectionOptions {
  graphRoot: string;
  graph: Record<string, RendererGraphNode>;
  entries: { web: string; desktop?: string };
  web: string;
  desktop?: string;
  packedDesktop?: string;
  runtimeAssets: string[];
}
export function rendererGraphModuleSource(workspaceRoot: string, id: string): string;
export function listRendererFiles(root: string): string[];
export function projectRendererAssets(options: RendererProjectionOptions): void;
