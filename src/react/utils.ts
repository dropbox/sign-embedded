import { useEffect, useLayoutEffect } from 'react';

import { eventTypes, type EventMap } from '../base/events';
import { sessionDefaults, type SigningSession } from '../base/signing-session';
import type { DropboxSignEventHandlers, DropboxSignModalProps } from './types';

export const useBrowserEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const handlers = Object.values(eventTypes).map((event) => ({
  event,
  prop: `on${event[0]!.toUpperCase()}${event.slice(1)}` as keyof DropboxSignEventHandlers,
}));

export function defaultsFromProps({ url: _url, ...options }: DropboxSignModalProps) {
  for (const { prop } of handlers) delete options[prop];
  return sessionDefaults(options);
}

// Only the options are fixed for the session. Events use the latest committed callbacks.
export function bindHandlers(
  session: SigningSession,
  latest: { current: DropboxSignEventHandlers },
) {
  for (const { event, prop } of handlers) {
    session.on(event, (...args) => {
      const handler = latest.current[prop] as
        | ((...args: EventMap[typeof event]) => void)
        | undefined;
      handler?.(...args);
    });
  }
}
