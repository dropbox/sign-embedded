import { screen } from '@testing-library/dom';
import * as React from 'react';
import { StrictMode } from 'react';
import { describe, expect, expectTypeOf, test, vi } from 'vitest';

import { messageTypes } from '../base/messages';
import { useDropboxSign, type DropboxSignControls, type UseDropboxSignOptions } from './index';
import { act, dispatch, host, props, render, renderHook, run, setUpRoot, url } from './test-utils';

setUpRoot();

describe('useDropboxSign', () => {
  test('opens synchronously on demand and closes idempotently', async () => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    const { result } = await renderHook(() => useDropboxSign({ ...props, onOpen, onClose }));
    expect(document.querySelector('iframe')).toBeNull();
    run(() => result.current.open(url));
    expect(screen.getByRole('dialog')).toBeInstanceOf(HTMLElement);
    expect(onOpen).toHaveBeenCalledTimes(1);
    run(() => result.current.close());
    run(() => result.current.close());
    expect(document.querySelector('iframe')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
    run(() => result.current.open(url.replace('first', 'second')));
    expect(document.querySelector('iframe')!.src).toContain('second');
  });

  test('keeps controls stable and uses current callbacks without reloading', async () => {
    const oldSign = vi.fn();
    const newSign = vi.fn();
    const { result, rerender } = await renderHook(
      (options: UseDropboxSignOptions & { clientId: string }) => useDropboxSign(options),
      { initialProps: { ...props, onSign: oldSign } },
    );
    const initial = result.current;
    run(() => result.current.open(url));
    const iframe = document.querySelector('iframe');
    await rerender({ ...props, onSign: newSign, iframeTitle: 'Next session' });
    expect(result.current.open).toBe(initial.open);
    expect(result.current.close).toBe(initial.close);
    expect(document.querySelector('iframe')).toBe(iframe);
    dispatch(messageTypes.USER_SIGN_REQUEST, { signatureId: 'signed' });
    expect(oldSign).not.toHaveBeenCalled();
    expect(newSign).toHaveBeenCalledExactlyOnceWith({ signatureId: 'signed' });
    run(() => result.current.open(url.replace('first', 'second')));
    expect(document.querySelector('iframe')!.title).toBe('Next session');
  });

  test('reports whether a session is open and ready', async () => {
    const { result } = await renderHook(() => useDropboxSign(props));
    expect(result.current.isOpen).toBe(false);
    expect(result.current.isReady).toBe(false);
    run(() => result.current.open(url));
    expect(result.current.isOpen).toBe(true);
    expect(result.current.isReady).toBe(false);
    dispatch(messageTypes.APP_INITIALIZE);
    expect(result.current.isReady).toBe(true);
    run(() => result.current.close());
    expect(result.current.isOpen).toBe(false);
    expect(result.current.isReady).toBe(false);
    run(() => result.current.open(url.replace('first', 'second')));
    dispatch(messageTypes.APP_INITIALIZE);
    expect(result.current.isReady).toBe(true);
    dispatch(messageTypes.USER_FINISH_REQUEST);
    expect(result.current.isOpen).toBe(false);
    expect(result.current.isReady).toBe(false);
  });

  const wrap = (strict: boolean, element: React.ReactElement) =>
    strict ? <StrictMode>{element}</StrictMode> : element;

  test.each([false, true])(
    'opens once from a child layout effect during the first mount (Strict Mode: %s)',
    async (strict) => {
      const onOpen = vi.fn();
      function Child({ open }: { open: (url: string) => void }) {
        React.useLayoutEffect(() => open(url), [open]);
        return null;
      }
      function Parent() {
        const { open, isOpen } = useDropboxSign({ ...props, onOpen });
        return (
          <p>
            {String(isOpen)}
            <Child open={open} />
          </p>
        );
      }
      await render(wrap(strict, <Parent />));
      expect(document.querySelectorAll('iframe')).toHaveLength(1);
      expect(onOpen).toHaveBeenCalledTimes(1);
      expect(host.textContent).toBe('true');
    },
  );

  test.each([false, true])(
    "opens once from the owner's effect (Strict Mode: %s)",
    async (strict) => {
      const onOpen = vi.fn();
      const onClose = vi.fn();
      function Owner() {
        const { open, isOpen } = useDropboxSign({ ...props, onOpen, onClose });
        React.useEffect(() => open(url), [open]);
        return <p>{String(isOpen)}</p>;
      }
      await render(wrap(strict, <Owner />));
      expect(document.querySelectorAll('iframe')).toHaveLength(1);
      expect(onOpen).toHaveBeenCalledTimes(1);
      expect(onClose).not.toHaveBeenCalled();
      expect(host.textContent).toBe('true');
    },
  );

  test('keeps isOpen current when a close callback opens another session', async () => {
    const next = url.replace('first', 'second');
    let reopen = true;
    const { result } = await renderHook(() =>
      useDropboxSign({
        ...props,
        onClose: () => {
          if (reopen) result.current.open(next);
          reopen = false;
        },
      }),
    );
    run(() => result.current.open(url));
    run(() => result.current.close());
    expect(document.querySelector('iframe')!.src).toContain('second');
    expect(result.current.isOpen).toBe(true);
  });

  test('keeps isOpen current when a callback throws', async () => {
    const { result } = await renderHook(() =>
      useDropboxSign({
        ...props,
        onClose: () => {
          throw new Error('callback failed');
        },
      }),
    );
    run(() => result.current.open(url));
    expect(() => run(() => result.current.close())).toThrow('callback failed');
    // act does not flush updates from a callback that threw.
    await act(async () => {});
    expect(result.current.isOpen).toBe(false);
  });

  test('accepts an inline container only per session', () => {
    // @ts-expect-error Pass the container to open() so it is read after mount.
    expectTypeOf(useDropboxSign).toBeCallableWith({ container: document.body });
  });

  test('supports an inline container and per-session overrides without replacing defaults', async () => {
    const { result } = await renderHook(() =>
      useDropboxSign({ ...props, iframeTitle: 'Default title', skipDomainVerification: true }),
    );
    const container = document.createElement('section');
    host.append(container);
    run(() =>
      result.current.open(url, {
        container,
        clientId: 'session-client',
        iframeTitle: 'Session title',
        testMode: false,
      }),
    );
    const iframe = container.querySelector('iframe')!;
    expect(iframe.title).toBe('Session title');
    expect(iframe.src).toContain('session-client');
    expect(screen.queryByRole('dialog')).toBeNull();
    run(() => result.current.close());
    expect(container.childElementCount).toBe(0);
    run(() => result.current.open(url.replace('first', 'second')));
    expect(document.querySelector('iframe')!.title).toBe('Default title');
    expect(document.querySelector('iframe')!.src).toContain('client-id');
    expect(screen.getByRole('dialog')).toBeInstanceOf(HTMLElement);
  });

  test('closes on unmount and rejects stale open calls', async () => {
    const onClose = vi.fn();
    const { result, unmount } = await renderHook(() => useDropboxSign({ ...props, onClose }));
    run(() => result.current.open(url));
    await unmount();
    expect(document.querySelector('iframe')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(() => result.current.open(url)).toThrow('after unmount');
    expect(() => result.current.close()).not.toThrow();
  });

  test('allows supplying the client ID only at open time', async () => {
    const { result } = await renderHook(() => {
      const current = useDropboxSign();
      // @ts-expect-error A client ID must be supplied when there is no default.
      expectTypeOf(current).toHaveProperty('open').toBeCallableWith(url);
      return current;
    });
    run(() => result.current.open(url, { clientId: 'open-client' }));
    expect(document.querySelector('iframe')!.src).toContain('open-client');
  });

  test('throws configuration errors directly to the imperative caller', async () => {
    const onError = vi.fn();
    const { result } = await renderHook(() => useDropboxSign({ ...props, onError }));
    expect(() => result.current.open('http://example.com')).toThrow('HTTPS');
    expect(onError).not.toHaveBeenCalled();
    run(() => result.current.open(url));
    expect(document.querySelector('iframe')).not.toBeNull();
  });

  test('does not open automatically in Strict Mode', async () => {
    const onOpen = vi.fn();
    const { result } = await renderHook(() => useDropboxSign({ ...props, onOpen }), {
      wrapper: StrictMode,
    });
    expect(onOpen).not.toHaveBeenCalled();
    run(() => result.current.open(url));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll('iframe')).toHaveLength(1);
  });

  const { Activity } = React as typeof React & {
    Activity?: React.ComponentType<{ mode: 'hidden' | 'visible'; children?: React.ReactNode }>;
  };
  test.skipIf(!Activity)(
    'allows opening again after an Activity is hidden and revealed',
    async () => {
      const ActivityBoundary = Activity!;
      let controls!: DropboxSignControls<string>;
      function Consumer() {
        const current = useDropboxSign(props);
        React.useLayoutEffect(() => {
          controls = current;
        });
        return null;
      }
      const view = await render(
        <ActivityBoundary mode="visible">
          <Consumer />
        </ActivityBoundary>,
      );
      run(() => controls.open(url));
      expect(controls.isOpen).toBe(true);
      await view.rerender(
        <ActivityBoundary mode="hidden">
          <Consumer />
        </ActivityBoundary>,
      );
      expect(document.querySelector('iframe')).toBeNull();
      await view.rerender(
        <ActivityBoundary mode="visible">
          <Consumer />
        </ActivityBoundary>,
      );
      expect(controls.isOpen).toBe(false);
      run(() => controls.open(url.replace('first', 'second')));
      expect(controls.isOpen).toBe(true);
      expect(document.querySelector('iframe')!.src).toContain('second');
    },
  );
});
