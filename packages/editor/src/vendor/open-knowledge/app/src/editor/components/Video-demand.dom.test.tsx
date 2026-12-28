// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';

afterEach(() => {
  cleanup();
  vi.doUnmock('@u-wave/react-vimeo');
  vi.doUnmock('react-lite-youtube-embed');
  vi.doUnmock('@huhu/ui/view-styles');
  vi.resetModules();
});

const vimeo = 'https://vimeo.com/76979871';
const youtube = 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?t=42';

test('only the referenced player loads, without blocking typing or replacing a newer source', async () => {
  const requests: string[] = [];
  const mountVimeo = vi.fn(() => <div>Vimeo</div>);
  let pending: Promise<void> | undefined;
  vi.doMock('@u-wave/react-vimeo', async () => {
    requests.push('Vimeo');
    await pending;
    return { default: mountVimeo };
  });
  vi.doMock('react-lite-youtube-embed', async () => {
    requests.push('YouTube');
    return vi.importActual<typeof import('react-lite-youtube-embed')>('react-lite-youtube-embed');
  });
  const { Video } = await import('./Video');
  const user = userEvent.setup();
  const note = (src: string) => (
    <>
      <textarea aria-label="Note" />
      <Video src={src} title="Workshop" width={400} height={300} />
    </>
  );
  const { container, rerender } = render(note('/assets/local.mp4'));
  expect(container.querySelector('video')?.controls).toBe(true);
  rerender(note('https://youtu.be/short'));
  expect(container.querySelector('video')).not.toBeNull();
  rerender(note('https://www.loom.com/share/abc123def456ghi789jk'));
  expect(container.querySelector('.ok-video-loom iframe')).not.toBeNull();
  await act(() => vi.dynamicImportSettled());
  expect(requests).toEqual([]);

  let release!: () => void;
  pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    rerender(note(vimeo));
    await waitFor(() => expect(requests).toEqual(['Vimeo']));
    const slot = container.querySelector<HTMLElement>('.ok-video-vimeo');
    expect(slot?.style.width).toBe('400px');
    expect(slot?.style.getPropertyValue('--ok-video-ratio')).toBe('400 / 300');
    expect(slot?.querySelector('[aria-busy="true"]')).not.toBeNull();
    const input = screen.getByRole('textbox') as HTMLTextAreaElement;
    await user.type(input, 'first');
    expect(input.value).toBe('first');
    rerender(note(youtube));
    const play = await screen.findByRole('button', { name: /Workshop/ });
    expect(requests).toEqual(['Vimeo', 'YouTube']);
    expect(document.activeElement).toBe(input);
    expect(container.querySelector('iframe')).toBeNull();
    await act(async () => {
      release();
      await vi.dynamicImportSettled();
    });
    expect(mountVimeo).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(input);
    await user.type(input, ' edit');
    expect(input.value).toBe('first edit');
    play.focus();
    await user.keyboard('{Enter}');
    const frame = container.querySelector('iframe');
    expect(frame?.title).toBe('Workshop');
    expect(frame?.src).toContain('www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(frame?.src).toContain('start=42');
  } finally {
    release();
  }
});

test('keyboard retry reloads a failed Vimeo import, shares code and keeps each URL current', async () => {
  const user = userEvent.setup();
  let requests = 0;
  vi.doMock('@u-wave/react-vimeo', () => {
    if (++requests === 1) throw new Error('temporary module failure');
    return { default: ({ video }: { video: string }) => <div>{video}</div> };
  });
  const { Video } = await import('./Video');
  const { rerender } = render(<Video src={vimeo} />);
  const retry = await screen.findByRole('button', { name: '重试' });
  expect(requests).toBe(1);
  expect(retry.getAttribute('type')).toBe('button');
  await user.tab();
  expect(document.activeElement).toBe(retry);
  await user.keyboard(' ');
  expect(await screen.findByText(vimeo)).toBeTruthy();
  const other = 'https://vimeo.com/22439234';
  rerender(
    <>
      <Video src={other} />
      <Video src={vimeo} />
    </>,
  );
  expect(screen.getByText(other)).toBeTruthy();
  expect(screen.getByText(vimeo)).toBeTruthy();
  expect(requests).toBe(2);
});

test('YouTube retry waits for its failed stylesheet before exposing the play button', async () => {
  const user = userEvent.setup();
  const failed = document.createElement('link');
  failed.rel = 'stylesheet';
  failed.href = '/assets/youtube-test.css';
  const sheet = () => document.head.querySelector<HTMLLinkElement>('link[href$="/assets/youtube-test.css"]');
  vi.doMock('@huhu/ui/view-styles', async () => {
    const styles = await vi.importActual<typeof import('@huhu/ui/view-styles')>('@huhu/ui/view-styles');
    return {
      withViewStyles<M>(load: () => Promise<M>, message: string) {
        // Vite inserts the link synchronously and skips that URL on subsequent imports.
        let first = true;
        return styles.withViewStyles(async () => {
          if (!first) return load();
          first = false;
          document.head.append(failed);
          await Promise.resolve();
          failed.dispatchEvent(new Event('error'));
          throw new Error('stylesheet unavailable');
        }, message);
      },
    };
  });
  try {
    const { Video } = await import('./Video');
    const { container } = render(<Video src={youtube} title="Tutorial" />);
    await user.click(await screen.findByRole('button', { name: '重试' }));
    await waitFor(() => {
      expect(sheet()).not.toBeNull();
      expect(sheet()).not.toBe(failed);
    });
    expect(container.querySelector('.yt-lite')).toBeNull();
    const restored = sheet()!;
    Object.defineProperty(restored, 'sheet', { value: { disabled: false } });
    restored.dispatchEvent(new Event('load'));
    expect(await screen.findByRole('button', { name: /Tutorial/ })).toBeTruthy();
  } finally {
    sheet()?.remove();
  }
});
