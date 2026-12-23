import type { DropboxSignOptions, FinalConfig, OpenOptions } from './config';
import { validateConfig } from './config';
import type { EventMap } from './events';
import { getIframeUrl } from './get-iframe-url';
import {
  isIncomingMessage,
  isMessageEvent,
  messageTypes,
  type IncomingMessage,
  type OutgoingMessage,
} from './messages';
import { EventEmitter } from './utils/event-emitter';
import { createLogger, type Logger } from './utils/logger';

const CANCEL_REQUEST_TIMEOUT = 3_000;

const viewportOverrides = new WeakMap<Element, { count: number; original: string | null }>();

/** An option set to `undefined` keeps its default instead of overriding it. */
const definedOptions = <T extends object>(options: T): T =>
  Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined)) as T;

function checkOptions(options: unknown) {
  if (
    options !== undefined &&
    (options === null || typeof options !== 'object' || Array.isArray(options))
  ) {
    throw new TypeError('Configuration must be an object');
  }
}

export function sessionDefaults(options?: DropboxSignOptions) {
  checkOptions(options);
  const { logLevel = 'off', ...baseOptions } = options ?? {};
  return {
    log: createLogger(logLevel),
    options: {
      allowCancel: true,
      debug: false,
      timeout: 30_000,
      allowViewportOverride: false,
      iframeTitle: 'Dropbox Sign Embedded',
      closeButtonLabel: 'Close',
      ...definedOptions(baseOptions),
    },
  };
}

/**
 * One workflow, shared by every renderer. The caller owns the DOM. Attaching
 * starts the protocol and closing releases the session's browser resources.
 */
export class SigningSession extends EventEmitter<EventMap> {
  readonly config: FinalConfig;
  readonly url: URL;
  readonly dialogLabel: string;
  #log: Logger;
  #iFrame: HTMLIFrameElement | null = null;
  #overriddenViewport: Element | null = null;
  #initTimeout?: ReturnType<typeof setTimeout>;
  #cancelTimeout?: ReturnType<typeof setTimeout>;
  #closed = false;
  #isReady = false;
  #isSentOrSigned = false;

  constructor(url: string, defaults: ReturnType<typeof sessionDefaults>, overrides?: OpenOptions) {
    super();
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      throw new Error('DropboxSign.open() can only be called in a browser environment.');
    }
    checkOptions(overrides);
    const { options, log } = defaults;
    this.#log = log;
    log.info('open()', url, overrides);
    this.config = validateConfig({
      ...options,
      ...definedOptions(overrides ?? {}),
      testMode:
        overrides?.testMode ??
        overrides?.skipDomainVerification ??
        options.testMode ??
        options.skipDomainVerification ??
        false,
    });
    this.url = getIframeUrl(url, this.config);
    this.dialogLabel =
      this.config.dialogLabel ??
      (this.#isSigningSession(this.url) ? 'Sign document' : 'Prepare document');
  }

  get iFrame() {
    return this.#iFrame;
  }

  get isOpen() {
    return this.#iFrame !== null;
  }

  get isReady() {
    return this.#isReady;
  }

  attach(iframe: HTMLIFrameElement) {
    if (this.#closed) return;
    if (this.#iFrame === iframe) {
      this.#setUpViewport();
      return;
    }
    if (this.isOpen) throw new Error('Signing session already has an iframe.');
    this.#iFrame = iframe;
    this.#setUpInitTimeout();
    this.#setUpViewport();
    window.addEventListener('message', this.#onMessage);
    // A renderer can mount an iframe while hidden or after a canceled open.
    // Navigate only once the session is listening, before notifying consumers.
    iframe.src = this.url.href;
    this.emit('open', { url: this.url.href });
  }

  close() {
    if (this.#closed) return;
    this.#closed = true;
    if (!this.isOpen) return;
    this.#log.info('close()');

    this.#clearInitTimeout();
    clearTimeout(this.#cancelTimeout);
    this.#cancelTimeout = undefined;
    this.releaseViewport();

    this.#isSentOrSigned = false;
    this.#iFrame = null;
    this.#isReady = false;

    window.removeEventListener('message', this.#onMessage);
    window.removeEventListener('beforeunload', this.#onBeforeUnload);

    this.emit('close');
  }

  requestCancel = () => {
    if (!this.isOpen) return;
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
    if (!this.isOpen || !source) return;
    if (origin.replace(/\/$/, '') !== this.url.origin) return;
    if (source !== this.iFrame?.contentWindow) return;

    if (!isMessageEvent(data)) {
      if (typeof data === 'string') {
        this.#log.info('ignored non-v2 message', data);
      } else {
        this.#log.warn('ignored unsupported message', data);
      }
      return;
    }

    this.emit('message', data);

    if (!this.isOpen) return; // A message listener can close the session.

    if (!isIncomingMessage(data)) {
      this.#log.warn('ignored unsupported message type', data.type);
      return;
    }

    const log = data.type === messageTypes.APP_ERROR ? this.#log.error : this.#log.info;
    log('received message', data);
    this.#delegateMessage(data);
  };

  #onBeforeUnload = (event: BeforeUnloadEvent) => {
    if (this.isReady) {
      event.preventDefault();
      // Keep the prompt working in browsers that do not rely on preventDefault() alone.
      event.returnValue = true;
    }
  };

  #setUpViewport() {
    if (!this.config.allowViewportOverride || this.#overriddenViewport) return;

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

  /** Release the page-wide override while a renderer hides a live frame. */
  releaseViewport() {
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
    if (!target) {
      throw new Error('iframe window does not exist');
    }

    target.postMessage(message, this.url.href);
    this.#log.info('sent message', message);
  }

  #delegateMessage(message: IncomingMessage) {
    switch (message.type) {
      case messageTypes.APP_ERROR:
        this.emit('error', message.payload);
        break;

      case messageTypes.APP_INITIALIZE:
        if (this.#isReady) break;
        this.#isReady = true;
        this.#sendMessage({
          type: messageTypes.APP_CONFIGURE,
          payload: { allowCancel: this.config.allowCancel },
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
        this.#closeAfter(() => this.emit('cancel'));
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
        this.#closeAfter(() => this.emit('finish'));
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

  #closeAfter(notify: () => void) {
    try {
      notify();
    } finally {
      this.close();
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

  #setUpInitTimeout() {
    if (this.#isSigningSession(this.url)) {
      this.#log.info('starting initialization timeout');

      this.#clearInitTimeout();

      this.#initTimeout = setTimeout(() => {
        this.#log.error('app failed to initialize before timeout');
        this.#clearInitTimeout();
        this.#closeAfter(() => this.emit('error', { code: 'initialization_timeout' }));
      }, this.config.timeout);
    }
  }

  #isSigningSession(iframeURL: URL): boolean {
    return iframeURL.pathname.includes('embeddedSign');
  }
}
