import type {
  DropboxSignConstructorArguments,
  DropboxSignOpenArguments,
  FinalConfig,
  OpenOptions,
} from '../base/config';
import { validateConfig } from '../base/config';
import type { EventMap } from '../base/events';
import { getIframeUrl } from '../base/get-iframe-url';
import {
  isIncomingMessage,
  isMessageEvent,
  messageTypes,
  type IncomingMessage,
  type OutgoingMessage,
} from '../base/messages';
import { EventEmitter } from '../base/utils/event-emitter';
import { createLogger, type Logger } from '../base/utils/logger';
import { createInlineIframe, createModalIframe } from './create-iframe';

const CANCEL_REQUEST_TIMEOUT = 3_000;

const viewportOverrides = new WeakMap<Element, { count: number; original: string | null }>();

/** An option set to `undefined` keeps its default instead of overriding it. */
const definedOptions = <T extends object>(options: T): T =>
  Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined)) as T;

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

  #baseOptions: OpenOptions;
  #clientId: string | undefined;
  #log: Logger;

  #allowCancel = false;
  #element: HTMLElement | null = null;
  #iFrame: HTMLIFrameElement | null = null;
  #overriddenViewport: Element | null = null;
  #iframeURL?: URL;
  #initTimeout?: ReturnType<typeof setTimeout>;
  #cancelTimeout?: ReturnType<typeof setTimeout>;
  #isOpen = false;
  #isReady = false;
  #isSentOrSigned = false;

  /** The library-created root element, or `null` while closed. */
  get element(): HTMLElement | null {
    return this.#element;
  }

  /** The embedded iframe, or `null` while closed. */
  get iFrame(): HTMLIFrameElement | null {
    return this.#iFrame;
  }

  /** Whether an iframe is currently mounted. This does not mean that the iframe is ready. */
  get isOpen(): boolean {
    return this.#isOpen;
  }

  /** Whether the embedded app has completed its initialization handshake. */
  get isReady(): boolean {
    return this.#isReady;
  }

  /**
   * Creates a client with optional defaults for embedded sessions.
   *
   * When `clientId` is omitted, each call to {@link open} must provide one. A client ID is the
   * browser-safe API app identifier.
   */
  constructor(...[options]: DropboxSignConstructorArguments<ClientId>) {
    super();

    if (
      options !== undefined &&
      (options === null || typeof options !== 'object' || Array.isArray(options))
    ) {
      throw new TypeError('Configuration must be an object');
    }

    const { clientId, logLevel = 'off', ...baseOptions } = options ?? {};

    this.#baseOptions = {
      allowCancel: true,
      debug: false,
      timeout: 30_000,
      allowViewportOverride: false,
      iframeTitle: 'Dropbox Sign Embedded',
      closeButtonLabel: 'Close',
      ...definedOptions(baseOptions),
    };
    this.#clientId = clientId;
    this.#log = createLogger(logLevel);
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
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      throw new Error('DropboxSign.open() can only be called in a browser environment.');
    }

    if (
      options !== undefined &&
      (options === null || typeof options !== 'object' || Array.isArray(options))
    ) {
      throw new TypeError('Configuration must be an object');
    }

    const { clientId = this.#clientId, ...sessionOptions } = options ?? {};
    const testMode =
      sessionOptions.testMode ??
      sessionOptions.skipDomainVerification ??
      this.#baseOptions.testMode ??
      this.#baseOptions.skipDomainVerification ??
      false;

    this.#log.info('open()', url, options);

    const config = validateConfig({
      ...this.#baseOptions,
      ...definedOptions(sessionOptions),
      clientId,
      testMode,
    });
    const iframeURL = getIframeUrl(url, config);

    if (this.isOpen) {
      this.close();
    }

    this.#allowCancel = config.allowCancel;
    this.#iframeURL = iframeURL;

    this.#renderIframe(config, this.#iframeURL);
    this.#setUpInitTimeout(this.#iframeURL, config.timeout);
    this.#setUpViewport(config.allowViewportOverride);

    this.#isOpen = true;

    window.addEventListener('message', this.#onMessage);

    this.emit('open', {
      url: this.#iframeURL.href,
    });
  }

  /**
   * Closes the current session and removes its DOM and window listeners.
   *
   * Calling `close()` while already closed has no effect. A successful close emits `close`
   * after state has been reset. Event subscriptions registered with {@link on} or {@link once}
   * are not removed.
   */
  close() {
    this.#log.info('close()');

    if (!this.isOpen) return;

    this.#clearInitTimeout();
    clearTimeout(this.#cancelTimeout);
    this.#cancelTimeout = undefined;
    this.#destroyIframe();
    this.#restoreOriginalViewport();

    this.#iframeURL = undefined;
    this.#isSentOrSigned = false;
    this.#iFrame = null;
    this.#element = null;
    this.#isOpen = false;
    this.#isReady = false;

    window.removeEventListener('message', this.#onMessage);
    window.removeEventListener('beforeunload', this.#onBeforeUnload);

    this.emit('close');
  }

  #onCloseClick = () => {
    if (this.isReady && !this.#isSentOrSigned && this.iFrame?.contentWindow) {
      // The app answers at once; no answer means it hung or navigated to another origin.
      this.#cancelTimeout ??= setTimeout(() => {
        this.#log.error('app did not answer the cancel request');
        this.#cancelTimeout = undefined;
        this.#closeAfter(() => this.emit('error', { code: 'cancel_request_timeout' }));
      }, CANCEL_REQUEST_TIMEOUT);
      this.#sendMessage({ type: messageTypes.USER_CANCEL_REQUEST });
    } else {
      this.close();
    }
  };

  #onMessage = ({ data, origin, source }: MessageEvent) => {
    if (origin.replace(/\/$/, '') !== this.#iframeURL?.origin) return;
    if (source !== this.iFrame?.contentWindow) return;

    if (!isMessageEvent(data)) {
      if (typeof data === 'string') {
        this.#log.info('ignored non-v2 message', data);
      } else {
        this.#log.warn('ignored unsupported message', data);
      }
      return;
    }

    const currentIframe = this.#iFrame;
    this.emit('message', data);

    if (this.#iFrame !== currentIframe || !this.#isOpen) {
      return;
    }

    if (!isIncomingMessage(data)) {
      this.#log.warn('ignored unsupported message type', data.type);
      return;
    }

    const log = data.type === messageTypes.APP_ERROR ? this.#log.error : this.#log.info;
    log('received message', data);
    this.#delegateMessage(data, currentIframe);
  };

  #onBeforeUnload = (event: BeforeUnloadEvent) => {
    if (this.isReady) {
      event.preventDefault();
      // Keep the prompt working in browsers that do not rely on preventDefault() alone.
      event.returnValue = true;
    }
  };

  #renderIframe(config: FinalConfig, iframeUrl: URL) {
    if (config.container) {
      const { container, iframe } = createInlineIframe({
        url: iframeUrl.href,
        title: config.iframeTitle,
      });

      config.container.appendChild(container);
      this.#element = container;
      this.#iFrame = iframe;
    } else {
      const dialogLabel =
        config.dialogLabel ??
        (this.#isSigningSession(iframeUrl) ? 'Sign document' : 'Prepare document');

      const { container, iframe } = createModalIframe({
        url: iframeUrl.href,
        onCloseClick: this.#onCloseClick,
        title: config.iframeTitle,
        allowCancel: config.allowCancel,
        closeButtonLabel: config.closeButtonLabel,
        dialogLabel,
      });

      document.body.appendChild(container);
      this.#element = container;
      this.#iFrame = iframe;
    }
  }

  #destroyIframe() {
    this.element?.parentElement?.removeChild(this.element);
  }

  #setUpViewport(allowViewportOverride: boolean) {
    if (!allowViewportOverride) return;
    if (this.#overriddenViewport) this.#restoreOriginalViewport();

    const viewport = document.querySelector('meta[name=viewport]');
    if (!viewport) return;

    const existing = viewportOverrides.get(viewport);
    if (existing) {
      existing.count += 1;
      this.#overriddenViewport = viewport;
      return;
    }

    const original = viewport.getAttribute('content');
    const content = original || '';
    const newContentPairs = content
      .split(',')
      .map((pair) => pair.trim())
      .filter(Boolean);

    const maximumScaleIndex = newContentPairs.findIndex((pair) => /^maximum-scale\s*=/i.test(pair));

    // Prevent browsers from automatically zooming into text fields
    if (maximumScaleIndex === -1) {
      newContentPairs.push('maximum-scale=1');
    } else if (!/^maximum-scale\s*=\s*1(?:\.0+)?$/i.test(newContentPairs[maximumScaleIndex]!)) {
      newContentPairs[maximumScaleIndex] = 'maximum-scale=1';
    }

    const newContent = newContentPairs.join(',');
    if (newContent !== content) {
      viewport.setAttribute('content', newContent);
      viewportOverrides.set(viewport, { count: 1, original });
      this.#overriddenViewport = viewport;
    }
  }

  #restoreOriginalViewport() {
    const viewport = this.#overriddenViewport;
    if (!viewport) return;
    this.#overriddenViewport = null;

    const entry = viewportOverrides.get(viewport);
    if (!entry) return;
    entry.count -= 1;
    if (entry.count === 0) {
      viewportOverrides.delete(viewport);
      if (entry.original === null) {
        viewport.removeAttribute('content');
      } else {
        viewport.setAttribute('content', entry.original);
      }
    }
  }

  #sendMessage(message: OutgoingMessage) {
    const target = this.iFrame?.contentWindow;
    if (!target || !this.#iframeURL) {
      throw new Error('iframe window does not exist');
    }

    target.postMessage(message, this.#iframeURL.href);
    this.#log.info('sent message', message);
  }

  #delegateMessage(message: IncomingMessage, currentIframe: HTMLIFrameElement | null) {
    switch (message.type) {
      case messageTypes.APP_ERROR:
        this.emit('error', message.payload);
        break;

      case messageTypes.APP_INITIALIZE:
        if (this.#isReady) break;
        this.#isReady = true;
        this.#sendMessage({
          type: messageTypes.APP_CONFIGURE,
          payload: { allowCancel: this.#allowCancel },
        });
        this.#clearInitTimeout();
        window.addEventListener('beforeunload', this.#onBeforeUnload);
        this.emit('ready');
        break;

      case messageTypes.APP_VERIFY_DOMAIN_REQUEST:
        if (typeof message.payload?.token !== 'string') {
          this.#log.warn('ignored malformed domain verification request', message.payload);
          break;
        }

        this.#sendMessage({
          type: messageTypes.APP_VERIFY_DOMAIN_RESPONSE,
          payload: { token: message.payload.token },
        });
        break;

      case messageTypes.USER_CANCEL_REQUEST:
        this.#closeAfter(() => this.emit('cancel'), currentIframe);
        break;

      case messageTypes.USER_CREATE_TEMPLATE:
        this.#completeRequest();
        this.emit('createTemplate', message.payload);
        break;

      case messageTypes.USER_DECLINE_REQUEST:
        window.removeEventListener('beforeunload', this.#onBeforeUnload);
        this.emit('decline', message.payload);
        break;

      case messageTypes.USER_FINISH_REQUEST:
        this.#closeAfter(() => this.emit('finish'), currentIframe);
        break;

      case messageTypes.USER_REASSIGN_REQUEST:
        window.removeEventListener('beforeunload', this.#onBeforeUnload);
        this.emit('reassign', message.payload);
        break;

      case messageTypes.USER_SEND_REQUEST:
        this.#completeRequest();
        this.emit('send', message.payload);
        break;

      case messageTypes.USER_SIGN_REQUEST:
        this.#completeRequest();
        this.emit('sign', message.payload);
        break;
    }
  }

  /** Closes even if a listener throws, unless a listener already opened a replacement session. */
  #closeAfter(notify: () => void, currentIframe = this.#iFrame) {
    try {
      notify();
    } finally {
      if (this.#iFrame === currentIframe) {
        this.close();
      }
    }
  }

  #completeRequest() {
    this.#isSentOrSigned = true;
    window.removeEventListener('beforeunload', this.#onBeforeUnload);
  }

  #clearInitTimeout() {
    if (this.#initTimeout) {
      this.#log.info('clearing initialization timeout');
      clearTimeout(this.#initTimeout);
      this.#initTimeout = undefined;
    }
  }

  #setUpInitTimeout(iframeURL: URL, timeout: FinalConfig['timeout']) {
    if (this.#isSigningSession(iframeURL)) {
      this.#log.info('starting initialization timeout');

      this.#clearInitTimeout();

      this.#initTimeout = setTimeout(() => {
        this.#log.error('app failed to initialize before timeout');
        this.#clearInitTimeout();
        this.#closeAfter(() => this.emit('error', { code: 'initialization_timeout' }));
      }, timeout);
    }
  }

  #isSigningSession(iframeURL: URL): boolean {
    return iframeURL.pathname.includes('embeddedSign');
  }
}
