import type { DropboxSignConstructorArguments, DropboxSignOpenArguments } from '../base/config';
import { eventTypes, type EventMap } from '../base/events';
import { sessionDefaults, SigningSession } from '../base/signing-session';
import { EventEmitter } from '../base/utils/event-emitter';
import { createInlineIframe, createModalIframe } from './create-iframe';

/**
 * Embeds Dropbox Sign signing, requesting, and template workflows in the browser.
 *
 * Constructor options become defaults for each call to {@link open}. Options passed to
 * `open()` override those defaults for that session only. Event subscriptions remain in place
 * when a session closes, so one instance can be reused for sequential workflows.
 */
export class DropboxSign<
  ClientId extends string | undefined = undefined,
> extends EventEmitter<EventMap> {
  /** The version of the installed package. */
  static readonly version = __PKG_VERSION__;

  #defaults: ReturnType<typeof sessionDefaults>;
  #session: SigningSession | null = null;
  #element: HTMLElement | null = null;

  /** The library-created root element, or `null` while closed. */
  get element(): HTMLElement | null {
    return this.#element;
  }

  /** The embedded iframe, or `null` while closed. */
  get iFrame(): HTMLIFrameElement | null {
    return this.#session?.iFrame ?? null;
  }

  /** Whether an iframe is currently mounted. This does not mean that the iframe is ready. */
  get isOpen(): boolean {
    return this.#session?.isOpen ?? false;
  }

  /** Whether the embedded app has completed its initialization handshake. */
  get isReady(): boolean {
    return this.#session?.isReady ?? false;
  }

  /**
   * Creates a client with optional defaults for embedded sessions.
   *
   * When `clientId` is omitted, each call to {@link open} must provide one. A client ID is the
   * browser-safe API app identifier.
   */
  constructor(...[options]: DropboxSignConstructorArguments<ClientId>) {
    super();

    this.#defaults = sessionDefaults(options);
  }

  /**
   * Mounts an embedded workflow.
   *
   * The URL must be a trusted HTTPS `sign_url`, `edit_url`, or `claim_url` obtained from the
   * Dropbox Sign API. If this instance is already open, that session is closed first. The
   * `open` event fires after the iframe is mounted; wait for `ready` before treating the
   * embedded app as initialized.
   *
   * @param url The embedded workflow URL.
   * @param options Overrides the constructor defaults for this session only. It must include a
   * client ID when the constructor did not receive one.
   * @throws {@link TypeError} If the merged configuration is invalid.
   * @throws {@link Error} If `url` does not use HTTPS.
   */
  open(url: string, ...[options]: DropboxSignOpenArguments<ClientId>) {
    // Validate before replacing the current workflow.
    const session = new SigningSession(url, this.#defaults, options);
    this.close();
    if (this.#session) return; // A close listener opened another workflow.

    const { config } = session;
    const frame = { title: config.iframeTitle };
    const { container, iframe } = config.container
      ? createInlineIframe(frame)
      : createModalIframe({
          ...frame,
          onCloseClick: session.requestCancel,
          allowCancel: config.allowCancel,
          closeButtonLabel: config.closeButtonLabel,
          dialogLabel: session.dialogLabel,
        });
    (config.container ?? document.body).appendChild(container);
    this.#element = container;
    this.#session = session;

    session.on('close', () => {
      container.remove();
      this.#element = null;
      this.#session = null;
    });
    const forward = <K extends keyof EventMap>(event: K) => {
      session.on(event, (...args: EventMap[K]) => this.emit(event, ...args));
    };
    Object.values(eventTypes).forEach(forward);
    session.attach(iframe);
  }

  /**
   * Closes the current session and removes its DOM and window listeners.
   *
   * Calling `close()` while already closed has no effect. A successful close emits `close`
   * after state has been reset. Event subscriptions registered with {@link on} or {@link once}
   * are not removed.
   */
  close() {
    this.#session?.close();
  }
}
