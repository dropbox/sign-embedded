import { StrictMode, useRef, useState } from 'react';
import { injectIntoGlobalHook, performReactRefresh, register } from 'react-refresh/runtime';
import { expect, test, vi } from 'vitest';

import { messageTypes } from '../base/messages';
import type { DropboxSignHandle } from './index';

// React DOM registers its renderer when the module loads.
injectIntoGlobalHook(window);
const { DropboxSignInline, DropboxSignModal } = await import('./index');
const utils = await import('./test-utils');
const { act, dispatch, props, render, run, setUpRoot, url } = utils;
setUpRoot();

test.each([false, true])(
  'Fast Refresh keeps the ref-opened session (Strict Mode: %s)',
  async (strict) => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    const onSign = vi.fn();
    const id = 'SigningPage-' + strict;
    function page(label: string) {
      return function SigningPage() {
        const signing = useRef<DropboxSignHandle>(null);
        const [ready, setReady] = useState(false);
        return (
          <>
            <button onClick={() => (ready ? signing.current?.close() : signing.current?.open(url))}>
              {label} {ready ? 'Close' : 'Sign'}
            </button>
            <DropboxSignInline
              ref={signing}
              clientId={props.clientId}
              testMode
              onOpen={onOpen}
              onReady={() => setReady(true)}
              onSign={() => onSign(label)}
              onClose={() => {
                setReady(false);
                onClose();
              }}
            />
          </>
        );
      };
    }
    const Page = page('before');
    register(Page, id);
    const view = await render(
      strict ? (
        <StrictMode>
          <Page />
        </StrictMode>
      ) : (
        <Page />
      ),
    );
    expect(document.querySelector('iframe')).toBeNull();
    run(() => utils.host.querySelector('button')!.click());
    const iframe = document.querySelector('iframe');
    dispatch(messageTypes.APP_INITIALIZE);
    expect(utils.host.textContent).toBe('before Close');

    register(page('after'), id);
    await act(async () => {
      performReactRefresh();
    });
    expect(utils.host.textContent).toBe('after Close');
    expect(document.querySelector('iframe')).toBe(iframe);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    dispatch(messageTypes.USER_SIGN_REQUEST, { signatureId: 'signed' });
    expect(onSign).toHaveBeenCalledExactlyOnceWith('after');
    dispatch(messageTypes.USER_FINISH_REQUEST);
    register(page('finished'), id);
    await act(async () => {
      performReactRefresh();
    });
    expect(utils.host.textContent).toBe('finished Sign');
    expect(document.querySelector('iframe')).toBeNull();
    expect(onOpen).toHaveBeenCalledTimes(1);
    await view.unmount();
    expect(onClose).toHaveBeenCalledTimes(1);
  },
);

test.each([DropboxSignModal, DropboxSignInline])(
  'Fast Refresh preserves the iframe for %s',
  async (Component) => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    const id = Component === DropboxSignModal ? 'Modal' : 'Inline';
    function page(label: string) {
      return function Page() {
        return (
          <>
            <span>{label}</span>
            <Component {...props} onOpen={onOpen} onClose={onClose} />
          </>
        );
      };
    }
    const Page = page('before');
    register(Page, id);
    await render(
      <StrictMode>
        <Page />
      </StrictMode>,
    );
    const iframe = document.querySelector('iframe');
    register(page('after'), id);
    await act(async () => {
      performReactRefresh();
    });
    expect(utils.host.textContent).toBe('after');
    expect(document.querySelector('iframe')).toBe(iframe);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  },
);
