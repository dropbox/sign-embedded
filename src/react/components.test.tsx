import { screen } from '@testing-library/dom';
import * as React from 'react';
import { StrictMode, Suspense } from 'react';
import { describe, expect, expectTypeOf, test, vi } from 'vitest';

import { DropboxSign, messageTypes } from '../index';
import { DropboxSignInline, DropboxSignModal, type DropboxSignInlineProps } from './index';
import { getReactActivity } from './test-activity';
import { act, dispatch, host, props, render, setUpRoot, url } from './test-utils';

setUpRoot();

describe('React components', () => {
  test('mounts the default modal and closes it on unmount', async () => {
    const onClose = vi.fn();
    const { unmount } = await render(
      <DropboxSignModal {...props} onClose={onClose} dialogLabel="Review agreement" />,
    );
    expect(host.childElementCount).toBe(0);
    expect(screen.getByRole('dialog', { name: 'Review agreement' })).toBeInstanceOf(HTMLElement);
    await unmount();
    expect(document.querySelector('iframe')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('renders inline inside a styled React-owned container', async () => {
    await render(
      <DropboxSignInline
        {...props}
        className="signing-area"
        style={{ height: 600 }}
        iframeTitle="Review agreement"
      />,
    );
    const container = host.querySelector<HTMLDivElement>('.signing-area')!;
    expect(container.style.height).toBe('600px');
    expect(screen.getByTitle('Review agreement')).toBe(container.querySelector('iframe'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test.each([DropboxSignModal, DropboxSignInline])(
    'preserves vanilla option behavior: %s',
    async (Component) => {
      const info = vi.spyOn(console, 'info').mockImplementation(() => {});
      const options = {
        clientId: 'custom-client',
        locale: 'pl-PL' as const,
        redirectTo: 'https://example.com/done',
        iframeTitle: 'Custom title',
        dialogLabel: 'Custom dialog',
        closeButtonLabel: 'Dismiss',
        allowCancel: false,
        debug: true,
        testMode: true,
        skipDomainVerification: false,
        timeout: 10_000,
        allowViewportOverride: false,
        whiteLabeling: { primary_button_color: '#123456' },
        logLevel: 'info' as const,
      };
      const inline = Component === DropboxSignInline;
      const vanilla = new DropboxSign({ ...options, container: inline ? host : undefined });
      vanilla.open(url);
      const expected = vanilla.element!.cloneNode(true);
      vanilla.close();
      info.mockClear();
      await render(<Component {...options} url={url} />);
      expect(document.querySelector('[data-dropbox-sign-container]')!.isEqualNode(expected)).toBe(
        true,
      );
      expect(info).toHaveBeenCalled();
    },
  );

  test('reports invalid configuration through a React error boundary and recovers on a new URL', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    class Boundary extends React.Component<
      { resetKey: string; children?: React.ReactNode },
      { failedKey: string | null }
    > {
      state = { failedKey: null as string | null };
      static getDerivedStateFromError() {
        return { failedKey: 'failed' };
      }
      render() {
        return this.state.failedKey === 'failed' && this.props.resetKey === 'bad' ? (
          <p>Unable to open signing</p>
        ) : (
          this.props.children
        );
      }
    }
    const onError = vi.fn();
    const preventExpectedError = (event: ErrorEvent) => event.preventDefault();
    window.addEventListener('error', preventExpectedError);
    try {
      const { rerender } = await render(
        <Boundary resetKey="bad">
          <DropboxSignModal {...props} url="http://example.com" onError={onError} />
        </Boundary>,
      );
      expect(host.textContent).toBe('Unable to open signing');
      expect(document.querySelector('iframe')).toBeNull();
      expect(onError).not.toHaveBeenCalled();

      await rerender(
        <Boundary resetKey="good">
          <DropboxSignModal {...props} url={url} onError={onError} />
        </Boundary>,
      );
      expect(document.querySelector('iframe')!.src).toContain('first');
    } finally {
      window.removeEventListener('error', preventExpectedError);
    }
  });

  test.each([DropboxSignModal, DropboxSignInline])(
    'uses new callbacks immediately and new options on the next session: %s',
    async (Component) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const oldSign = vi.fn();
      const newSign = vi.fn();
      const { rerender } = await render(
        <Component {...props} onSign={oldSign} iframeTitle="First document" locale="en-US" />,
      );
      const iframe = document.querySelector('iframe')!;
      const src = iframe.src;
      const updated = { ...props, iframeTitle: 'Next document', locale: 'pl-PL' as const };
      await rerender(<Component {...updated} onSign={newSign} />);
      expect(document.querySelector('iframe')).toBe(iframe);
      expect(iframe.src).toBe(src);
      expect(iframe.title).toBe('First document');
      expect(warn).not.toHaveBeenCalled();
      dispatch(messageTypes.USER_SIGN_REQUEST, { signatureId: 'signature' });
      expect(oldSign).not.toHaveBeenCalled();
      expect(newSign).toHaveBeenCalledExactlyOnceWith({ signatureId: 'signature' });

      await rerender(<Component {...updated} />);
      dispatch(messageTypes.USER_SIGN_REQUEST, { signatureId: 'signature' });
      expect(newSign).toHaveBeenCalledTimes(1);

      await rerender(<Component {...updated} url={url.replace('first', 'second')} />);
      const next = document.querySelector('iframe')!;
      expect(next.title).toBe('Next document');
      expect(next.src).toContain('pl-PL');
    },
  );

  test('replaces the session only when URL changes and applies current options', async () => {
    const onClose = vi.fn();
    const onOpen = vi.fn();
    const { rerender } = await render(
      <DropboxSignModal {...props} onClose={onClose} onOpen={onOpen} />,
    );
    const first = document.querySelector('iframe');
    await rerender(
      <DropboxSignModal
        {...props}
        url={url.replace('first', 'second')}
        clientId="second-client"
        iframeTitle="Second session"
        allowCancel={false}
        locale="pl-PL"
        onClose={onClose}
        onOpen={onOpen}
      />,
    );
    const second = document.querySelector('iframe')!;
    expect(second).not.toBe(first);
    expect(second.title).toBe('Second session');
    expect(second.src).toContain('second-client');
    expect(second.src).toContain('pl-PL');
    expect(screen.queryByRole('button')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  test.each([DropboxSignModal, DropboxSignInline])(
    'opens once in Strict Mode: %s',
    async (Component) => {
      const onOpen = vi.fn();
      const onClose = vi.fn();
      await render(
        <StrictMode>
          <Component {...props} onOpen={onOpen} onClose={onClose} />
        </StrictMode>,
      );
      expect(onOpen).toHaveBeenCalledTimes(1);
      expect(onClose).not.toHaveBeenCalled();
      expect(document.querySelectorAll('iframe')).toHaveLength(1);
    },
  );

  test('keeps an inline session in a detached Strict Mode root until unmount', async () => {
    host.remove();
    const onClose = vi.fn();
    const view = await render(
      <StrictMode>
        <DropboxSignInline {...props} onClose={onClose} />
      </StrictMode>,
    );
    expect(host.querySelector('iframe')).not.toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await view.unmount();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('removes browser listeners and restores the viewport after initialization', async () => {
    const viewport = document.createElement('meta');
    viewport.name = 'viewport';
    viewport.content = 'width=device-width';
    document.head.append(viewport);
    try {
      const onReady = vi.fn();
      const onMessage = vi.fn();
      const { unmount } = await render(
        <DropboxSignModal
          {...props}
          allowViewportOverride
          onReady={onReady}
          onMessage={onMessage}
        />,
      );
      const iframe = document.querySelector('iframe')!;
      const source = iframe.contentWindow;
      dispatch(messageTypes.APP_INITIALIZE);
      expect(onReady).toHaveBeenCalledTimes(1);
      expect(viewport.content).toContain('maximum-scale=1');
      const before = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(before);
      expect(before.defaultPrevented).toBe(true);
      await unmount();
      expect(viewport.content).toBe('width=device-width');
      const after = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(after);
      expect(after.defaultPrevented).toBe(false);
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: 'https://app.hellosign.com',
          source,
          data: { type: messageTypes.APP_INITIALIZE },
        }),
      );
      expect(onMessage).toHaveBeenCalledTimes(1);
    } finally {
      viewport.remove();
    }
  });

  const Activity = getReactActivity();
  test.skipIf(!Activity)('cleans up a hidden iframe without a global ShadowRoot', async () => {
    const Boundary = Activity!;
    const onClose = vi.fn();
    const page = (mode: 'visible' | 'hidden') => (
      <Boundary mode={mode}>
        <DropboxSignInline {...props} onClose={onClose} />
      </Boundary>
    );
    const view = await render(page('visible'));
    vi.stubGlobal('ShadowRoot', undefined);
    try {
      await view.rerender(page('hidden'));
      expect(onClose).not.toHaveBeenCalled();
      await view.unmount();
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test.skipIf(!Activity).each([DropboxSignModal, DropboxSignInline])(
    'clearing a hidden URL releases the frame, viewport and unload prompt: %s',
    async (Component) => {
      const Boundary = Activity!;
      const viewport = document.createElement('meta');
      viewport.name = 'viewport';
      viewport.content = 'width=device-width';
      document.head.append(viewport);
      const onClose = vi.fn();
      const page = (mode: 'visible' | 'hidden', currentUrl?: string) => (
        <Boundary mode={mode}>
          <Component {...props} url={currentUrl} onClose={onClose} allowViewportOverride />
        </Boundary>
      );
      try {
        const view = await render(page('visible', url));
        dispatch(messageTypes.APP_INITIALIZE);
        expect(viewport.content).toContain('maximum-scale=1');
        await view.rerender(page('hidden', url));
        expect(viewport.content).toBe('width=device-width');
        expect(onClose).not.toHaveBeenCalled();
        await view.rerender(page('visible', url));
        expect(viewport.content).toContain('maximum-scale=1');
        await view.rerender(page('hidden', url));
        await view.rerender(page('hidden'));
        expect(document.querySelector('iframe')).toBeNull();
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(true);
        await view.rerender(page('visible'));
        expect(document.querySelector('iframe')).toBeNull();
      } finally {
        viewport.remove();
      }
    },
  );

  test.skipIf(!Activity)(
    'only loads the latest URL when a hidden Activity is revealed',
    async () => {
      const Boundary = Activity!;
      const onOpen = vi.fn();
      const onClose = vi.fn();
      const page = (mode: 'visible' | 'hidden', signUrl: string) => (
        <Boundary mode={mode}>
          <DropboxSignInline {...props} url={signUrl} onOpen={onOpen} onClose={onClose} />
        </Boundary>
      );
      const view = await render(page('hidden', url));
      expect(onOpen).not.toHaveBeenCalled();
      await view.rerender(page('visible', url));
      const first = document.querySelector('iframe')!;
      const next = url.replace('first', 'second');
      await view.rerender(page('hidden', url));
      await view.rerender(page('hidden', next));
      expect(first.isConnected).toBe(false);
      expect(document.querySelector('iframe')).toBeNull();
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onOpen).toHaveBeenCalledTimes(1);
      await view.rerender(page('visible', next));
      expect(document.querySelector('iframe')!.src).toContain('second');
      expect(onOpen).toHaveBeenCalledTimes(2);
      expect(onClose).toHaveBeenCalledTimes(1);
    },
  );

  test.skipIf(!Activity).each([undefined, url])(
    'recognizes a new request for the same edit URL after a hidden change to %s',
    async (intermediateUrl) => {
      const Boundary = Activity!;
      const editUrl = 'https://app.hellosign.com/editor/embeddedTemplate?token=edit';
      const onOpen = vi.fn();
      const page = (mode: 'visible' | 'hidden', currentUrl?: string) => (
        <Boundary mode={mode}>
          <DropboxSignInline {...props} url={currentUrl} onOpen={onOpen} />
        </Boundary>
      );

      const view = await render(page('visible', editUrl));
      const first = document.querySelector('iframe')!;
      await view.rerender(page('hidden', intermediateUrl));
      expect(first.isConnected).toBe(false);
      expect(onOpen).toHaveBeenCalledTimes(1);

      await view.rerender(page('visible', editUrl));
      expect(document.querySelector('iframe')!.src).toContain('token=edit');
      expect(onOpen).toHaveBeenCalledTimes(2);
    },
  );

  test.skipIf(!Activity)(
    'keeps the last visible callbacks while hidden and updates them on reveal',
    async () => {
      const Boundary = Activity!;
      const first = vi.fn();
      const next = vi.fn();
      const page = (mode: 'visible' | 'hidden', onMessage: () => void) => (
        <Boundary mode={mode}>
          <DropboxSignInline {...props} onMessage={onMessage} />
        </Boundary>
      );
      const view = await render(page('visible', first));
      await view.rerender(page('hidden', next));
      dispatch(messageTypes.APP_INITIALIZE);
      expect(first).toHaveBeenCalledTimes(1);
      expect(next).not.toHaveBeenCalled();
      await view.rerender(page('visible', next));
      dispatch(messageTypes.USER_SIGN_REQUEST, { signatureId: 'signature' });
      expect(first).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledTimes(1);
    },
  );

  test.skipIf(!Activity)(
    'handles initialization and completion while Activity is hidden',
    async () => {
      const Boundary = Activity!;
      const onOpen = vi.fn();
      const onReady = vi.fn();
      const onFinish = vi.fn();
      const onClose = vi.fn();
      const page = (mode: 'visible' | 'hidden') => (
        <Boundary mode={mode}>
          <DropboxSignInline
            {...props}
            onOpen={onOpen}
            onReady={onReady}
            onFinish={onFinish}
            onClose={onClose}
          />
        </Boundary>
      );
      const view = await render(page('visible'));
      await view.rerender(page('hidden'));
      dispatch(messageTypes.APP_INITIALIZE);
      expect(onReady).toHaveBeenCalledTimes(1);
      dispatch(messageTypes.USER_FINISH_REQUEST);
      expect(onFinish).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
      await act(async () => {});
      expect(document.querySelector('iframe')).toBeNull();
      await view.rerender(page('visible'));
      expect(document.querySelector('iframe')).toBeNull();
      expect(onOpen).toHaveBeenCalledTimes(1);
    },
  );

  test('shares the viewport override with a concurrent vanilla session', async () => {
    const viewport = document.createElement('meta');
    viewport.name = 'viewport';
    viewport.content = 'width=device-width';
    document.head.append(viewport);
    const vanilla = new DropboxSign({ clientId: props.clientId, allowViewportOverride: true });
    try {
      vanilla.open(url);
      const view = await render(
        <DropboxSignInline {...props} url={url.replace('first', 'second')} allowViewportOverride />,
      );
      vanilla.close();
      expect(viewport.content).toContain('maximum-scale=1');
      await view.unmount();
      expect(viewport.content).toBe('width=device-width');
    } finally {
      vanilla.close();
      viewport.remove();
    }
  });

  test('forwards container attributes and containerRef to the inline container', async () => {
    const ref = React.createRef<HTMLDivElement>();
    await render(
      <DropboxSignInline
        {...props}
        containerRef={ref}
        containerProps={{ id: 'signing', 'aria-busy': true, 'data-testid': 'signing-area' }}
      />,
    );
    const container = screen.getByTestId('signing-area');
    expect(ref.current).toBe(container);
    expect(container.id).toBe('signing');
    expect(container.getAttribute('aria-busy')).toBe('true');
    expect(container.querySelector('iframe')).not.toBeNull();
  });

  test('rejects modal-only options on the inline component', () => {
    expectTypeOf<DropboxSignInlineProps>().not.toHaveProperty('dialogLabel');
    expectTypeOf<DropboxSignInlineProps>().not.toHaveProperty('closeButtonLabel');
  });

  test('keeps the session while a Suspense boundary shows its fallback', async () => {
    let suspended: Promise<void> | null = null;
    let resolve = () => {};
    function Sibling() {
      if (suspended) throw suspended;
      return null;
    }
    const onClose = vi.fn();
    const tree = () => (
      <Suspense fallback={<p>Loading</p>}>
        <DropboxSignInline {...props} onClose={onClose} />
        <Sibling />
      </Suspense>
    );
    const { rerender } = await render(tree());
    const iframe = document.querySelector('iframe');
    expect(iframe).not.toBeNull();
    suspended = new Promise<void>((done) => {
      resolve = () => {
        suspended = null;
        done();
      };
    });
    await rerender(tree());
    expect(host.textContent).toBe('Loading');
    await act(async () => resolve());
    expect(host.textContent).toBe('');
    expect(document.querySelector('iframe')).toBe(iframe);
    expect(onClose).not.toHaveBeenCalled();
  });

  test.each([false, true])(
    'opens after a Suspense fallback interrupts the initial mount (Strict Mode: %s)',
    async (strict) => {
      let triggered = false;
      let suspended: Promise<void> | null = null;
      let resolve = () => {};
      const onOpen = vi.fn();
      const onClose = vi.fn();

      function Sibling({ onMount }: { onMount: () => void }) {
        if (suspended) throw suspended;
        React.useLayoutEffect(() => {
          onMount();
        }, [onMount]);
        return null;
      }

      function App() {
        const [, setTick] = React.useState(0);
        const onMount = React.useCallback(() => {
          if (triggered) return;
          triggered = true;
          suspended = new Promise<void>((done) => {
            resolve = () => {
              suspended = null;
              done();
            };
          });
          setTick((tick) => tick + 1);
        }, []);

        return (
          <Suspense fallback={<p>Loading</p>}>
            <DropboxSignInline {...props} onOpen={onOpen} onClose={onClose} />
            <Sibling onMount={onMount} />
          </Suspense>
        );
      }

      await render(
        strict ? (
          <StrictMode>
            <App />
          </StrictMode>
        ) : (
          <App />
        ),
      );
      expect(host.textContent).toBe('Loading');
      // React 17 keeps layout effects mounted during a Suspense fallback.
      expect(onOpen).toHaveBeenCalledTimes(React.version.startsWith('17.') ? 1 : 0);

      await act(async () => resolve());
      expect(document.querySelectorAll('iframe')).toHaveLength(1);
      expect(onOpen).toHaveBeenCalledTimes(1);
      expect(onClose).not.toHaveBeenCalled();
    },
  );

  test('does not reopen a completed flow during a parent render', async () => {
    const onFinish = vi.fn();
    const onClose = vi.fn();
    const { rerender } = await render(
      <DropboxSignModal {...props} onFinish={onFinish} onClose={onClose} />,
    );
    dispatch(messageTypes.USER_FINISH_REQUEST);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    await rerender(<DropboxSignModal {...props} onFinish={onFinish} onClose={onClose} />);
    expect(document.querySelector('iframe')).toBeNull();
  });

  test.each([
    ['onCreateTemplate', messageTypes.USER_CREATE_TEMPLATE],
    ['onDecline', messageTypes.USER_DECLINE_REQUEST],
    ['onError', messageTypes.APP_ERROR],
    ['onReassign', messageTypes.USER_REASSIGN_REQUEST],
    ['onSend', messageTypes.USER_SEND_REQUEST],
    ['onSign', messageTypes.USER_SIGN_REQUEST],
  ] as const)('forwards the original payload to %s', async (name, type) => {
    const callback = vi.fn();
    const onMessage = vi.fn();
    const payload = { example: type };
    await render(<DropboxSignModal {...props} {...{ [name]: callback }} onMessage={onMessage} />);
    dispatch(type, payload);
    expect(callback).toHaveBeenCalledExactlyOnceWith(payload);
    expect(onMessage).toHaveBeenCalledExactlyOnceWith({ type, payload });
  });

  test.each([
    ['onCancel', messageTypes.USER_CANCEL_REQUEST],
    ['onFinish', messageTypes.USER_FINISH_REQUEST],
  ] as const)('forwards %s and closes without extra arguments', async (name, type) => {
    const callback = vi.fn();
    const onOpen = vi.fn();
    const onReady = vi.fn();
    const onClose = vi.fn();
    await render(
      <DropboxSignModal
        {...props}
        {...{ [name]: callback }}
        onOpen={onOpen}
        onReady={onReady}
        onClose={onClose}
      />,
    );
    expect(onOpen).toHaveBeenCalledExactlyOnceWith({ url: document.querySelector('iframe')!.src });
    dispatch(messageTypes.APP_INITIALIZE);
    expect(onReady).toHaveBeenCalledExactlyOnceWith();
    dispatch(type);
    expect(callback).toHaveBeenCalledExactlyOnceWith();
    expect(onClose).toHaveBeenCalledExactlyOnceWith();
    expect(document.querySelector('iframe')).toBeNull();
  });
});
