import { fireEvent, within } from '@testing-library/dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import pkg from '../../package.json';
import {
  DropboxSign,
  eventTypes,
  messageTypes,
  signClassnames,
  signDataAttributes,
  type DropboxSignOptions,
  type OpenOptions,
  type WhiteLabelingOptions,
} from '../index';

const mockGuid = 'abcdef0123456789abcdef0123456789';
const mockSignURL = `https://app.hellosign.com/editor/embeddedSign?signature_id=${mockGuid}`;
const mockTemplateURL = `https://app.hellosign.com/editor/embeddedTemplatet?signature_id=${mockGuid}`;
const mockRequestURL = `https://app.hellosign.com/editor/embeddedRequest?signature_id=${mockGuid}`;
const whiteLabeling = {
  page_background_color: '#F7F8F9',
  header_background_color: '#1A1A1A',
  text_color1: '#808080',
  text_color2: '#FFFFFF',
  link_color: '#0061FE',
  primary_button_color: '#0061FE',
  primary_button_text_color: '#FFFFFF',
  primary_button_color_hover: '#0061FE',
  primary_button_text_color_hover: '#FFFFFF',
  secondary_button_color: '#FFFFFF',
  secondary_button_text_color: '#0061FE',
  secondary_button_color_hover: '#FFFFFF',
  secondary_button_text_color_hover: '#0061FE',
  legal_version: 'terms2',
} satisfies WhiteLabelingOptions;

let client: DropboxSign<string>;

interface DispatchMessageOptions {
  origin?: string;
  source?: MessageEventSource | null;
}

const dispatchMessage = (
  // `unknown` is intentional: these tests cover the untrusted window-message boundary.
  data: unknown,
  {
    origin = window.location.origin,
    source = client.iFrame?.contentWindow,
  }: DispatchMessageOptions = {},
) => {
  fireEvent(
    window,
    new MessageEvent('message', {
      data,
      origin,
      source,
    }),
  );
};

const openClient = (url = mockSignURL, options?: OpenOptions) => {
  if (options !== undefined) {
    client.open(url, options);
  } else {
    client.open(url);
  }
  return new URL(client.iFrame!.src);
};

const createClientWithInvalidOptions = (options: unknown): DropboxSign<string> =>
  new DropboxSign<string>(options as DropboxSignOptions & { clientId: string });

const openClientWithInvalidOptions = (options: unknown) =>
  openClient(mockSignURL, options as OpenOptions);

beforeEach(() => {
  client = new DropboxSign({ clientId: mockGuid });
  vi.spyOn(window, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  client.close();
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.head.replaceChildren();
  document.body.replaceChildren();
});

describe('DropboxSign', () => {
  test('exposes the package version', () => {
    expect(DropboxSign.version).toBe(pkg.version);
  });

  test.each([false, null, []])('throws when instantiated with %j', (options) => {
    expect(() => createClientWithInvalidOptions(options)).toThrow(/must be an object/);
  });

  describe('state', () => {
    test('uses null element references while closed', () => {
      expect(client.element).toBeNull();
      expect(client.iFrame).toBeNull();

      openClient();
      client.close();

      expect(client.element).toBeNull();
      expect(client.iFrame).toBeNull();
    });

    test('exposes the rendered elements', () => {
      openClient();

      expect(client.element).toBeInstanceOf(HTMLElement);
      expect(client.iFrame).toBeInstanceOf(HTMLIFrameElement);
    });

    test.each(['element', 'iFrame', 'isOpen', 'isReady'])(
      'does not allow callers to assign %s',
      (property) => {
        expect(() => {
          Object.assign(client, { [property]: 'corrupted' });
        }).toThrow(TypeError);
      },
    );

    test('tracks whether it is open', () => {
      expect(client.isOpen).toBe(false);

      openClient();
      expect(client.isOpen).toBe(true);

      client.close();
      expect(client.isOpen).toBe(false);
    });

    test('tracks whether it is ready', () => {
      const onReady = vi.fn();
      client.once(eventTypes.READY, onReady);
      expect(client.isReady).toBe(false);

      openClient();
      dispatchMessage({ type: messageTypes.APP_INITIALIZE });

      expect(client.isReady).toBe(true);
      expect(onReady).toHaveBeenCalledOnce();

      client.close();
      expect(client.isReady).toBe(false);
    });
  });

  describe('open()', () => {
    test('requires an HTTPS iframe URL', () => {
      expect(() => openClient('http://app.hellosign.com/editor/embeddedSign')).toThrow(
        /must use the HTTPS protocol/,
      );
    });

    test('replaces an existing iframe', () => {
      openClient();
      openClient();

      expect(within(document.body).getAllByTitle('Dropbox Sign Embedded')).toHaveLength(1);
    });

    test.each([false, null, 'client-id', []])('rejects non-object open options: %j', (options) => {
      expect(() => openClientWithInvalidOptions(options)).toThrow(/must be an object/);
    });

    test('preserves the existing session when a subsequent open fails validation', () => {
      openClient();
      const firstElement = client.element;
      const firstIframe = client.iFrame;

      expect(() => openClient('http://app.hellosign.com/editor/embeddedSign')).toThrow(
        /must use the HTTPS protocol/,
      );
      expect(() => openClientWithInvalidOptions({ testMode: 42 })).toThrow(/"testMode"/);
      expect(client.isOpen).toBe(true);
      expect(client.element).toBe(firstElement);
      expect(client.iFrame).toBe(firstIframe);
    });

    test('does not leak element references when DOM insertion fails', () => {
      const container = document.createElement('div');
      vi.spyOn(container, 'appendChild').mockImplementation(() => {
        throw new Error('insert failed');
      });

      expect(() => openClient(mockSignURL, { container })).toThrow('insert failed');
      expect(client.isOpen).toBe(false);
      expect(client.element).toBeNull();
      expect(client.iFrame).toBeNull();
    });

    test('renders a modal in the document body by default', () => {
      openClient();

      expect(document.body.lastElementChild).toBe(client.element);
      expect(within(document.body).getByRole('dialog', { name: 'Sign document' })).toBeInstanceOf(
        HTMLElement,
      );
      expect(client.element!.classList.contains(signClassnames.BASE)).toBe(true);
      expect(client.element!.hasAttribute(signDataAttributes.CONTAINER)).toBe(true);
      expect(within(client.element!).getByTitle('Dropbox Sign Embedded')).toBe(client.iFrame);
      expect(client.iFrame!.hasAttribute(signDataAttributes.IFRAME)).toBe(true);
    });

    test('renders inline when a container is provided', () => {
      const container = document.createElement('div');

      openClient(mockSignURL, { container });

      expect(container.firstElementChild).toBe(client.element);
      expect(within(container).getByTitle('Dropbox Sign Embedded')).toBe(client.iFrame);
      expect(client.element!.classList.contains(signClassnames.BASE)).toBe(true);
    });

    test('emits the opened URL', () => {
      const onOpen = vi.fn();
      client.once(eventTypes.OPEN, onOpen);

      const url = openClient();

      expect(onOpen).toHaveBeenCalledOnce();
      expect(onOpen).toHaveBeenCalledWith({ url: url.href });
    });

    test('requires a client ID', () => {
      client = createClientWithInvalidOptions({});

      expect(() => openClient()).toThrow(/"clientId" is required/);
    });

    test('accepts a client ID in open when the constructor omits it', () => {
      const sessionClient = new DropboxSign();

      sessionClient.open(mockSignURL, { clientId: mockGuid });

      expect(new URL(sessionClient.iFrame!.src).searchParams.get('client_id')).toBe(mockGuid);
      sessionClient.close();
    });

    test('uses a per-open client ID without changing the constructor default', () => {
      const override = '1234567890abcdef1234567890abcdef';

      expect(openClient(mockSignURL, { clientId: override }).searchParams.get('client_id')).toBe(
        override,
      );
      expect(openClient().searchParams.get('client_id')).toBe(mockGuid);
    });

    test('treats options set to undefined as omitted', () => {
      const redirectTo = 'https://example.com/done';
      client = new DropboxSign({
        clientId: mockGuid,
        allowCancel: undefined,
        timeout: undefined,
        redirectTo,
      });

      const url = openClient(mockSignURL, {
        clientId: undefined,
        allowCancel: undefined,
        allowViewportOverride: undefined,
        debug: undefined,
        timeout: undefined,
        redirectTo: undefined,
      });

      expect(url.searchParams.get('client_id')).toBe(mockGuid);
      expect(url.searchParams.get('redirect_url')).toBe(redirectTo);
      expect(url.searchParams.get('debug')).toBe('0');
    });

    test('requires the client ID to be a string', () => {
      client = createClientWithInvalidOptions({ clientId: 42 });

      expect(() => openClient()).toThrow(/"clientId" must be a string/);
    });

    test.each(['', '   '])('requires the client ID to be non-empty (%j)', (clientId) => {
      client = new DropboxSign({ clientId });

      expect(() => openClient()).toThrow(/"clientId" must not be empty/);
    });

    test.each([
      ['container', { container: 42 }, /"container" must be an element/],
      ['debug', { debug: 'false' }, /"debug" must be a boolean/],
      ['redirectTo', { redirectTo: 42 }, /"redirectTo" must be a string/],
      [
        'skipDomainVerification',
        { skipDomainVerification: 'false' },
        /"skipDomainVerification" must be a boolean/,
      ],
      ['testMode', { testMode: 42 }, /"testMode" must be a boolean/],
      ['timeout (NaN)', { timeout: Number.NaN }, /"timeout" must be a positive finite number/],
      ['timeout (zero)', { timeout: 0 }, /"timeout" must be a positive finite number/],
      ['timeout (negative)', { timeout: -100 }, /"timeout" must be a positive finite number/],
      [
        'timeout (Infinity)',
        { timeout: Number.POSITIVE_INFINITY },
        /"timeout" must be a positive finite number/,
      ],
      ['whiteLabeling (primitive)', { whiteLabeling: 42 }, /"whiteLabeling" must be an object/],
      ['whiteLabeling (array)', { whiteLabeling: [] }, /"whiteLabeling" must be an object/],
    ])('validates %s', (_name, options, expectedError) => {
      expect(() => openClientWithInvalidOptions(options)).toThrow(expectedError);
    });

    test.each([
      ['client ID', undefined, 'client_id', mockGuid],
      ['debug mode', { debug: true }, 'debug', '1'],
      ['package version', undefined, 'js_version', pkg.version],
      ['parent URL', undefined, 'parent_url', document.location.href],
      ['locale', { locale: 'zh-CN' }, 'user_culture', 'zh-CN'],
      [
        'redirect URL',
        { redirectTo: 'http://example.com/' },
        'redirect_url',
        'http://example.com/',
      ],
      ['test mode', { testMode: true }, 'skip_domain_verification', '1'],
      [
        'deprecated test mode alias',
        { skipDomainVerification: true },
        'skip_domain_verification',
        '1',
      ],
      [
        'white-labeling options',
        { whiteLabeling },
        'white_labeling_options',
        JSON.stringify(whiteLabeling),
      ],
    ])('sets the %s query parameter', (_name, options, parameter, expectedValue) => {
      const url = openClient(mockSignURL, options);

      expect(url.searchParams.get(parameter)).toBe(expectedValue);
    });

    test('omits the locale when none is provided', () => {
      const url = openClient();

      expect(url.searchParams.has('user_culture')).toBe(false);
    });

    test('accepts a locale that is not in the library constants', () => {
      const url = openClient(mockSignURL, { locale: 'future-LOCALE' });

      expect(url.searchParams.get('user_culture')).toBe('future-LOCALE');
    });

    test('treats an empty locale as omitted', () => {
      const url = openClient(mockSignURL, { locale: '' });

      expect(url.searchParams.has('user_culture')).toBe(false);
    });

    test('preserves an empty redirect URL', () => {
      const url = openClient(mockSignURL, { redirectTo: '' });

      expect(url.searchParams.get('redirect_url')).toBe('');
    });

    test.each(['iframeTitle', 'dialogLabel', 'closeButtonLabel'])(
      'requires %s to be non-empty when supplied',
      (option) => {
        expect(() => openClient(mockSignURL, { [option]: '' })).toThrow(
          new RegExp(`"${option}" must not be empty`),
        );
        expect(() => openClient(mockSignURL, { [option]: '   ' })).toThrow(
          new RegExp(`"${option}" must not be empty`),
        );
      },
    );

    test('disables domain-verification bypass by default', () => {
      const url = openClient();

      expect(url.searchParams.get('skip_domain_verification')).toBe('0');
    });

    test('prefers testMode when both names are set for the same session', () => {
      const url = openClient(mockSignURL, {
        testMode: false,
        skipDomainVerification: true,
      });

      expect(url.searchParams.get('skip_domain_verification')).toBe('0');
    });

    test('allows the per-open alias to override a constructor testMode', () => {
      client = new DropboxSign({ clientId: mockGuid, testMode: true });

      const url = openClient(mockSignURL, { skipDomainVerification: false });

      expect(url.searchParams.get('skip_domain_verification')).toBe('0');
    });

    test('allows per-open testMode to override the constructor alias', () => {
      client = new DropboxSign({ clientId: mockGuid, skipDomainVerification: true });

      const url = openClient(mockSignURL, { testMode: false });

      expect(url.searchParams.get('skip_domain_verification')).toBe('0');
    });

    test('preserves product tokens and replaces SDK-owned query parameters', () => {
      const inputUrl = new URL(mockSignURL);
      inputUrl.searchParams.append('client_id', 'caller-value');
      inputUrl.searchParams.append('debug', '1');

      const url = openClient(inputUrl.href);

      expect(url.searchParams.get('signature_id')).toBe(mockGuid);
      expect(url.searchParams.getAll('client_id')).toEqual([mockGuid]);
      expect(url.searchParams.getAll('debug')).toEqual(['0']);
    });
  });

  describe('close()', () => {
    test('closes when the close button is clicked', () => {
      const onClose = vi.fn();
      client.once(eventTypes.CLOSE, onClose);
      openClient(mockRequestURL);

      fireEvent.click(within(client.element!).getByRole('button', { name: 'Close' }));

      expect(onClose).toHaveBeenCalledOnce();
      expect(client.isOpen).toBe(false);
    });

    test('closes only once', () => {
      const onClose = vi.fn();
      client.on(eventTypes.CLOSE, onClose);
      openClient();

      client.close();
      client.close();
      client.close();

      expect(onClose).toHaveBeenCalledOnce();
    });

    test('removes modal markup from the DOM', () => {
      openClient();

      client.close();

      expect(within(document.body).queryByTitle('Dropbox Sign Embedded')).toBeNull();
    });

    test('removes inline markup from its container', () => {
      const container = document.createElement('div');
      openClient(mockSignURL, { container });

      client.close();

      expect(within(container).queryByTitle('Dropbox Sign Embedded')).toBeNull();
    });
  });

  describe('viewport', () => {
    const addViewport = (content: string) => {
      const viewport = document.createElement('meta');
      viewport.name = 'viewport';
      viewport.content = content;
      document.head.appendChild(viewport);
      return viewport;
    };

    test.each([
      ['', 'maximum-scale=1'],
      ['width=device-width', 'width=device-width,maximum-scale=1'],
      ['width=device-width, maximum-scale=10', 'width=device-width,maximum-scale=1'],
      ['width=device-width, maximum-scale=2', 'width=device-width,maximum-scale=1'],
    ])('sets maximum-scale=1 for viewport %j and restores it', (content, expected) => {
      const viewport = addViewport(content);

      openClient(mockSignURL, { allowViewportOverride: true });
      expect(viewport.content).toBe(expected);

      client.close();
      expect(viewport.content).toBe(content);
    });

    test('leaves an existing maximum scale unchanged', () => {
      const content = 'width=device-width,maximum-scale=1';
      const viewport = addViewport(content);

      openClient(mockSignURL, { allowViewportOverride: true });
      client.close();

      expect(viewport.content).toBe(content);
    });

    test('allows viewport override when the page has no viewport element', () => {
      expect(() => openClient(mockSignURL, { allowViewportOverride: true })).not.toThrow();
    });

    test('restores the viewport only after the last overlapping session closes', () => {
      const viewport = addViewport('width=device-width');
      const second = new DropboxSign({ clientId: mockGuid });

      openClient(mockSignURL, { allowViewportOverride: true });
      second.open(mockSignURL, { allowViewportOverride: true });
      expect(viewport.content).toBe('width=device-width,maximum-scale=1');

      client.close();
      expect(viewport.content).toBe('width=device-width,maximum-scale=1');

      second.close();
      expect(viewport.content).toBe('width=device-width');
    });

    test('removes content attribute on close if the viewport originally had none', () => {
      const viewport = document.createElement('meta');
      viewport.name = 'viewport';
      document.head.appendChild(viewport);

      openClient(mockSignURL, { allowViewportOverride: true });
      expect(viewport.getAttribute('content')).toBe('maximum-scale=1');

      client.close();
      expect(viewport.hasAttribute('content')).toBe(false);
    });
  });

  describe('workflows', () => {
    const workflows = [
      ['signing', mockSignURL],
      ['requesting', mockRequestURL],
      ['templating', mockTemplateURL],
    ];

    test.each(workflows)('opens an embedded %s URL', (_name, url) => {
      const openedUrl = openClient(url);

      expect(openedUrl.pathname).toBe(new URL(url).pathname);
    });

    test.each([
      ['signing', mockSignURL, 'Sign document'],
      ['preparation', mockRequestURL, 'Prepare document'],
    ])('uses the default %s dialog label', (_name, url, expectedLabel) => {
      openClient(url);

      expect(within(client.element!).getByRole('dialog', { name: expectedLabel })).toBeInstanceOf(
        HTMLElement,
      );
    });

    test('does not infer the workflow from a redirect URL', () => {
      vi.useFakeTimers();
      openClient(mockRequestURL, {
        redirectTo: 'https://customer.example/embeddedSign/complete',
        timeout: 1,
      });

      vi.advanceTimersByTime(1);

      expect(
        within(client.element!).getByRole('dialog', { name: 'Prepare document' }),
      ).toBeInstanceOf(HTMLElement);
      expect(window.alert).not.toHaveBeenCalled();
      expect(client.isOpen).toBe(true);
    });

    test('uses accessible modal semantics and custom labels', () => {
      openClient(mockSignURL, {
        iframeTitle: 'Agreement document',
        dialogLabel: 'Review agreement',
        closeButtonLabel: 'Close agreement',
      });

      const view = within(client.element!);
      const dialog = view.getByRole('dialog', { name: 'Review agreement' });
      expect(dialog.getAttribute('aria-label')).toBe('Review agreement');
      expect(dialog.hasAttribute(signDataAttributes.MODAL)).toBe(true);
      expect(dialog.hasAttribute('aria-modal')).toBe(false);
      const overlay = client.element!.querySelector(`[${signDataAttributes.MODAL_OVERLAY}]`);
      expect(overlay?.getAttribute('aria-hidden')).toBe('true');
      expect(view.getByTitle('Agreement document')).toBe(client.iFrame);
      expect(
        view
          .getByRole('button', { name: 'Close agreement' })
          .hasAttribute(signDataAttributes.MODAL_CLOSE_BUTTON),
      ).toBe(true);
    });

    test('shows the close button by default', () => {
      openClient();

      expect(within(client.element!).getByRole('button', { name: 'Close' })).toBeInstanceOf(
        HTMLButtonElement,
      );
    });

    test('omits the close button when cancellation is disabled', () => {
      openClient(mockSignURL, { allowCancel: false });

      expect(within(client.element!).queryByRole('button', { name: 'Close' })).toBeNull();
    });

    test('ignores an unsupported message without throwing', () => {
      openClient();

      expect(() =>
        dispatchMessage({
          type: 'hellosign:fakemessage',
          payload: { signatureId: mockGuid },
        }),
      ).not.toThrow();
      expect(client.isOpen).toBe(true);
    });

    test.each([null, {}, 'not a message'])('ignores malformed message data: %j', (message) => {
      const listener = vi.fn();
      client.on(eventTypes.MESSAGE, listener);
      openClient();

      dispatchMessage(message);

      expect(listener).not.toHaveBeenCalled();
      expect(client.isOpen).toBe(true);
    });

    test('ignores messages from a different origin', () => {
      const listener = vi.fn();
      client.on(eventTypes.MESSAGE, listener);
      openClient();

      dispatchMessage(
        { type: messageTypes.APP_INITIALIZE },
        { origin: 'https://example.com', source: client.iFrame!.contentWindow! },
      );

      expect(listener).not.toHaveBeenCalled();
      expect(client.isReady).toBe(false);
    });

    test('ignores same-origin messages from another window', () => {
      const listener = vi.fn();
      client.on(eventTypes.MESSAGE, listener);
      openClient();

      dispatchMessage({ type: messageTypes.APP_INITIALIZE }, { source: window });

      expect(listener).not.toHaveBeenCalled();
      expect(client.isReady).toBe(false);
    });

    test('ignores same-origin messages from a replaced iframe', () => {
      openClient();
      const staleSource = client.iFrame!.contentWindow!;
      openClient();
      const listener = vi.fn();
      client.on(eventTypes.MESSAGE, listener);

      dispatchMessage({ type: messageTypes.APP_INITIALIZE }, { source: staleSource });

      expect(listener).not.toHaveBeenCalled();
      expect(client.isReady).toBe(false);
    });

    test('emits an initialization timeout error and closes without alerting', () => {
      vi.useFakeTimers();
      const events: string[] = [];
      client.on(eventTypes.ERROR, (payload) => events.push(`error:${payload.code}`));
      client.on(eventTypes.CLOSE, () => events.push('close'));
      openClient(mockSignURL, { timeout: 2_000 });

      vi.advanceTimersByTime(2_000);

      expect(window.alert).not.toHaveBeenCalled();
      expect(events).toEqual(['error:initialization_timeout', 'close']);
      expect(client.isOpen).toBe(false);
    });

    test('closes cleanly on timeout even if the iframe window is gone', () => {
      vi.useFakeTimers();
      const onError = vi.fn();
      const onClose = vi.fn();
      client.on(eventTypes.ERROR, onError);
      client.on(eventTypes.CLOSE, onClose);
      openClient(mockSignURL, { timeout: 1 });
      Object.defineProperty(client.iFrame!, 'contentWindow', { value: null });

      expect(() => vi.advanceTimersByTime(1)).not.toThrow();
      expect(onError).toHaveBeenCalledWith({ code: 'initialization_timeout' });
      expect(onClose).toHaveBeenCalledOnce();
      expect(client.isOpen).toBe(false);
    });

    test('keeps a replacement session opened from a timeout error listener', () => {
      vi.useFakeTimers();
      const nextUrl = `${mockSignURL}&attempt=2`;
      client.once(eventTypes.ERROR, () => client.open(nextUrl));
      openClient(mockSignURL, { timeout: 1_000 });

      vi.advanceTimersByTime(1_000);

      expect(client.isOpen).toBe(true);
      expect(client.iFrame?.src).toContain('attempt=2');
    });

    test('asks the ready iframe to handle a close request', () => {
      const iframeUrl = openClient();
      const postMessage = vi.spyOn(client.iFrame!.contentWindow!, 'postMessage');
      dispatchMessage({ type: messageTypes.APP_INITIALIZE });
      postMessage.mockClear();

      fireEvent.click(within(client.element!).getByRole('button', { name: 'Close' }));

      expect(postMessage).toHaveBeenCalledWith(
        { type: messageTypes.USER_CANCEL_REQUEST },
        iframeUrl.href,
      );
      expect(client.isOpen).toBe(true);
    });

    test('closes with an error when the iframe does not answer a close request', () => {
      vi.useFakeTimers();
      const events: string[] = [];
      client.on(eventTypes.ERROR, (payload) => events.push(`error:${payload.code}`));
      client.on(eventTypes.CLOSE, () => events.push('close'));
      openClient();
      dispatchMessage({ type: messageTypes.APP_INITIALIZE });
      const closeButton = within(client.element!).getByRole('button', { name: 'Close' });

      fireEvent.click(closeButton);
      fireEvent.click(closeButton);
      vi.advanceTimersByTime(2_999);
      expect(client.isOpen).toBe(true);

      vi.advanceTimersByTime(1);
      expect(events).toEqual(['error:cancel_request_timeout', 'close']);
      expect(client.isOpen).toBe(false);
    });

    test('does not report a close request timeout when the iframe answers', () => {
      vi.useFakeTimers();
      const onError = vi.fn();
      client.on(eventTypes.ERROR, onError);
      openClient();
      dispatchMessage({ type: messageTypes.APP_INITIALIZE });

      fireEvent.click(within(client.element!).getByRole('button', { name: 'Close' }));
      dispatchMessage({ type: messageTypes.USER_CANCEL_REQUEST });
      openClient();
      vi.advanceTimersByTime(3_000);

      expect(onError).not.toHaveBeenCalled();
      expect(client.isOpen).toBe(true);
    });

    test('closes immediately on close button click if the iframe window is gone', () => {
      vi.useFakeTimers();
      const onError = vi.fn();
      const onClose = vi.fn();
      client.on(eventTypes.ERROR, onError);
      client.on(eventTypes.CLOSE, onClose);
      openClient();
      dispatchMessage({ type: messageTypes.APP_INITIALIZE });
      Object.defineProperty(client.iFrame!, 'contentWindow', { value: null });

      fireEvent.click(within(client.element!).getByRole('button', { name: 'Close' }));
      vi.advanceTimersByTime(3_000);

      expect(onClose).toHaveBeenCalledOnce();
      expect(onError).not.toHaveBeenCalled();
      expect(client.isOpen).toBe(false);
    });

    test('closes on timeout even if an error listener throws', () => {
      vi.useFakeTimers();
      client.on(eventTypes.ERROR, () => {
        throw new Error('listener failed');
      });
      openClient(mockSignURL, { timeout: 1 });

      expect(() => vi.advanceTimersByTime(1)).toThrow('listener failed');
      expect(client.isOpen).toBe(false);
    });

    test('ignores duplicate initialization messages', () => {
      const onReady = vi.fn();
      client.on(eventTypes.READY, onReady);
      openClient();
      const postMessage = vi.spyOn(client.iFrame!.contentWindow!, 'postMessage');

      dispatchMessage({ type: messageTypes.APP_INITIALIZE });
      dispatchMessage({ type: messageTypes.APP_INITIALIZE });

      expect(onReady).toHaveBeenCalledOnce();
      expect(postMessage).toHaveBeenCalledTimes(1);
    });

    test('logs v1 string messages at info and non-string unsupported messages at warn', () => {
      const info = vi.spyOn(console, 'info').mockImplementation(() => {});
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      client = new DropboxSign({ clientId: mockGuid, logLevel: 'warn' });
      openClient();

      dispatchMessage('initialize');
      expect(warn).not.toHaveBeenCalled();

      dispatchMessage({ not: 'a hellosign message' });
      expect(warn).toHaveBeenCalledOnce();

      client.close();
      client = new DropboxSign({ clientId: mockGuid, logLevel: 'info' });
      openClient();
      info.mockClear();

      dispatchMessage('initialize');
      expect(info).toHaveBeenCalledWith(
        expect.stringContaining(':info]'),
        'ignored non-v2 message',
        'initialize',
      );
    });

    test('closes directly and clears beforeunload after template creation', () => {
      const removeEventListener = vi.spyOn(window, 'removeEventListener');
      openClient(mockTemplateURL);
      const postMessage = vi.spyOn(client.iFrame!.contentWindow!, 'postMessage');
      dispatchMessage({ type: messageTypes.APP_INITIALIZE });
      postMessage.mockClear();

      dispatchMessage({
        type: messageTypes.USER_CREATE_TEMPLATE,
        payload: {
          success: true,
          templateId: mockGuid,
          templateStatusId: mockGuid,
          templateInfo: {
            message: 'Example message',
            title: 'Example title',
            signerRoles: [{ name: 'Signer', order: 0 }],
            ccRoles: [],
          },
        },
      });

      expect(removeEventListener).toHaveBeenCalledWith('beforeunload', expect.any(Function));

      fireEvent.click(within(client.element!).getByRole('button', { name: 'Close' }));

      expect(postMessage).not.toHaveBeenCalled();
      expect(client.isOpen).toBe(false);
    });

    test.each([
      [
        'decline',
        messageTypes.USER_DECLINE_REQUEST,
        { signatureId: mockGuid, reason: 'Example reason' },
      ],
      [
        'reassign',
        messageTypes.USER_REASSIGN_REQUEST,
        {
          signatureId: mockGuid,
          name: 'Alice',
          email: 'alice@example.com',
          reason: 'Example reason',
        },
      ],
    ])(
      'clears beforeunload after %s while still asking the iframe to handle modal close',
      (_name, messageType, payload) => {
        const removeEventListener = vi.spyOn(window, 'removeEventListener');
        const iframeUrl = openClient();
        const postMessage = vi.spyOn(client.iFrame!.contentWindow!, 'postMessage');
        dispatchMessage({ type: messageTypes.APP_INITIALIZE });
        postMessage.mockClear();

        dispatchMessage({ type: messageType, payload });

        expect(removeEventListener).toHaveBeenCalledWith('beforeunload', expect.any(Function));

        fireEvent.click(within(client.element!).getByRole('button', { name: 'Close' }));

        expect(postMessage).toHaveBeenCalledWith(
          { type: messageTypes.USER_CANCEL_REQUEST },
          iframeUrl.href,
        );
        expect(client.isOpen).toBe(true);
      },
    );

    test('closes directly after the signing event', () => {
      openClient();
      dispatchMessage({ type: messageTypes.APP_INITIALIZE });
      dispatchMessage({
        type: messageTypes.USER_SIGN_REQUEST,
        payload: { signatureId: mockGuid },
      });

      fireEvent.click(within(client.element!).getByRole('button', { name: 'Close' }));

      expect(client.isOpen).toBe(false);
    });

    test('prevents unload only while the client is ready', () => {
      const addEventListener = vi.spyOn(window, 'addEventListener');
      openClient();
      dispatchMessage({ type: messageTypes.APP_INITIALIZE });
      const beforeUnload = addEventListener.mock.calls.find(
        ([event]) => event === 'beforeunload',
      )?.[1];
      if (typeof beforeUnload !== 'function') {
        throw new Error('Expected a beforeunload listener');
      }
      const readyEvent = new Event('beforeunload', { cancelable: true });

      beforeUnload(readyEvent);
      expect(readyEvent.defaultPrevented).toBe(true);

      client.close();
      const closedEvent = new Event('beforeunload', { cancelable: true });
      beforeUnload(closedEvent);
      expect(closedEvent.defaultPrevented).toBe(false);
    });

    test('emits errors from the embedded app', () => {
      const onError = vi.fn();
      const payload = { signatureId: mockGuid, code: 'bad_request' };
      client.once(eventTypes.ERROR, onError);
      openClient();

      dispatchMessage({ type: messageTypes.APP_ERROR, payload });

      expect(onError).toHaveBeenCalledWith(payload);
    });

    test('emits the raw message before handling it', () => {
      const onMessage = vi.fn();
      const message = {
        type: messageTypes.APP_INITIALIZE,
        payload: { signatureId: mockGuid },
      };
      client.once(eventTypes.MESSAGE, onMessage);
      openClient();

      dispatchMessage(message);

      expect(onMessage).toHaveBeenCalledWith(message);
    });

    test.each([
      [
        'sign',
        mockSignURL,
        eventTypes.SIGN,
        messageTypes.USER_SIGN_REQUEST,
        { signatureId: mockGuid },
      ],
      [
        'reassign',
        mockSignURL,
        eventTypes.REASSIGN,
        messageTypes.USER_REASSIGN_REQUEST,
        {
          signatureId: mockGuid,
          name: 'Alice',
          email: 'alice@example.com',
          reason: 'Example reason',
        },
      ],
      [
        'decline',
        mockSignURL,
        eventTypes.DECLINE,
        messageTypes.USER_DECLINE_REQUEST,
        { signatureId: mockGuid, reason: 'Example reason' },
      ],
      [
        'send',
        mockRequestURL,
        eventTypes.SEND,
        messageTypes.USER_SEND_REQUEST,
        {
          signatureRequestId: mockGuid,
          signatureRequestInfo: {
            title: 'Example title',
            message: 'Example message',
            signatures: [
              {
                signer_name: 'Alice',
                signer_email_address: 'alice@example.com',
                order: 0,
              },
            ],
            ccEmailAddresses: [],
          },
        },
      ],
      [
        'createTemplate',
        mockTemplateURL,
        eventTypes.CREATE_TEMPLATE,
        messageTypes.USER_CREATE_TEMPLATE,
        {
          templateId: mockGuid,
          templateInfo: {
            message: 'Example message',
            title: 'Example title',
            signerRoles: [{ name: 'Signer', order: 0 }],
            ccRoles: [],
          },
        },
      ],
    ])('emits %s from its matching message', (_name, url, eventType, messageType, payload) => {
      const listener = vi.fn();
      client.once(eventType, listener);
      openClient(url);

      dispatchMessage({ type: messageType, payload });

      expect(listener).toHaveBeenCalledOnce();
      expect(listener).toHaveBeenCalledWith(payload);
    });

    test('emits finish without a payload', () => {
      const onFinish = vi.fn();
      client.once(eventTypes.FINISH, onFinish);
      openClient();

      dispatchMessage({ type: messageTypes.USER_FINISH_REQUEST });

      expect(onFinish).toHaveBeenCalledOnce();
      expect(onFinish).toHaveBeenCalledWith();
    });

    test.each([
      ['canceled', messageTypes.USER_CANCEL_REQUEST],
      ['finished', messageTypes.USER_FINISH_REQUEST],
    ])('closes when a signing request is %s', (_name, messageType) => {
      const onClose = vi.fn();
      client.once(eventTypes.CLOSE, onClose);
      openClient();

      dispatchMessage({ type: messageType });

      expect(onClose).toHaveBeenCalledOnce();
      expect(client.isOpen).toBe(false);
    });

    test.each([
      ['cancel', eventTypes.CANCEL, messageTypes.USER_CANCEL_REQUEST],
      ['finish', eventTypes.FINISH, messageTypes.USER_FINISH_REQUEST],
    ])('closes even if a %s listener throws', (_name, eventType, messageType) => {
      const reported: unknown[] = [];
      // jsdom reports listener exceptions from dispatchEvent as window errors.
      const onWindowError = (event: globalThis.ErrorEvent) => {
        event.preventDefault();
        reported.push(event.error);
      };
      window.addEventListener('error', onWindowError);
      client.on(eventType, () => {
        throw new Error('listener failed');
      });
      openClient();

      dispatchMessage({ type: messageType });
      window.removeEventListener('error', onWindowError);

      expect(client.isOpen).toBe(false);
      expect(reported).toEqual([new Error('listener failed')]);
    });

    test.each([
      ['cancel', eventTypes.CANCEL, messageTypes.USER_CANCEL_REQUEST],
      ['finish', eventTypes.FINISH, messageTypes.USER_FINISH_REQUEST],
    ])(
      'keeps a replacement session opened inside a %s listener',
      (_name, eventType, messageType) => {
        const nextUrl = `${mockSignURL}&doc=2`;
        client.once(eventType, () => client.open(nextUrl));
        openClient();

        dispatchMessage({ type: messageType });

        expect(client.isOpen).toBe(true);
        expect(client.iFrame?.src).toContain('doc=2');
      },
    );

    test('stops delegating a message when a message listener closes the session', () => {
      const onReady = vi.fn();
      client.on(eventTypes.READY, onReady);
      client.once(eventTypes.MESSAGE, () => client.close());
      openClient();

      expect(() => dispatchMessage({ type: messageTypes.APP_INITIALIZE })).not.toThrow();
      expect(client.isOpen).toBe(false);
      expect(client.isReady).toBe(false);
      expect(onReady).not.toHaveBeenCalled();
    });

    test('does not delegate a stale message onto a session opened in a message listener', () => {
      const nextUrl = `${mockSignURL}&doc=2`;
      const onReady = vi.fn();
      client.on(eventTypes.READY, onReady);
      client.once(eventTypes.MESSAGE, () => client.open(nextUrl));
      openClient();

      dispatchMessage({ type: messageTypes.APP_INITIALIZE });

      expect(client.isOpen).toBe(true);
      expect(client.iFrame?.src).toContain('doc=2');
      expect(client.isReady).toBe(false);
      expect(onReady).not.toHaveBeenCalled();
    });

    test('responds to domain verification requests with only the token', () => {
      const iframeUrl = openClient();
      const postMessage = vi.spyOn(client.iFrame!.contentWindow!, 'postMessage');

      dispatchMessage({
        type: messageTypes.APP_VERIFY_DOMAIN_REQUEST,
        payload: { token: 'abc123', reflected: 'no' },
      });

      expect(postMessage).toHaveBeenCalledWith(
        {
          type: messageTypes.APP_VERIFY_DOMAIN_RESPONSE,
          payload: { token: 'abc123' },
        },
        iframeUrl.href,
      );
    });

    test.each([undefined, null, {}, { token: 42 }])(
      'ignores a malformed domain verification payload: %j',
      (payload) => {
        openClient();
        const postMessage = vi.spyOn(client.iFrame!.contentWindow!, 'postMessage');

        dispatchMessage({
          type: messageTypes.APP_VERIFY_DOMAIN_REQUEST,
          payload,
        });

        expect(postMessage).not.toHaveBeenCalled();
      },
    );
  });
});
