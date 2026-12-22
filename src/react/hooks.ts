import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { DropboxSign, eventTypes, type EventMap, type OpenOptions } from '../index';
import type { DropboxSignControls, DropboxSignModalProps, UseDropboxSignOptions } from './types';
import { handlerName, sameOption, withoutHandlers } from './utils';

// Sessions live in passive effects, which survive a Suspense fallback. Layout effects only track
// detachment: React 17 runs passive unmount cleanup late. Avoid the layout warning on the server.
const useBrowserEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

function useDropboxSignClient(options: UseDropboxSignOptions, trackState: boolean) {
  const latest = useRef(options);
  const client = useRef<DropboxSign | null>(null);
  const openedUrl = useRef<string | null>(null);
  const mounted = useRef(false);
  const replaying = useRef(false);
  const unmounted = useRef(false);
  const [{ isOpen, isReady }, setState] = useState({ isOpen: false, isReady: false });

  useBrowserEffect(() => {
    latest.current = options;
    unmounted.current = false;
  });

  const close = useCallback(() => {
    const current = client.current;
    client.current = null;
    current?.close();
  }, []);

  const syncState = useCallback(() => {
    if (trackState && !unmounted.current) {
      const next = {
        isOpen: client.current?.isOpen ?? false,
        isReady: client.current?.isReady ?? false,
      };
      setState((prev) =>
        prev.isOpen === next.isOpen && prev.isReady === next.isReady ? prev : next,
      );
    }
  }, [trackState]);

  useEffect(() => {
    mounted.current = true;
    unmounted.current = false;
    // A child layout effect may already have opened a session, or a hidden Activity closed one.
    syncState();
    return () => {
      // Strict Mode replays cleanup and setup in one task. Close only if no setup follows.
      mounted.current = false;
      replaying.current = true;
      queueMicrotask(() => {
        replaying.current = false;
        if (mounted.current) return;
        unmounted.current = true;
        close();
      });
    };
  }, [close, syncState]);

  const open = useCallback(
    (url: string, overrides?: OpenOptions) => {
      // Only reject stale calls. Child layout effects run before this component's mount effect.
      if (unmounted.current) throw new Error('Cannot open Dropbox Sign after unmount.');
      // A Strict Mode effect replay must not load the same single-use URL twice.
      if (replaying.current && client.current?.isOpen && openedUrl.current === url) return;

      close();
      const defaults = withoutHandlers(latest.current);

      // Each open takes a fresh snapshot of defaults, including constructor-only logLevel.
      const current = new DropboxSign(defaults);
      client.current = current;
      openedUrl.current = url;
      // Sync before user callbacks, which may throw or open another session.
      current.on('open', syncState);
      current.on('ready', syncState);
      current.on('close', syncState);
      const subscribe = <K extends keyof EventMap>(event: K) => {
        current.on(event, (...args: EventMap[K]) => {
          const handler = latest.current[handlerName(event)] as
            | ((...args: EventMap[K]) => void)
            | undefined;
          handler?.(...args);
        });
      };
      Object.values(eventTypes).forEach(subscribe);
      try {
        current.open(url, { ...overrides, clientId: overrides?.clientId ?? defaults.clientId! });
      } catch (error) {
        if (client.current === current) {
          client.current = null;
          openedUrl.current = null;
        }
        throw error;
      }
    },
    [close, syncState],
  );

  return { open, close, isOpen, isReady, client, latest };
}

/** An imperative vanilla client with current React callbacks and automatic unmount cleanup. */
export function useDropboxSign(
  options: UseDropboxSignOptions & { clientId: string },
): DropboxSignControls<string>;
export function useDropboxSign(options?: UseDropboxSignOptions): DropboxSignControls;
export function useDropboxSign(options: UseDropboxSignOptions = {}) {
  const { open, close, isOpen, isReady } = useDropboxSignClient(options, true);
  return useMemo(() => ({ open, close, isOpen, isReady }), [open, close, isOpen, isReady]);
}

/** Opens one session per URL after commit for the declarative components. */
export function useDropboxSignSession(props: DropboxSignModalProps, inline: boolean, name: string) {
  const container = useRef<HTMLDivElement | null>(null);
  const { url, ...options } = props;
  const { open, close, client, latest } = useDropboxSignClient(options, false);
  const session = useRef<{ url: string; options: Record<string, unknown> } | null>(null);
  const warned = useRef(false);
  const detached = useRef(false);
  const [failure, setFailure] = useState<{ url: string; error: unknown } | null>(null);

  useBrowserEffect(() => {
    detached.current = false;
    return () => {
      detached.current = true;
    };
  }, []);

  useEffect(() => {
    let disposed = false;

    // Cancel Strict Mode's first setup before it can consume a temporary URL. Later effect replays
    // (Activity, Fast Refresh) keep the session ref, so they do not reopen a URL that was used.
    // shortcut: a fallback shown before this microtask drops the open, retry on reveal if reported.
    queueMicrotask(() => {
      if (disposed || detached.current || session.current?.url === url) return;
      session.current = { url, options: withoutHandlers(latest.current) };
      warned.current = false;
      try {
        open(url, { container: inline ? container.current! : undefined });
      } catch (error) {
        // Imperative callers receive errors directly; components use React error boundaries.
        setFailure({ url, error });
      }
    });

    return () => {
      disposed = true;
      close();
    };
  }, [url, inline, open, close, latest]);

  useBrowserEffect(() => {
    const current = session.current;
    if (!current || current.url !== url || warned.current || !client.current?.isOpen) return;
    const next: Record<string, unknown> = withoutHandlers(options);
    const changed = Object.keys({ ...current.options, ...next }).filter(
      (key) => !sameOption(current.options[key], next[key]),
    );
    if (!changed.length) return;
    warned.current = true;
    console.warn(
      `${name} ignored changes to ${changed.join(', ')} while a session is open. ` +
        'Change url to start a session with the new options.',
    );
  });

  if (failure && failure.url === url) throw failure.error;
  return container;
}
