import {
  DropboxSignInline,
  DropboxSignModal,
  type DropboxSignHandle,
} from '@dropbox/sign-embedded/react';
import * as React from 'react';
import { StrictMode, useRef, useState } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';

import { getReactActivity } from './test-activity';
import { createTestRoot, type TestRoot } from './test-root';

let host: HTMLDivElement;
let root: TestRoot;
const defaults = { clientId: 'browser-client', testMode: true };
const signUrl = () =>
  window.location.origin + '/__test__/embeddedSign?token=' + crypto.randomUUID();
const button = (name: string) => page.getByRole('button', { name, exact: true });
const hits = async (url: string) => {
  const response = await fetch('/__test__/hits' + new URL(url).search);
  return ((await response.json()) as { hits: number }).hits;
};

beforeEach(async () => {
  host = document.createElement('div');
  document.body.append(host);
  root = await createTestRoot(host);
});

afterEach(async () => {
  root.unmount();
  await Promise.resolve();
  host.remove();
  expect(document.querySelector('iframe')).toBeNull();
});

test.each([false, true])(
  'opens and closes inline signing from buttons (Strict Mode: %s)',
  async (strict) => {
    const url = signUrl();
    const onClose = vi.fn();
    function SigningPage() {
      const signing = useRef<DropboxSignHandle>(null);
      const [ready, setReady] = useState(false);
      return (
        <>
          <button onClick={() => signing.current?.open(url)}>Sign</button>
          <button disabled={!ready} onClick={() => signing.current?.close()}>
            Close signing
          </button>
          <DropboxSignInline
            {...defaults}
            ref={signing}
            style={{ height: 400 }}
            onReady={() => setReady(true)}
            onClose={() => {
              setReady(false);
              onClose();
            }}
          />
        </>
      );
    }
    root.render(
      strict ? (
        <StrictMode>
          <SigningPage />
        </StrictMode>
      ) : (
        <SigningPage />
      ),
    );
    await expect.element(button('Sign')).toBeVisible();
    expect(document.querySelector('iframe')).toBeNull();
    await button('Sign').click();
    await expect.element(button('Close signing')).toBeEnabled();
    const iframe = host.querySelector('iframe')!;
    await button('Sign').click();
    expect(host.querySelector('iframe')).toBe(iframe);
    expect(await hits(url)).toBe(1);
    await button('Close signing').click();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.querySelector('iframe')).toBeNull();
  },
);

test('opens a modal from parent state and closes it with the dialog button', async () => {
  const url = signUrl();
  const events: string[] = [];
  function SigningPage() {
    const [show, setShow] = useState(false);
    return show ? (
      <DropboxSignModal
        {...defaults}
        url={url}
        onOpen={() => events.push('open')}
        onReady={() => events.push('ready')}
        onCancel={() => events.push('cancel')}
        onClose={() => {
          events.push('close');
          setShow(false);
        }}
      />
    ) : (
      <button onClick={() => setShow(true)}>Review agreement</button>
    );
  }
  root.render(
    <StrictMode>
      <SigningPage />
    </StrictMode>,
  );
  await button('Review agreement').click();
  await vi.waitFor(() => expect(events).toEqual(['open', 'ready']));
  await button('Close').click();
  await expect.element(button('Review agreement')).toBeVisible();
  expect(events).toEqual(['open', 'ready', 'cancel', 'close']);
  expect(document.querySelector('iframe')).toBeNull();
  expect(await hits(url)).toBe(1);
});

test.each([false, true])(
  'switches documents without overlapping inline sessions (keyed: %s)',
  async (keyed) => {
    const urls = [signUrl(), signUrl()];
    const events: string[] = [];
    function SigningPage() {
      const [currentUrl, setUrl] = useState<string | undefined>(urls[0]);
      const index = urls.indexOf(currentUrl ?? '');
      return (
        <>
          <button onClick={() => setUrl(urls[1])}>Next document</button>
          <DropboxSignInline
            key={keyed ? index : undefined}
            {...defaults}
            url={currentUrl}
            onOpen={() => events.push('open ' + index)}
            onReady={() => events.push('ready ' + index)}
            onClose={() => {
              events.push('close ' + index);
              setUrl((current) => (current === currentUrl ? undefined : current));
            }}
          />
        </>
      );
    }
    root.render(
      <StrictMode>
        <SigningPage />
      </StrictMode>,
    );
    await vi.waitFor(() => expect(events).toEqual(['open 0', 'ready 0']));
    await button('Next document').click();
    await vi.waitFor(() =>
      expect(events).toEqual(['open 0', 'ready 0', 'close 0', 'open 1', 'ready 1']),
    );
    expect(document.querySelectorAll('iframe')).toHaveLength(1);
    expect(await Promise.all(urls.map(hits))).toEqual([1, 1]);
  },
);

const Activity = getReactActivity();

const { startTransition } = React as typeof React & {
  startTransition?: (work: () => void) => void;
};

test.skipIf(!startTransition)(
  'a deferred close does not spend the URL of a canceled open',
  async () => {
    const url = signUrl();
    const onOpen = vi.fn();
    const onReady = vi.fn();
    function Page() {
      const signing = useRef<DropboxSignHandle>(null);
      const [canceled, setCanceled] = useState(false);
      return (
        <>
          <button
            onClick={() => {
              signing.current!.open(url);
              startTransition!(() => {
                signing.current!.close();
                setCanceled(true);
              });
            }}
          >
            Cancel opening
          </button>
          {canceled && <button onClick={() => signing.current!.open(url)}>Retry</button>}
          <DropboxSignInline {...defaults} ref={signing} onOpen={onOpen} onReady={onReady} />
        </>
      );
    }
    root.render(<Page />);
    await button('Cancel opening').click();
    await expect.element(button('Retry')).toBeVisible();
    expect(onOpen).not.toHaveBeenCalled();
    expect(await hits(url)).toBe(0);
    await button('Retry').click();
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
    expect(await hits(url)).toBe(1);
  },
);

test.skipIf(!Activity).each([DropboxSignInline, DropboxSignModal])(
  'defers navigation when opening and hiding the page together: %s',
  async (Component) => {
    const Boundary = Activity!;
    const url = signUrl();
    const events: string[] = [];
    function Page() {
      const signing = useRef<DropboxSignHandle>(null);
      const [hidden, setHidden] = useState(false);
      return (
        <>
          <button
            onClick={() => {
              signing.current!.open(url);
              setHidden(true);
            }}
          >
            Start and leave
          </button>
          <button onClick={() => setHidden(false)}>Return</button>
          <Boundary mode={hidden ? 'hidden' : 'visible'}>
            <Component
              {...defaults}
              ref={signing}
              onOpen={() => events.push('open')}
              onReady={() => events.push('ready')}
            />
          </Boundary>
        </>
      );
    }
    root.render(
      <StrictMode>
        <Page />
      </StrictMode>,
    );
    await button('Start and leave').click();
    await vi.waitFor(() => expect(document.querySelector('iframe')).not.toBeNull());
    expect(document.querySelector('iframe')!.hasAttribute('src')).toBe(false);
    expect(await hits(url)).toBe(0);
    expect(events).toEqual([]);
    await button('Return').click();
    await vi.waitFor(() => expect(events).toEqual(['open', 'ready']));
    expect(await hits(url)).toBe(1);
  },
);

test.skipIf(!Activity)('removing a shadow host releases a hidden signing session', async () => {
  const Boundary = Activity!;
  root.unmount();
  const shadow = host.attachShadow({ mode: 'open' });
  root = await createTestRoot(shadow);
  const url = signUrl();
  const onReady = vi.fn();
  const onClose = vi.fn();
  const render = (mode: 'visible' | 'hidden') =>
    root.render(
      <Boundary mode={mode}>
        <DropboxSignInline {...defaults} url={url} onReady={onReady} onClose={onClose} />
      </Boundary>,
    );
  render('visible');
  await vi.waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
  render('hidden');
  await vi.waitFor(() => expect(shadow.querySelector('iframe')!.checkVisibility()).toBe(false));
  expect(onClose).not.toHaveBeenCalled();
  host.remove();
  await vi.waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(true);
});

for (const strict of [false, true]) {
  test.skipIf(!Activity).each(['inline', 'modal', 'modal via ref'])(
    'keeps draft text when leaving and returning to a %s signing page (Strict Mode: ' +
      strict +
      ')',
    async (kind) => {
      const Boundary = Activity!;
      const url = signUrl();
      const onReady = vi.fn();
      const onClose = vi.fn();
      const options = { ...defaults, onReady, onClose };

      function SignButton() {
        const signing = useRef<DropboxSignHandle>(null);
        return (
          <>
            <button onClick={() => signing.current?.open(url)}>Sign</button>
            <DropboxSignModal {...options} ref={signing} />
          </>
        );
      }

      // A router can hide an entire page, including a modal attached to document.body.
      function navigate(mode: 'visible' | 'hidden') {
        const route = (
          <>
            <style>{'[data-dropbox-sign-container] { display: block; }'}</style>
            <Boundary mode={mode}>
              {kind === 'inline' && (
                <DropboxSignInline {...options} url={url} style={{ height: 400 }} />
              )}
              {kind === 'modal' && <DropboxSignModal {...options} url={url} />}
              {kind === 'modal via ref' && <SignButton />}
            </Boundary>
          </>
        );
        root.render(strict ? <StrictMode>{route}</StrictMode> : route);
      }

      navigate('visible');
      if (kind === 'modal via ref') await button('Sign').click();
      await vi.waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
      const iframe = document.querySelector('iframe')!;
      const draft = () => iframe.contentDocument!.querySelector('input')!;
      draft().value = 'Ada Lovelace';
      navigate('hidden');
      await vi.waitFor(() => expect(iframe.checkVisibility()).toBe(false));
      expect(iframe.isConnected).toBe(true);
      expect(onClose).not.toHaveBeenCalled();
      navigate('visible');
      await vi.waitFor(() => expect(iframe.checkVisibility()).toBe(true));
      expect(document.querySelector('iframe')).toBe(iframe);
      expect(draft().value).toBe('Ada Lovelace');
      expect(await hits(url)).toBe(1);
      expect(onReady).toHaveBeenCalledTimes(1);
      expect(onClose).not.toHaveBeenCalled();

      // Evict the cached route without revealing it first.
      navigate('hidden');
      await vi.waitFor(() => expect(iframe.checkVisibility()).toBe(false));
      root.render(<p>Signed out</p>);
      await vi.waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(iframe.isConnected).toBe(false);
      const beforeUnload = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(beforeUnload);
      expect(beforeUnload.defaultPrevented).toBe(false);
    },
  );
}
