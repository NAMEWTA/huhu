import { HocuspocusProvider } from '@hocuspocus/provider';
import { readFmRegionWithError } from '@inkeep/open-knowledge-core/bridge';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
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
  vi.unstubAllGlobals();
});

function show(load: () => Promise<typeof PropertyPanelRows>, text = '# Plain note') {
  // No real service request: the fixture supplies no lint configuration, just
  // a real Y.Text binding and original property controller/row implementation.
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
  setPropertiesCollapsed(false);
  const Panel = createDeferredPropertyPanel(load);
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
    expect(load).toHaveBeenCalledTimes(1);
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
    expect(load).toHaveBeenCalledTimes(1);
    await act(async () => arrival.resolve(ReadonlyPropertyRows));
    expect((await screen.findByTestId('readonly-property-value')).textContent).toBe('foo');
    expect(screen.getByText('Managed')).toBeTruthy();
    expect(view.container.querySelector('input, textarea')).toBeNull();
  });
});
