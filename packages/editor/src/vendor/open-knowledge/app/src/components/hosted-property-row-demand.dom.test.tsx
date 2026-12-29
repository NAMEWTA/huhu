import { HocuspocusProvider } from '@hocuspocus/provider';
import { readFmRegionWithError } from '@inkeep/open-knowledge-core/bridge';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import * as comments from '@/comments/store';
import { TooltipProvider } from '@/components/ui/tooltip';
import { createDeferredPropertyPanel, createDeferredReadonlyPropertyPanel } from './DeferredPropertyPanel';
import { PropertyPanelRows } from './PropertyPanelRows';
import { ReadonlyPropertyRows } from './ReadonlyPropertyRows';
import { PropertyProvider } from './PropertyContext';
import { __resetPropertiesCollapsedForTests, setPropertiesCollapsed } from './properties-collapsed-store';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const providers: HocuspocusProvider[] = [];
function makeProvider(text: string) {
  const provider = new HocuspocusProvider({ url: 'ws://localhost:1/collab', name: 'property-demand' });
  provider.document.getText('source').insert(0, text);
  providers.push(provider);
  return provider;
}
afterEach(() => {
  for (const provider of providers.splice(0)) provider.destroy();
  __resetPropertiesCollapsedForTests();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function show(
  load: () => Promise<typeof PropertyPanelRows>,
  text = '# Plain note',
  collapsed = false,
  documentLoader?: () => Promise<typeof import('./property-document')>,
) {
  // No real service request: the fixture supplies no lint configuration, just
  // a real Y.Text binding and original property controller/row implementation.
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
  setPropertiesCollapsed(collapsed);
  const Panel = createDeferredPropertyPanel(load, documentLoader);
  const provider = makeProvider(text);
  const view = render(
    <TooltipProvider><PropertyProvider>
      <button type="button">Outside editor control</button>
      <Panel provider={provider} heading="Note properties" addLabel="Add note property" />
    </PropertyProvider></TooltipProvider>,
  );
  return { view, provider };
}

async function openAdd() {
  const add = screen.getByTestId('add-property-trigger');
  add.focus();
  fireEvent.click(add);
  await screen.findByRole('status');
}

describe('hosted property rows real demand', () => {
  test('clicking a cold property value opens the thread at the current caret', async () => {
    vi.spyOn(comments, 'getThreads').mockReturnValue([{
      id: 'value-thread', docName: 'property-demand',
      target: { kind: 'property', key: 'cuisine', path: [] },
      anchor: { quote: 'American', prefix: '', suffix: '', start: 8, end: 16 },
      status: 'open', body: 'Review this', createdAt: 1, updatedAt: 1, queued: false,
    }]);
    const opened = vi.spyOn(comments, 'emitOpenThread').mockImplementation(() => {});
    show(() => Promise.resolve(PropertyPanelRows), '---\ncuisine: Italian-American\n---\n# Body');
    const value = await screen.findByTestId('text-widget') as HTMLTextAreaElement;
    value.setSelectionRange(2, 2);
    fireEvent.click(value);
    expect(opened).not.toHaveBeenCalledWith('value-thread');
    value.setSelectionRange(10, 10);
    fireEvent.click(value);
    expect(opened).toHaveBeenCalledWith('value-thread');
  });

  test('a broken YAML block shows its own diagnostic without requesting rows', async () => {
    const load = vi.fn(() => Promise.reject(new Error('row chunk offline')));
    show(load, '---\n: : : invalid\n---\n# Body');
    expect(await screen.findByTestId('property-panel-yaml-error')).toBeTruthy();
    expect(load).not.toHaveBeenCalled();
  });

  test('a failed document load retries the current source independently of the visual rows', async () => {
    const rows = vi.fn(() => Promise.resolve(PropertyPanelRows));
    const binding = vi.fn(() => import('./property-document')).mockRejectedValueOnce(new Error('offline'));
    const { provider } = show(rows, '---\nname: first\n---\n# Body', false, binding);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(binding).toHaveBeenCalledTimes(1);
    expect(rows).not.toHaveBeenCalled();
    const text = provider.document.getText('source');
    act(() => text.insert(text.toString().indexOf('first'), 'current '));
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect((await screen.findByTestId('text-widget') as HTMLTextAreaElement).value).toBe('current first');
    expect(binding).toHaveBeenCalledTimes(2);
    expect(rows).toHaveBeenCalledTimes(1);
  });

  test('empty fenced text keeps Add available without loading visual rows', async () => {
    const load = vi.fn(() => Promise.resolve(PropertyPanelRows));
    show(load, '---\n---\n# Body');
    const add = await screen.findByTestId('add-property-trigger');
    expect(load).not.toHaveBeenCalled();
    fireEvent.click(add);
    expect(await screen.findByTestId('add-property-name-input')).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
  });

  test('collapsed properties load visual rows only when expanded', async () => {
    const load = vi.fn(() => Promise.resolve(PropertyPanelRows));
    show(load, '---\nname: Existing\n---\n# Body', true);
    const toggle = await screen.findByRole('button', { name: /Note properties/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(load).not.toHaveBeenCalled();
    fireEvent.click(toggle);
    expect(await screen.findByTestId('text-widget')).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
  });

  test('a fence inserted through Y.Text requests the real document binding and renders the latest source', async () => {
    const arrival = deferred<typeof PropertyPanelRows>();
    const load = vi.fn(() => arrival.promise);
    const { provider } = show(load);
    const source = provider.document.getText('source');
    act(() => source.insert(0, '\uFEFF---\r\nname: first\r\n---\r\n'));
    await screen.findByRole('status');
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    act(() => {
      const at = source.toString().indexOf('first');
      source.delete(at, 5);
      source.insert(at, 'latest');
    });
    await act(async () => arrival.resolve(PropertyPanelRows));
    await waitFor(() => expect((screen.getByTestId('text-widget') as HTMLTextAreaElement).value).toBe('latest'));
    act(() => source.delete(0, source.toString().indexOf('# Plain')));
    await waitFor(() => expect(screen.queryByTestId('property-row')).toBeNull());
    expect(screen.getByTestId('add-property-trigger')).toBeTruthy();
    expect(source.toString()).toBe('# Plain note');
  });

  test('a replacement document never inherits a pending Add or its focus', async () => {
    const arrival = deferred<typeof PropertyPanelRows>();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
    const Panel = createDeferredPropertyPanel(() => arrival.promise);
    const first = makeProvider('# First');
    const second = makeProvider('# Second');
    const panel = (provider: HocuspocusProvider) => (
      <TooltipProvider><PropertyProvider>
        <Panel provider={provider} heading="Properties" />
      </PropertyProvider></TooltipProvider>
    );
    const view = render(panel(first));
    await openAdd();
    view.rerender(panel(second));
    await act(async () => arrival.resolve(PropertyPanelRows));
    expect(screen.queryByTestId('add-property-name-input')).toBeNull();
    expect(screen.getByTestId('add-property-trigger')).toBeTruthy();
    expect(first.document.getText('source').toString()).toBe('# First');
    expect(second.document.getText('source').toString()).toBe('# Second');
  });

  test('managed keys come from persisted properties before any editable row mounts', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
    setPropertiesCollapsed(false);
    const provider = makeProvider('---\nsource: edited\n---\n# Body');
    const Panel = createDeferredPropertyPanel(async () => PropertyPanelRows);
    const managed = '---\nkind: managed\n---\n# Saved';
    render(<TooltipProvider><PropertyProvider>
      <Panel
        provider={provider}
        readOnlyKeys={(read) => read(managed).map.kind === 'managed' ? ['source'] : []}
        readOnlyHint="Locked"
      />
    </PropertyProvider></TooltipProvider>);
    expect((await screen.findByTestId('readonly-property-value')).textContent).toBe('edited');
    expect(screen.getByText('Locked')).toBeTruthy();
    expect(screen.queryByTestId('text-widget')).toBeNull();
  });

  test('plain note immediately presents its real Add action and one load only on request, with first input focus', async () => {
    const arrival = deferred<typeof PropertyPanelRows>();
    const load = vi.fn(() => arrival.promise);
    const { provider } = show(load);
    expect(screen.getByTestId('add-property-trigger')).toBeTruthy();
    expect(load).not.toHaveBeenCalled();
    await openAdd();
    expect(load).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('add-property-row')).toBeNull();
    await act(async () => arrival.resolve(PropertyPanelRows));
    const name = await screen.findByTestId('add-property-name-input');
    expect(document.activeElement).toBe(name);
    expect(load).toHaveBeenCalledTimes(1);
    fireEvent.change(name, { target: { value: 'category' } });
    const value = screen.getByTestId('text-widget');
    value.focus();
    fireEvent.change(value, { target: { value: 'first actual edit' } });
    fireEvent.keyDown(value, { key: 'Enter' });
    await waitFor(() => expect(readFmRegionWithError(provider.document.getText('source').toString()).map.category).toBe('first actual edit'));
    expect(provider.document.getText('source').toString()).toContain('# Plain note');
  });

  test.each(['restore', 'outside', 'outside-blur'] as const)(
    'Escape during document loading after an external fence respects focus intent: %s',
    async (intent) => {
      const binding = deferred<typeof import('./property-document')>();
      const { provider } = show(() => Promise.resolve(PropertyPanelRows), '# Plain note', false, () => binding.promise);
      await openAdd();
      const cancel = screen.getByRole('button', { name: 'Cancel' });
      cancel.focus();
      const source = provider.document.getText('source');
      const fence = '---\nname: received\n---\n';
      act(() => source.insert(0, fence));
      fireEvent.keyDown(cancel, { key: 'Escape' });
      expect(screen.queryByTestId('add-property-trigger')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
      const outside = screen.getByRole('button', { name: 'Outside editor control' });
      if (intent !== 'restore') outside.focus();
      if (intent === 'outside-blur') outside.blur();
      await act(async () => binding.resolve(await import('./property-document')));
      expect((await screen.findByTestId('text-widget') as HTMLTextAreaElement).value).toBe('received');
      const add = screen.getByTestId('add-property-trigger');
      expect(document.activeElement).toBe(intent === 'restore' ? add : intent === 'outside' ? outside : document.body);
      expect(screen.queryByTestId('add-property-name-input')).toBeNull();
      expect(source.toString()).toBe(fence + '# Plain note');
    },
  );

  test.each(['restore', 'outside'] as const)(
    'Escape during document loading keeps the same Add button when rows arrive later: %s',
    async (intent) => {
      const binding = deferred<typeof import('./property-document')>();
      const rows = deferred<typeof PropertyPanelRows>();
      const { provider } = show(() => rows.promise, '# Plain note', false, () => binding.promise);
      await openAdd();
      const cancel = screen.getByRole('button', { name: 'Cancel' });
      cancel.focus();
      const source = provider.document.getText('source');
      const fence = '---\nname: received\n---\n';
      act(() => source.insert(0, fence));
      fireEvent.keyDown(cancel, { key: 'Escape' });
      expect(screen.queryByTestId('add-property-trigger')).toBeNull();
      await act(async () => binding.resolve(await import('./property-document')));
      const add = await screen.findByTestId('add-property-trigger');
      expect(screen.queryByTestId('text-widget')).toBeNull();
      expect(document.activeElement).toBe(add);
      const outside = screen.getByRole('button', { name: 'Outside editor control' });
      if (intent === 'outside') outside.focus();
      await act(async () => rows.resolve(PropertyPanelRows));
      expect((await screen.findByTestId('text-widget') as HTMLTextAreaElement).value).toBe('received');
      expect(document.activeElement).toBe(intent === 'restore' ? add : outside);
      expect(screen.getByTestId('add-property-trigger')).toBe(add);
      expect(screen.queryByTestId('add-property-name-input')).toBeNull();
      expect(source.toString()).toBe(fence + '# Plain note');
    },
  );

  test('cancel while waiting returns focus and a late result never opens a canceled draft', async () => {
    const arrival = deferred<typeof PropertyPanelRows>();
    const load = vi.fn(() => arrival.promise);
    const { provider } = show(load);
    await openAdd();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('add-property-trigger')));
    await act(async () => arrival.resolve(PropertyPanelRows));
    expect(screen.queryByTestId('add-property-row')).toBeNull();
    expect(provider.document.getText('source').toString()).toBe('# Plain note');
    expect(load).toHaveBeenCalledTimes(1);
  });

  test('composition Escape does not cancel; a subsequent real Escape cancels pending draft', async () => {
    const arrival = deferred<typeof PropertyPanelRows>();
    show(() => arrival.promise);
    await openAdd();
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    fireEvent.keyDown(cancel, { key: 'Escape', isComposing: true, keyCode: 229 });
    expect(screen.getByRole('status')).toBeTruthy();
    fireEvent.keyDown(cancel, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
    await act(async () => arrival.resolve(PropertyPanelRows));
    expect(screen.queryByTestId('add-property-row')).toBeNull();
  });

  test('unmount during demand leaves the document unchanged after a late resolution', async () => {
    const arrival = deferred<typeof PropertyPanelRows>();
    const { view, provider } = show(() => arrival.promise);
    await openAdd();
    view.unmount();
    await act(async () => arrival.resolve(PropertyPanelRows));
    expect(provider.document.getText('source').toString()).toBe('# Plain note');
    expect(screen.queryByTestId('add-property-row')).toBeNull();
  });

  test('a new focus target reached while loading is not stolen by late autofocus', async () => {
    const arrival = deferred<typeof PropertyPanelRows>();
    show(() => arrival.promise);
    await openAdd();
    const outside = screen.getByRole('button', { name: 'Outside editor control' });
    outside.focus();
    await act(async () => arrival.resolve(PropertyPanelRows));
    expect(await screen.findByTestId('add-property-name-input')).toBeTruthy();
    expect(document.activeElement).toBe(outside);
  });

  test('failed resource shows explicit retry, retains draft and returns actual first input after retry', async () => {
    const first = deferred<typeof PropertyPanelRows>();
    const second = deferred<typeof PropertyPanelRows>();
    const load = vi.fn<() => Promise<typeof PropertyPanelRows>>().mockImplementationOnce(() => first.promise).mockImplementationOnce(() => second.promise);
    show(load);
    await openAdd();
    await act(async () => first.reject(new Error('fixture owner failed')));
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await screen.findByRole('status');
    expect(load).toHaveBeenCalledTimes(2);
    await act(async () => second.resolve(PropertyPanelRows));
    expect(await screen.findByTestId('add-property-name-input')).toBeTruthy();
  });

  test('existing real YAML immediately requests visual rows and shows original typed values at first usable readiness', async () => {
    const arrival = deferred<typeof PropertyPanelRows>();
    const load = vi.fn(() => arrival.promise);
    show(load, '---\ntitle: Hello\ndraft: false\n---\n# Body');
    await screen.findByRole('status');
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('property-row')).toBeNull();
    await act(async () => arrival.resolve(PropertyPanelRows));
    await waitFor(() => expect(screen.getAllByTestId('property-row')).toHaveLength(2));
    expect(screen.getByTestId('text-widget')).toBeTruthy();
    expect(screen.getByTestId('boolean-widget')).toBeTruthy();
  });

  test('readonly body without YAML never demands rows; actual YAML values and managed hints remain readonly', async () => {
    const arrival = deferred<typeof ReadonlyPropertyRows>();
    const load = vi.fn(() => arrival.promise);
    const Panel = createDeferredReadonlyPropertyPanel(load);
    const view = render(<Panel text="# Plain" />);
    expect(load).not.toHaveBeenCalled();
    expect(view.container.firstChild).toBeNull();
    view.rerender(<Panel text={'---\nname: foo\n---\n# Body'} managedKeys={['name']} managedHint="Managed" />);
    await screen.findByRole('status');
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    await act(async () => arrival.resolve(ReadonlyPropertyRows));
    expect((await screen.findByTestId('readonly-property-value')).textContent).toBe('foo');
    expect(screen.getByText('Managed')).toBeTruthy();
    expect(view.container.querySelector('input, textarea')).toBeNull();
  });
});
