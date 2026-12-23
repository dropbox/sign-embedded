import { screen } from '@testing-library/dom';
import { createRef, StrictMode, useLayoutEffect, useRef, useState } from 'react';
import { describe, expect, expectTypeOf, test, vi } from 'vitest';

import { messageTypes } from '../base/messages';
import { DropboxSignInline, DropboxSignModal, type DropboxSignHandle } from './index';
import { getReactActivity } from './test-activity';
import { dispatch, host, render, run, setUpRoot, url } from './test-utils';

setUpRoot();

const defaults = { clientId: 'client-id', testMode: true };
const next = url.replace('first', 'second');

describe.each([
  ['modal', DropboxSignModal],
  ['inline', DropboxSignInline],
] as const)('%s handle', (kind, Component) => {
  test('opens on demand, tracks readiness and closes idempotently', async () => {
    const ref = createRef<DropboxSignHandle>();
    const onReady = vi.fn();
    const onOpen = vi.fn();
    const onClose = vi.fn();
    await render(
      <StrictMode>
        <Component {...defaults} ref={ref} onOpen={onOpen} onClose={onClose} onReady={onReady} />
      </StrictMode>,
    );
    const handle = ref.current!;
    expect(Object.keys(handle).sort()).toEqual(['close', 'open']);
    expect(document.querySelector('iframe')).toBeNull();

    run(() => {
      handle.open(url);
      expect(onOpen).not.toHaveBeenCalled();
    });
    expect(onReady).not.toHaveBeenCalled();
    const iframe = document.querySelector('iframe')!;
    expect(host.contains(iframe)).toBe(kind === 'inline');
    expect(Boolean(screen.queryByRole('dialog'))).toBe(kind === 'modal');
    dispatch(messageTypes.APP_INITIALIZE);
    run(() => handle.open(url));
    expect(document.querySelector('iframe')).toBe(iframe);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();

    run(() => handle.close());
    run(() => handle.close());
    expect(document.querySelector('iframe')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);

    run(() => handle.open(next));
    expect(document.querySelector('iframe')!.src).toContain('second');
    dispatch(messageTypes.APP_INITIALIZE);
    dispatch(messageTypes.USER_FINISH_REQUEST);
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onReady).toHaveBeenCalledTimes(2);
    expect(document.querySelector('iframe')).toBeNull();
  });

  test('accepts a client ID at open time and validates each session independently', async () => {
    const ref = createRef<DropboxSignHandle>();
    await render(<Component ref={ref} testMode />);
    expect(() => ref.current!.open(url)).toThrow('clientId');
    run(() => ref.current!.open(url, { clientId: 'tenant-a' }));
    const first = document.querySelector('iframe')!;
    expect(first.src).toContain('tenant-a');
    expect(() => ref.current!.open(next)).toThrow('clientId');
    expect(document.querySelector('iframe')).toBe(first);
    run(() => ref.current!.open(next, { clientId: 'tenant-b' }));
    expect(document.querySelector('iframe')!.src).toContain('tenant-b');
  });

  test('cancels a pending open before commit', async () => {
    const ref = createRef<DropboxSignHandle>();
    const onOpen = vi.fn();
    const onClose = vi.fn();
    await render(<Component {...defaults} ref={ref} onOpen={onOpen} onClose={onClose} />);
    run(() => {
      ref.current!.open(url);
      ref.current!.close();
    });
    expect(document.querySelector('iframe')).toBeNull();
    expect(onOpen).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  test('uses the same-click option override and updated onOpen callback', async () => {
    const onOpen = vi.fn();
    function Page() {
      const signing = useRef<DropboxSignHandle>(null);
      const [locale, setLocale] = useState('en-US');
      return (
        <>
          <button
            onClick={() => {
              setLocale('pl-PL');
              signing.current?.open(url, { locale: 'pl-PL' });
            }}
          >
            Sign agreement
          </button>
          <Component {...defaults} ref={signing} locale={locale} onOpen={() => onOpen(locale)} />
        </>
      );
    }
    await render(<Page />);
    run(() => screen.getByRole('button', { name: 'Sign agreement' }).click());
    expect(onOpen).toHaveBeenCalledExactlyOnceWith('pl-PL');
    expect(document.querySelector('iframe')!.src).toContain('user_culture=pl-PL');
  });

  test('uses the latest callbacks and applies overrides to just one session', async () => {
    const ref = createRef<DropboxSignHandle>();
    const oldSign = vi.fn();
    const newSign = vi.fn();
    const { rerender } = await render(<Component {...defaults} ref={ref} onSign={oldSign} />);
    const handle = ref.current!;
    run(() => handle.open(url, { clientId: 'override', iframeTitle: 'Session title' }));
    const iframe = document.querySelector('iframe')!;
    expect(iframe.title).toBe('Session title');
    expect(iframe.src).toContain('override');
    await rerender(
      <Component {...defaults} ref={ref} onSign={newSign} iframeTitle="Next session" />,
    );
    expect(ref.current).toBe(handle);
    expect(document.querySelector('iframe')).toBe(iframe);
    dispatch(messageTypes.USER_SIGN_REQUEST, { signatureId: 'signed' });
    expect(oldSign).not.toHaveBeenCalled();
    expect(newSign).toHaveBeenCalledExactlyOnceWith({ signatureId: 'signed' });
    run(() => handle.open(next));
    expect(document.querySelector('iframe')!.title).toBe('Next session');
    expect(document.querySelector('iframe')!.src).toContain('client-id');
  });

  test('rejects invalid URLs synchronously without losing the active session', async () => {
    const ref = createRef<DropboxSignHandle>();
    const onError = vi.fn();
    await render(<Component {...defaults} ref={ref} onError={onError} />);
    run(() => ref.current!.open(url));
    dispatch(messageTypes.APP_INITIALIZE);
    const iframe = document.querySelector('iframe');
    expect(() => ref.current!.open('http://example.com')).toThrow('HTTPS');
    expect(onError).not.toHaveBeenCalled();
    expect(document.querySelector('iframe')).toBe(iframe);
  });

  test('closes on unmount, clears the ref and rejects stale opens', async () => {
    const ref = createRef<DropboxSignHandle>();
    const onClose = vi.fn();
    const { unmount } = await render(<Component {...defaults} ref={ref} onClose={onClose} />);
    const handle = ref.current!;
    run(() => handle.open(url));
    await unmount();
    expect(ref.current).toBeNull();
    expect(document.querySelector('iframe')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(() => handle.open(next)).toThrow('after unmount');
    expect(() => handle.close()).not.toThrow();
  });

  test('supplying the active URL keeps the iframe and clearing it closes the session', async () => {
    const ref = createRef<DropboxSignHandle>();
    const onClose = vi.fn();
    const page = (signUrl?: string) => (
      <Component {...defaults} ref={ref} url={signUrl} onClose={onClose} />
    );
    const view = await render(page());
    run(() => ref.current!.open(url));
    const first = document.querySelector('iframe')!;
    await view.rerender(page(url));
    expect(document.querySelector('iframe')).toBe(first);
    await view.rerender(page());
    expect(first.isConnected).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('removing the url prop does not close a new session opened during the handoff', async () => {
    const signing = createRef<DropboxSignHandle>();
    function Page({ signUrl }: { signUrl?: string }) {
      useLayoutEffect(() => {
        if (!signUrl) signing.current!.open(next);
      }, [signUrl]);
      return <Component {...defaults} ref={signing} url={signUrl} />;
    }
    const view = await render(<Page signUrl={url} />);
    await view.rerender(<Page />);
    expect(document.querySelector('iframe')!.src).toContain('second');
  });

  test('respects the url prop until it is removed', async () => {
    const ref = createRef<DropboxSignHandle>();
    const { rerender } = await render(<Component {...defaults} ref={ref} url={url} />);
    expect(() => ref.current!.open(next)).toThrow('url prop');
    expect(document.querySelector('iframe')!.src).toContain('first');
    await rerender(<Component ref={ref} url={null} />);
    expect(document.querySelector('iframe')).toBeNull();
    await rerender(<Component {...defaults} ref={ref} />);
    run(() => ref.current!.open(next));
    expect(document.querySelector('iframe')!.src).toContain('second');
    await rerender(<Component {...defaults} ref={ref} url={url.replace('first', 'third')} />);
    expect(document.querySelector('iframe')!.src).toContain('third');
    run(() => ref.current!.close());
    await rerender(<Component {...defaults} ref={ref} url={url.replace('first', 'third')} />);
    expect(document.querySelector('iframe')).toBeNull();
  });
});

test('requires a client ID with a declarative URL on both components', () => {
  // @ts-expect-error A URL cannot start signing without a client ID.
  <DropboxSignInline url={url} />;
  // @ts-expect-error A URL cannot start signing without a client ID.
  <DropboxSignModal url={url} />;
  expectTypeOf<keyof DropboxSignHandle>().toEqualTypeOf<'open' | 'close'>();
});

test('closing a loading modal does not trigger the opener around its portal', async () => {
  const signing = createRef<DropboxSignHandle>();
  const onOpen = vi.fn();
  await render(
    <div onClick={() => signing.current?.open(url)}>
      <button>Review agreement</button>
      <DropboxSignModal {...defaults} ref={signing} onOpen={onOpen} />
    </div>,
  );
  run(() => screen.getByRole('button', { name: 'Review agreement' }).click());
  run(() => screen.getByRole('button', { name: 'Close' }).click());
  expect(onOpen).toHaveBeenCalledTimes(1);
  expect(document.querySelector('iframe')).toBeNull();
});

test('inline exposes the signing handle and container separately', async () => {
  const ref = createRef<DropboxSignHandle>();
  const containerRef = createRef<HTMLDivElement>();
  const { unmount } = await render(
    <DropboxSignInline {...defaults} ref={ref} containerRef={containerRef} />,
  );
  const container = containerRef.current!;
  expect(container).toBeInstanceOf(HTMLDivElement);
  run(() => ref.current!.open(url));
  expect(container.querySelector('iframe')).not.toBeNull();
  run(() => ref.current!.close());
  expect(containerRef.current).toBe(container);
  expect(container.childElementCount).toBe(0);
  await unmount();
  expect(containerRef.current).toBeNull();
  expectTypeOf<NonNullable<Parameters<DropboxSignHandle['open']>[1]>>().not.toHaveProperty(
    'container',
  );
});

test.each(['close', 'replace'])(
  'an onClose listener can open another session during %s',
  async (action) => {
    const ref = createRef<DropboxSignHandle>();
    const onClose = vi
      .fn()
      .mockImplementationOnce(() => ref.current!.open(url.replace('first', 'third')));
    await render(<DropboxSignModal {...defaults} ref={ref} onClose={onClose} />);
    run(() => ref.current!.open(url));
    run(() => (action === 'close' ? ref.current!.close() : ref.current!.open(next)));
    expect(document.querySelectorAll('iframe')).toHaveLength(1);
    expect(document.querySelector('iframe')!.src).toContain('third');
  },
);

test('the iframe is removed even when the close callback throws', async () => {
  const ref = createRef<DropboxSignHandle>();
  await render(
    <DropboxSignModal
      {...defaults}
      ref={ref}
      onClose={() => {
        throw new Error('callback failed');
      }}
    />,
  );
  run(() => ref.current!.open(url));
  run(() => expect(() => ref.current!.close()).toThrow('callback failed'));
  expect(document.querySelector('iframe')).toBeNull();
});

test('releases the session when React unmounts after onOpen throws', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const ref = createRef<DropboxSignHandle>();
  const onClose = vi.fn();
  const { unmount } = await render(
    <DropboxSignModal
      {...defaults}
      ref={ref}
      onClose={onClose}
      onOpen={() => {
        throw new Error('open callback failed');
      }}
    />,
  );
  const preventExpectedError = (event: ErrorEvent) => event.preventDefault();
  window.addEventListener('error', preventExpectedError);
  try {
    expect(() => run(() => ref.current!.open(url))).toThrow('open callback failed');
  } finally {
    window.removeEventListener('error', preventExpectedError);
  }
  await unmount();
  expect(document.querySelector('iframe')).toBeNull();
  expect(onClose).toHaveBeenCalledTimes(1);
});

const Activity = getReactActivity();
test.skipIf(!Activity)(
  'restores the handle on reveal and closes when discarded while hidden',
  async () => {
    const Boundary = Activity!;
    const ref = createRef<DropboxSignHandle>();
    const onClose = vi.fn();
    const page = (mode: 'visible' | 'hidden') => (
      <Boundary mode={mode}>
        <DropboxSignModal {...defaults} ref={ref} onClose={onClose} />
      </Boundary>
    );
    const view = await render(page('visible'));
    run(() => ref.current!.open(url));
    await view.rerender(page('hidden'));
    dispatch(messageTypes.APP_INITIALIZE);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelector('iframe')).not.toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await view.rerender(page('visible'));
    expect(ref.current?.close).toBeTypeOf('function');
    await view.rerender(page('hidden'));
    await view.unmount();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.querySelector('iframe')).toBeNull();
    const beforeUnload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(beforeUnload);
    expect(beforeUnload.defaultPrevented).toBe(false);
  },
);
