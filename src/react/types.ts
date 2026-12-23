import type { CSSProperties, HTMLAttributes, Ref } from 'react';

import type { DropboxSignOptions, OpenOptions } from '../base/config';
import type { EventMap } from '../base/events';

/** The vanilla client's events, exposed as React callback props with unchanged payloads. */
export type DropboxSignEventHandlers = {
  [K in keyof EventMap as `on${Capitalize<K>}`]?: (...args: EventMap[K]) => void;
};

interface ConfiguredWorkflow {
  /** A fresh embedded URL. Changing it replaces the session. Clear it to close. */
  url?: string | null | undefined;
  /** Browser-safe API app ID. Required when supplying a workflow URL as a prop. */
  clientId: string;
}

interface IdleWorkflow {
  /** Leave the component idle until the handle's open() method is called. */
  url?: null | undefined;
  /** Default API app ID. If omitted, pass it to open(url, { clientId }). */
  clientId?: string | undefined;
}

interface ModalOptions
  extends Omit<DropboxSignOptions, 'container' | 'clientId'>, DropboxSignEventHandlers {}

export type DropboxSignModalProps = ModalOptions & (ConfiguredWorkflow | IdleWorkflow);

type ContainerAttributes = Omit<
  HTMLAttributes<HTMLDivElement>,
  'children' | 'className' | 'dangerouslySetInnerHTML' | 'style'
> & { [attribute: `data-${string}`]: string | number | boolean | undefined };

interface InlineOptions extends Omit<ModalOptions, 'closeButtonLabel' | 'dialogLabel'> {
  /** Applied to the React-owned container around the client's inline iframe. */
  className?: string;
  /** Give the inline container a height so the iframe has room to display. */
  style?: CSSProperties;
  /** Ref to the outer div, independent of the signing handle. */
  containerRef?: Ref<HTMLDivElement>;
  /** Other attributes for the React-owned container. */
  containerProps?: ContainerAttributes;
}

export type DropboxSignInlineProps = InlineOptions & (ConfiguredWorkflow | IdleWorkflow);

/** Imperative controls for DropboxSignModal and DropboxSignInline. */
export interface DropboxSignHandle {
  /**
   * Opens a fresh workflow. Supply `options.clientId` if the component has no default.
   * Options override the last committed props for this session only. Repeating
   * the active URL keeps its iframe and options. `onOpen` fires when React mounts
   * the iframe. Wait for `onReady` before interacting with the embedded app.
   *
   * @throws If the component has a `url` prop or the URL or options are invalid.
   */
  open: (url: string, options?: Omit<OpenOptions, 'container'>) => void;
  /** Closes the session or cancels a pending open. Safe to call more than once. */
  close: () => void;
}
