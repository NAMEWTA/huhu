import { fireEvent, render } from '@testing-library/react';
import { createRef } from 'react';
import { expect, test, vi } from 'vitest';
import {
  CommentMentionInput,
  type ComposerMentionInputHandle,
} from '../ComposerMentionInput';

test('comment input retains initial command atoms, mentions and literal slashes without an agent menu', () => {
  const ref = createRef<ComposerMentionInputHandle>();
  const submit = vi.fn();
  const cancel = vi.fn();
  const view = render(
    <CommentMentionInput
      ref={ref}
      ariaLabel="Edit comment"
      attachmentDrop={{ kind: 'refuse' }}
      onEmptyChange={() => {}}
      onSubmit={submit}
      onEscape={cancel}
      initialDoc={{
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'composerCommand', attrs: { name: 'review' } },
              { type: 'text', text: ' /原文 ' },
              { type: 'composerMention', attrs: { path: 'a.md', label: 'A' } },
            ],
          },
        ],
      }}
    />,
  );
  const input = view.getByRole('textbox', { name: 'Edit comment' });
  expect(input.querySelector('[data-composer-command="review"]')).not.toBeNull();
  expect(input.querySelector('[data-composer-mention="a.md"]')).not.toBeNull();
  expect(ref.current?.getContent()).toEqual({
    instruction: '/review /原文 @a.md',
    mentions: ['a.md'],
    attachments: [{ kind: 'file', path: 'a.md', name: 'A' }],
  });
  expect(view.queryByTestId('composer-slash-hint')).toBeNull();
  fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
  expect(submit).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(submit).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(cancel).toHaveBeenCalledTimes(1);
});
