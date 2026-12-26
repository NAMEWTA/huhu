// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import type { CodePreviewEditModalProps } from './CodePreviewEditModal';
import { createDeferredCodePreviewEditModal } from './DeferredCodePreviewEditModal';

afterEach(cleanup);
const labels = { error: 'Error', retry: 'Retry', cancel: 'Cancel' };
const owner = {};
function Probe({ open, initialValue, onSave, onOpenChange }: CodePreviewEditModalProps) {
  return open ? (
    <button
      onClick={() => {
        onSave(initialValue);
        onOpenChange(false);
      }}
    >
      apply {initialValue}
    </button>
  ) : null;
}
function deferred<T>() {
  let resolve!: (x: T) => void, reject!: (error: Error) => void;
  return {
    promise: new Promise<T>((ok, no) => {
      resolve = ok;
      reject = no;
    }),
    resolve,
    reject,
  };
}
function fields(initialValue: string, change = vi.fn(), save = vi.fn()) {
  return {
    owner,
    identity: 'code',
    ownerDocument: () => document,
    labels,
    open: false,
    initialValue,
    title: 'Edit source',
    onSave: save,
    onOpenChange: change,
  };
}
test('a dormant owner never loads; StrictMode and repeat use one request and read the latest source/actions', async () => {
  const gate = deferred<typeof Probe>(),
    load = vi.fn(() => gate.promise),
    View = createDeferredCodePreviewEditModal(load);
  const old = fields('first'),
    next = fields('latest');
  const v = render(
    <StrictMode>
      <View {...old} />
    </StrictMode>,
  );
  expect(load).not.toHaveBeenCalled();
  v.rerender(
    <StrictMode>
      <View {...old} open />
    </StrictMode>,
  );
  await act(async () => {});
  expect(load).toHaveBeenCalledTimes(1);
  v.rerender(
    <StrictMode>
      <View {...next} open />
    </StrictMode>,
  );
  expect(screen.queryByRole('button')).toBeNull();
  await act(async () => {
    gate.resolve(Probe);
  });
  fireEvent.click(screen.getByRole('button', { name: 'apply latest' }));
  expect(old.onSave).not.toHaveBeenCalled();
  expect(next.onSave).toHaveBeenCalledOnce();
  expect(next.onSave).toHaveBeenCalledWith('latest');
  expect(next.onOpenChange).toHaveBeenCalledWith(false);
});
test('Escape or replacement while waiting never opens the retired modal; a competing owner in the same document can take the pending request', async () => {
  const gate = deferred<typeof Probe>(),
    load = vi.fn(() => gate.promise),
    View = createDeferredCodePreviewEditModal(load);
  const a = fields('A'),
    b = fields('B');
  const renderTwo = (left: boolean, right: boolean) => (
    <>
      <View {...a} open={left} />
      <View {...b} open={right} />
    </>
  );
  const v = render(renderTwo(true, false));
  await act(async () => {});
  fireEvent.keyDown(document, { key: 'Escape', isComposing: true });
  expect(a.onOpenChange).not.toHaveBeenCalled();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(a.onOpenChange).toHaveBeenCalledWith(false);
  v.rerender(renderTwo(false, false));
  v.rerender(renderTwo(true, false));
  v.rerender(renderTwo(true, true));
  expect(a.onOpenChange).toHaveBeenCalledTimes(2);
  await act(async () => {
    gate.resolve(Probe);
  });
  expect(screen.getAllByRole('button').map((x) => x.textContent)).toEqual(['apply B']);
  expect(load).toHaveBeenCalledTimes(1);
  v.rerender(renderTwo(false, true));
  v.rerender(renderTwo(true, true));
  expect(screen.queryByText('apply A')).toBeNull();
  expect(a.onOpenChange).toHaveBeenCalledTimes(3);
});
test('a rejected chunk can really retry; cancel, focus change, identity change and unmount invalidate late openings', async () => {
  const one = deferred<typeof Probe>(),
    two = deferred<typeof Probe>();
  const load = vi
    .fn()
    .mockImplementationOnce(() => one.promise)
    .mockImplementationOnce(() => two.promise);
  const View = createDeferredCodePreviewEditModal(load);
  const props = fields('live');
  const v = render(
    <>
      <button data-trigger="">original trigger</button>
      <View {...props} />
    </>,
  );
  const trigger = screen.getByText('original trigger');
  trigger.focus();
  const tree = (enabled: boolean, identity = 'code') => (
    <>
      <button data-trigger="">original trigger</button>
      <View {...props} open={enabled} identity={identity} />
    </>
  );
  v.rerender(tree(true));
  await act(async () => {
    one.reject(new Error('private underlying detail'));
  });
  expect(screen.getByRole('alert').textContent).not.toContain('private underlying detail');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await act(async () => {});
  expect(load).toHaveBeenCalledTimes(2);
  expect(document.activeElement).toBe(trigger);
  v.rerender(tree(true, 'replacement'));
  expect(props.onOpenChange).toHaveBeenCalledWith(false);
  v.unmount();
  await act(async () => {
    two.resolve(Probe);
  });
  expect(screen.queryByText('apply live')).toBeNull();
  expect(props.onSave).not.toHaveBeenCalled();

  const slow = deferred<typeof Probe>(),
    Other = createDeferredCodePreviewEditModal(() => slow.promise);
  const focusCase = fields('untouched');
  const f = render(
    <>
      <button>leave here</button>
      <button>other input</button>
      <Other {...focusCase} />
    </>,
  );
  const leave = screen.getByText('leave here');
  leave.focus();
  f.rerender(
    <>
      <button>leave here</button>
      <button>other input</button>
      <Other {...focusCase} open />
    </>,
  );
  act(() => screen.getByText('other input').focus());
  expect(focusCase.onOpenChange).toHaveBeenCalledWith(false);
  await act(async () => {
    slow.resolve(Probe);
  });
  expect(screen.queryByText('apply untouched')).toBeNull();
});

test.each(['retry', 'cancel'] as const)(
  'the failed preview exposes the %s command through the shared button and restores opening focus',
  async (action) => {
    const first = deferred<typeof Probe>();
    const load = vi.fn().mockImplementationOnce(() => first.promise).mockResolvedValueOnce(Probe);
    const View = createDeferredCodePreviewEditModal(load);
    const props = fields('owned');
    const submit = vi.fn();
    const tree = (open: boolean) => (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <button type="button">edit preview</button>
        <View {...props} open={open} />
      </form>
    );
    const result = render(tree(false));
    const trigger = screen.getByRole('button', { name: 'edit preview' });
    trigger.focus();
    result.rerender(tree(true));
    await act(async () => first.reject(new Error('unavailable')));
    const command = screen.getByRole('button', { name: labels[action] });
    expect(screen.getByRole('alert').contains(command)).toBe(true);
    expect(command.classList.contains('hu-btn')).toBe(true);
    expect(command.getAttribute('type')).toBe('button');
    command.focus();
    fireEvent.click(command);
    await act(async () => {});
    expect(document.activeElement).toBe(trigger);
    expect(submit).not.toHaveBeenCalled();
    expect(props.onSave).not.toHaveBeenCalled();
    if (action === 'retry') {
      expect(load).toHaveBeenCalledTimes(2);
      expect(screen.getByRole('button', { name: 'apply owned' })).toBeTruthy();
      expect(props.onOpenChange).not.toHaveBeenCalled();
    } else {
      expect(load).toHaveBeenCalledTimes(1);
      expect(props.onOpenChange.mock.calls).toEqual([[false]]);
      expect(screen.queryByRole('button', { name: 'apply owned' })).toBeNull();
    }
  },
);
