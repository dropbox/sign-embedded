import type { CSSProperties, HTMLAttributes } from 'react';

import type { DropboxSignOpenArguments } from '../base/config';
import type { DropboxSignOptions, EventMap } from '../index';

/** The vanilla client's events, exposed as React callback props with unchanged payloads. */
export type DropboxSignEventHandlers = {
  [K in keyof EventMap as `on${Capitalize<K>}`]?: (...args: EventMap[K]) => void;
};

export type DropboxSignModalProps = Omit<DropboxSignOptions, 'container' | 'clientId'> &
  DropboxSignEventHandlers & {
    /** A fresh embedded workflow URL obtained from the Dropbox Sign API. */
    url: string;
    clientId: string;
  };

type ContainerAttributes = Omit<
  HTMLAttributes<HTMLDivElement>,
  'children' | 'className' | 'dangerouslySetInnerHTML' | 'style'
> & { [attribute: `data-${string}`]: string | number | boolean | undefined };

export type DropboxSignInlineProps = Omit<
  DropboxSignModalProps,
  'closeButtonLabel' | 'dialogLabel'
> & {
  /** Applied to the React-owned container around the client's inline iframe. */
  className?: string;
  style?: CSSProperties;
  /** Other attributes for the React-owned container. */
  containerProps?: ContainerAttributes;
};

/** Default vanilla options and React event callbacks for the imperative hook. */
export type UseDropboxSignOptions = Omit<DropboxSignOptions, 'container'> &
  DropboxSignEventHandlers;

export interface DropboxSignControls<ClientId extends string | undefined = undefined> {
  /** Opens synchronously with the latest committed defaults and optional session overrides. */
  open: (url: string, ...args: DropboxSignOpenArguments<ClientId>) => void;
  /** Closes the current session. Safe to call more than once. */
  close: () => void;
  /** Whether a session is mounted. This does not mean that the embedded app is ready. */
  isOpen: boolean;
  /** Whether the embedded app has completed its initialization handshake. */
  isReady: boolean;
}
