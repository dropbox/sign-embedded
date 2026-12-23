import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';

import { SigningSession } from '../base/signing-session';
import type { DropboxSignHandle, DropboxSignModalProps } from './types';
import { defaultsFromProps, useBrowserEffect } from './utils';

type View = {
  key: number;
  session: SigningSession;
  url: string;
};

type Display = { openedUrl?: string; view?: View };

export function useSigningSession(props: DropboxSignModalProps, ref: Ref<DropboxSignHandle>) {
  const latest = useRef(props);
  const mounted = useRef(false);
  const key = useRef(0);
  // Ref calls can replace or cancel a session before React commits the next view.
  const active = useRef<View | null>(null);
  // Remember the URL prop after close so a replay cannot reopen the workflow.
  const [{ openedUrl, view = null }, setDisplay] = useState<Display>({});

  useBrowserEffect(() => {
    latest.current = props;
  });
  useBrowserEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const clear = useCallback((session: SigningSession) => {
    if (active.current?.session !== session) return;
    active.current = null;
    setDisplay(({ openedUrl }) => ({ openedUrl }));
  }, []);

  const close = useCallback(() => {
    const session = active.current?.session;
    if (!session) return;
    if (!session.isOpen) clear(session); // A pending session has no iframe and emits no close event.
    session.close();
  }, [clear]);

  const start = useCallback<DropboxSignHandle['open']>(
    (url, overrides) => {
      if (!mounted.current) throw new Error('Cannot open Dropbox Sign after unmount.');
      if (active.current?.url !== url) {
        const session = new SigningSession(url, defaultsFromProps(latest.current), overrides);
        close();
        if (active.current || !mounted.current) return; // onClose may have opened a replacement.

        session.on('close', () => clear(session));
        active.current = { session, key: ++key.current, url };
      }
      setDisplay({ openedUrl: latest.current.url ?? undefined, view: active.current });
    },
    [clear, close],
  );

  useImperativeHandle(
    ref,
    () => ({
      open(url, overrides) {
        if (latest.current.url != null) throw new Error('Omit the url prop to use open().');
        start(url, overrides);
      },
      close,
    }),
    [start, close],
  );

  const url = props.url ?? undefined;
  // Hidden Activity renders can discard a request, but only a visible effect
  // can start one. Forget the old URL and its view together.
  if (openedUrl !== undefined && openedUrl !== url) setDisplay({});

  useEffect(() => {
    if (url !== undefined && openedUrl !== url) start(url);
  }, [start, url, openedUrl]);

  return url === undefined || view?.url === url ? view : null;
}
