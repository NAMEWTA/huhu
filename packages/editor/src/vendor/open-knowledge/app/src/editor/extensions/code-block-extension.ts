import { CodeBlockFidelity as BaseCodeBlockFidelity } from '@inkeep/open-knowledge-core/extensions/code-block-fidelity';
import { textblockTypeInputRule } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { CodeBlockView } from './CodeBlockView';
import { type LowlightLike, LowlightPlugin } from './code-block-lowlight-plugin';

export const CodeBlockFidelity = BaseCodeBlockFidelity.extend({
  addOptions() {
    return {
      ...this.parent?.(),
      enableTabIndentation: true,
      tabSize: 2,
    } as ReturnType<NonNullable<typeof this.parent>>;
  },

  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockView);
  },

  addProseMirrorPlugins() {
    return [
      ...(this.parent?.() ?? []),
      LowlightPlugin({
        name: this.name,
        lowlight: async () => {
          const { appGrammars } = await import('./code-block');
          return appGrammars() as unknown as LowlightLike;
        },
        defaultLanguage: null,
      }),
    ];
  },

  addInputRules() {
    return [
      ...(this.parent?.() ?? []),
      textblockTypeInputRule({
        find: /^```$/,
        type: this.type,
        getAttributes: () => ({ language: 'js' }),
      }),
    ];
  },
});
