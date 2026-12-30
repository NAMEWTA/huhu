import { codeMirrorView } from '../../../../../../rich/codemirror-view';
import { createViewOwner } from '../../../../../../rich/view-owner';

export const rawMdxView = createViewOwner(
  codeMirrorView(() => import('./RawMdxFallbackCMView').then((module) => module.RawMdxFallbackView)),
);
