import { screen } from '@testing-library/dom';
import * as React from 'react';
import { StrictMode, Suspense } from 'react';
import { flushSync } from 'react-dom';
import { describe, expect, expectTypeOf, test, vi } from 'vitest';

import { DropboxSign, eventTypes, messageTypes, type EventMap } from '../index';
import { DropboxSignInline, DropboxSignModal, type DropboxSignInlineProps } from './index';
import { act, dispatch, host, props, render, root, setUpRoot, url } from './test-utils';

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
      const expected = vanilla.element!.outerHTML;
      vanilla.close();
      info.mockClear();
      await render(<Component {...options} url={url} />);
      expect(document.querySelector('[data-dropbox-sign-container]')!.outerHTML).toBe(expected);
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

  test('keeps the current iframe and updates handlers when other props change', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const oldSign = vi.fn();
    const newSign = vi.fn();
    const { rerender } = await render(
      <DropboxSignModal {...props} onSign={oldSign} locale="en-US" />,
    );
    const iframe = document.querySelector('iframe');
    await rerender(
      <DropboxSignModal
        {...props}
        onSign={newSign}
        locale="pl-PL"
        clientId="next-client"
        whiteLabeling={{ primary_button_color: '#123456' }}
      />,
    );
    expect(document.querySelector('iframe')).toBe(iframe);
    dispatch(messageTypes.USER_SIGN_REQUEST, { signatureId: 'signature' });
    expect(oldSign).not.toHaveBeenCalled();
    expect(newSign).toHaveBeenCalledExactlyOnceWith({ signatureId: 'signature' });
    await rerender(<DropboxSignModal {...props} />);
    dispatch(messageTypes.USER_SIGN_REQUEST, { signatureId: 'signature' });
    expect(newSign).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('ignored changes to clientId, locale, whiteLabeling'),
    );
  });

  test('does not warn when only callbacks or equal option objects change', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const whiteLabeling = () => ({ primary_button_color: '#123456' });
    const { rerender } = await render(
      <DropboxSignModal {...props} whiteLabeling={whiteLabeling()} onSign={vi.fn()} />,
    );
    await rerender(
      <DropboxSignModal {...props} whiteLabeling={whiteLabeling()} onSign={vi.fn()} />,
    );
    expect(warn).not.toHaveBeenCalled();
  });

  test('does not warn about option changes after the session closes', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { rerender } = await render(<DropboxSignModal {...props} />);
    dispatch(messageTypes.USER_FINISH_REQUEST);
    await rerender(<DropboxSignModal {...props} locale="pl-PL" />);
    expect(warn).not.toHaveBeenCalled();
  });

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
      const open = vi.spyOn(DropboxSign.prototype, 'open');
      const onOpen = vi.fn();
      const onClose = vi.fn();
      await render(
        <StrictMode>
          <Component {...props} onOpen={onOpen} onClose={onClose} />
        </StrictMode>,
      );
      expect(open).toHaveBeenCalledTimes(1);
      expect(onOpen).toHaveBeenCalledTimes(1);
      expect(onClose).not.toHaveBeenCalled();
      expect(document.querySelectorAll('iframe')).toHaveLength(1);
    },
  );

  test('does not open if unmounted before the deferred setup', async () => {
    const open = vi.spyOn(DropboxSign.prototype, 'open');
    await act(async () => {
      flushSync(() => root.render(<DropboxSignModal {...props} />));
      root.unmount();
    });
    expect(open).not.toHaveBeenCalled();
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

  const { Activity } = React as typeof React & {
    Activity?: React.ComponentType<{ mode: 'hidden' | 'visible'; children?: React.ReactNode }>;
  };
  test.skipIf(!Activity)('does not reopen a used URL when an Activity is revealed', async () => {
    const ActivityBoundary = Activity!;
    const open = vi.spyOn(DropboxSign.prototype, 'open');
    const view = await render(
      <ActivityBoundary mode="visible">
        <DropboxSignModal {...props} />
      </ActivityBoundary>,
    );
    expect(document.querySelector('iframe')).not.toBeNull();
    await view.rerender(
      <ActivityBoundary mode="hidden">
        <DropboxSignModal {...props} />
      </ActivityBoundary>,
    );
    expect(document.querySelector('iframe')).toBeNull();
    await view.rerender(
      <ActivityBoundary mode="visible">
        <DropboxSignModal {...props} />
      </ActivityBoundary>,
    );
    expect(document.querySelector('iframe')).toBeNull();
    expect(open).toHaveBeenCalledTimes(1);
  });

  test('forwards container attributes and a ref to the inline container', async () => {
    const ref = React.createRef<HTMLDivElement>();
    await render(
      <DropboxSignInline
        {...props}
        ref={ref}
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

  test.each(Object.values(eventTypes))(
    'forwards the %s event without changing arguments',
    async (event) => {
      const open = vi.spyOn(DropboxSign.prototype, 'open');
      const callback = vi.fn();
      const name = `on${event[0]!.toUpperCase()}${event.slice(1)}`;
      await render(<DropboxSignModal {...props} {...{ [name]: callback }} />);
      callback.mockClear();
      const client = open.mock.instances[0]! as DropboxSign<string>;
      const args = ['cancel', 'close', 'finish', 'ready'].includes(event)
        ? []
        : [{ example: event }];
      // Deliberately use a sentinel payload: the wrapper must not normalize core event arguments.
      client.emit(event, ...(args as EventMap[typeof event]));
      expect(callback).toHaveBeenCalledExactlyOnceWith(...args);
    },
  );
});
