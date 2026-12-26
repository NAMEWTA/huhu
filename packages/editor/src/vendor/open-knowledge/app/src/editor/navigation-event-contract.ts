import type { FrontmatterScope } from '@inkeep/open-knowledge-core/markdown/lint/editor';

export interface OutlineNavDetail {
  docName: string;
  index: number;
  slug: string;
  mode: 'wysiwyg' | 'source';
  onNavigated?: (target: HTMLElement) => void;
}

export const OUTLINE_NAV_EVENT = 'open-knowledge:outline-nav';

export const OUTLINE_NAV_BREADCRUMB = 'ok-outline-nav';

export const OUTLINE_NAV_DISPATCH_BREADCRUMB = 'ok-outline-nav-dispatch';

export const OUTLINE_NAV_SETTLED_BREADCRUMB = 'ok-outline-nav-settled';

export interface LintNavDetail {
  docName: string;
  line: number;
  column: number;
  source?: string;
  frontmatterScope?: FrontmatterScope;
  onNavigated?: (target: HTMLElement) => void;
}

export const LINT_NAV_EVENT = 'open-knowledge:lint-nav';
