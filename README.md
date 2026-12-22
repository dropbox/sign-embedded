# @dropbox/sign-embedded

Embed Dropbox Sign signing, requesting, and template workflows in your web application. Includes
TypeScript types and has zero runtime dependencies.

> **Alpha prerelease:** Version 3 is in alpha while we gather feedback. Existing
> `hellosign-embedded` v2 installations are unaffected. Report bugs or feedback in
> [GitHub Issues](https://github.com/dropbox/sign-embedded/issues).

## Install

```sh
npm install @dropbox/sign-embedded@alpha
# or
yarn add @dropbox/sign-embedded@alpha
```

## Basic use

Create a client with your Dropbox Sign API app client ID, register event listeners, and open an
embedded URL from the Dropbox Sign API:

```ts
import { DropboxSign, eventTypes } from '@dropbox/sign-embedded';

import '@dropbox/sign-embedded/styles.css';

const client = new DropboxSign({
  clientId: 'your API app client ID',
});

client.on(eventTypes.SIGN, ({ signatureId }) => {
  console.log(`Signed: ${signatureId}`);
});

client.open(signUrl);
```

`clientId` is a public identifier. Generate the embedded URL (`sign_url`, `edit_url`, or
`claim_url`) on your server so your API key stays private, and pass only the URL to the browser.

Constructor options act as defaults. Options passed to `open()` override them for that session
only:

```ts
import { DropboxSign, locales } from '@dropbox/sign-embedded';

const client = new DropboxSign({
  clientId: 'your API app client ID',
  locale: locales.EN_US,
});

client.open(signUrl, { locale: locales.PL_PL });
```

You can also omit `clientId` from the constructor and pass it to each `open()` call instead. A
per-open `clientId` overrides any constructor default for that session without replacing it:

```ts
const client = new DropboxSign();

client.open(firstSignUrl, { clientId: 'first API app client ID' });
client.open(secondSignUrl, { clientId: 'second API app client ID' });
```

In TypeScript, if you annotate a shared options object with `: DropboxSignOptions`, `clientId`
widens to optional and `open()` will require it again. Use `satisfies DropboxSignOptions` (or
`DropboxSignOptions & { clientId: string }`) instead. Type a client with a default `clientId` as
`DropboxSign<string>`.

Use `testMode` to skip domain verification for requests created with `test_mode=1`.
`skipDomainVerification` still works as a deprecated alias. If both are set at the same level,
`testMode` wins, and `open()` options override constructor defaults.

Calling `open()` while a session is open closes the previous session first. Event listeners stay
registered across sessions; call `off()` to remove a listener.

`element`, `iFrame`, `isOpen`, and `isReady` are read-only. `element` and `iFrame` are `null` while
closed.

`on()` and `once()` accept an optional third `context` argument for `this` binding (ignored by
arrow functions). Duplicate listeners are kept.

### Options

All options below except `logLevel` can be passed to the constructor and overridden in `open()`:

| Option                   | Type                   | Default                                  | Description                                                                             |
| ------------------------ | ---------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------- |
| `clientId`               | `string`               | -                                        | Public Dropbox Sign API app client ID. Required in the constructor or each `open()`.    |
| `locale`                 | `Locale` (`string`)    | Browser language                         | Display language (e.g. `locales.EN_US`, `'pl-PL'`). Empty string is ignored.            |
| `redirectTo`             | `string`               | -                                        | Redirect URL after completing the workflow (overrides API request/draft setting).       |
| `allowCancel`            | `boolean`              | `true`                                   | Whether the user can cancel/close the modal before finishing.                           |
| `testMode`               | `boolean`              | `false`                                  | Skip domain verification for requests created with `test_mode=1`.                       |
| `skipDomainVerification` | `boolean`              | -                                        | Deprecated alias for `testMode`.                                                        |
| `debug`                  | `boolean`              | `false`                                  | Enables embedded signing product debug mode (separate from `logLevel`).                 |
| `timeout`                | `number`               | `30000`                                  | Milliseconds to wait for signing initialization before timing out (positive finite).    |
| `container`              | `HTMLElement`          | -                                        | Render inline inside this element instead of opening the default modal.                 |
| `allowViewportOverride`  | `boolean`              | `false`                                  | Temporarily add `maximum-scale=1` to an existing `<meta name="viewport">` while open.   |
| `whiteLabeling`          | `WhiteLabelingOptions` | -                                        | Per-request Premium Branding overrides (embedded signing only; snake_case color keys).  |
| `iframeTitle`            | `string`               | `'Dropbox Sign Embedded'`                | Accessible `title` attribute on the `<iframe>` (must be non-empty).                     |
| `dialogLabel`            | `string`               | `'Sign document'` / `'Prepare document'` | Accessible `aria-label` on the modal dialog (modal mode only; must be non-empty).       |
| `closeButtonLabel`       | `string`               | `'Close'`                                | Accessible `aria-label` on the modal close button (modal mode only; must be non-empty). |
| `logLevel`               | `LogLevel`             | `'off'`                                  | Constructor-only package console logging level: `'off'`, `'error'`, `'warn'`, `'info'`. |

## React

React 17, 18, and 19 apps can use `@dropbox/sign-embedded/react`. React is an optional peer
dependency; vanilla integrations do not need it.

```tsx
import { DropboxSignModal, DropboxSignInline } from '@dropbox/sign-embedded/react';

import '@dropbox/sign-embedded/styles.css';

// Render conditionally to open and close the default modal.
function SigningModal({ signUrl, onClose }: { signUrl: string; onClose: () => void }) {
  return (
    <DropboxSignModal
      url={signUrl}
      clientId="your API app client ID"
      testMode
      onSign={({ signatureId }) => console.log(`Signed: ${signatureId}`)}
      onClose={onClose}
    />
  );
}

// Inline mode has no modal UI. Give its container a height.
function SigningPage({ signUrl }: { signUrl: string }) {
  return (
    <DropboxSignInline
      url={signUrl}
      clientId="your API app client ID"
      className="signing-area"
      style={{ height: 600 }}
      iframeTitle="Sign your agreement"
      onError={({ code }) => console.error(code)}
    />
  );
}
```

Component behavior:

- **Props:** Both components require `url` and `clientId`, and accept all client options as props
  except `container`. `DropboxSignInline` omits modal-only `dialogLabel` and `closeButtonLabel`,
  and adds `className`, `style`, `containerProps`, and `ref` for its outer container.
- **Events:** Every client event has a matching callback prop (`onCancel`, `onClose`,
  `onCreateTemplate`, `onDecline`, `onError`, `onFinish`, `onMessage`, `onOpen`, `onReady`,
  `onReassign`, `onSend`, `onSign`). Updating callbacks does not reload the iframe. `onError`
  receives product/timeout errors; invalid configuration throws to React (catchable by an error
  boundary).
- **Lifecycle:** Mounting opens a session and unmounting closes it. Server rendering does not open
  a session, and the entry point includes `'use client'` for React Server Components.
- **Updates and reopening:** Changing `url` closes the current session and opens the new URL. Other
  option changes take effect on the next session. Once a session closes, it stays closed until `url`
  changes or the component remounts (change `key` with a fresh URL to restart). Use `onClose` to
  hide the modal in parent state, and `onCancel` to detect user cancellation.

For imperative control, use `useDropboxSign`:

```tsx
import { useDropboxSign } from '@dropbox/sign-embedded/react';
import { useRef } from 'react';

function SigningPanel({ signUrl }: { signUrl: string }) {
  const container = useRef<HTMLDivElement>(null);
  const { open, close, isOpen, isReady } = useDropboxSign({
    clientId: 'your API app client ID',
    testMode: true,
    onSign: ({ signatureId }) => console.log(`Signed: ${signatureId}`),
  });

  return (
    <>
      <button onClick={() => open(signUrl, { container: container.current! })}>Sign</button>
      {isOpen && !isReady && <span>Loading...</span>}
      {isOpen && <button onClick={close}>Close signing</button>}
      <div ref={container} style={{ height: 600 }} />
    </>
  );
}
```

- `open(url, options?)` opens on demand, closes any existing session first, and accepts per-session
  overrides. `open` and `close` keep stable references across renders.
- `isOpen` and `isReady` reflect the current session state. Unmounting closes any active session;
  calling a saved `open` after unmount throws.
- For inline mode, pass `container` to `open(signUrl, { container: ref.current! })` rather than to
  the hook defaults.
- You can omit `clientId` from the hook defaults and pass it to each `open()` call instead.
- Invalid configuration throws synchronously to the caller; runtime errors go to `onError`.

TypeScript types `DropboxSignModalProps`, `DropboxSignInlineProps`, `DropboxSignEventHandlers`,
`UseDropboxSignOptions`, and `DropboxSignControls` are exported from `@dropbox/sign-embedded/react`.

## Modal and inline modes

By default, `open()` renders a modal appended to `document.body`. Pass an `HTMLElement` as
`container` to render inline instead:

```ts
client.open(signUrl, {
  container: document.querySelector('#sign-here')!,
});
```

Import `@dropbox/sign-embedded/styles.css` for the default styles, or omit it if you write your own.
Load custom overrides after the package stylesheet when using equal specificity. Neither JavaScript
build injects CSS.

For a script-tag integration, serve `dist/styles.css` and `dist/sign-embedded.umd.js` (or load them
from a CDN):

```html
<link rel="stylesheet" href="/assets/styles.css" />
<script src="/assets/sign-embedded.umd.js"></script>
<script>
  const client = new DropboxSignEmbedded.DropboxSign({ clientId: 'your API app client ID' });
  client.open(signUrl);
</script>
```

Customize accessible labels with `iframeTitle`, `dialogLabel`, and `closeButtonLabel` (all must be
non-empty). The modal uses `role="dialog"`, but does not set `aria-modal`, trap focus, or close on
Escape, so your app keeps control of focus management.

`signClassnames` and `signDataAttributes` export selectors for the root, iframe, modal, overlay, and
close button. `client.element` points to the root element for the current session. Prefer CSS custom
properties for visual overrides:

```css
[data-dropbox-sign-container] {
  --dropbox-sign-embedded-overlay-color: rgb(0 0 0 / 65%);
  --dropbox-sign-embedded-surface-radius: 12px;
  --dropbox-sign-embedded-surface-shadow: 0 16px 48px rgb(0 0 0 / 20%);
  --dropbox-sign-embedded-close-background: rgb(240 244 255);
}
```

Because the modal appends to `document.body` (including with `DropboxSignModal`), define
`--dropbox-sign-embedded-*` variables on `:root`, `body`, or `[data-dropbox-sign-container]` rather
than on a nested wrapper element.

| Area         | CSS custom properties                                                                                                                                                                                                                                                  |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stacking     | `--dropbox-sign-embedded-z-index`                                                                                                                                                                                                                                      |
| Overlay      | `--dropbox-sign-embedded-overlay-color`                                                                                                                                                                                                                                |
| Surface      | `--dropbox-sign-embedded-surface-color`, `--dropbox-sign-embedded-surface-radius`, `--dropbox-sign-embedded-surface-shadow`                                                                                                                                            |
| Iframe       | `--dropbox-sign-embedded-iframe-background`                                                                                                                                                                                                                            |
| Close button | `--dropbox-sign-embedded-close-color`, `--dropbox-sign-embedded-close-background`, `--dropbox-sign-embedded-close-hover-background`, `--dropbox-sign-embedded-close-active-background`, `--dropbox-sign-embedded-close-radius`, `--dropbox-sign-embedded-close-shadow` |
| Focus        | `--dropbox-sign-embedded-focus-ring`                                                                                                                                                                                                                                   |
| Motion       | `--dropbox-sign-embedded-enter-duration`, `--dropbox-sign-embedded-enter-easing`, `--dropbox-sign-embedded-interaction-duration`, `--dropbox-sign-embedded-interaction-easing`                                                                                         |

Unless set, the close button background follows the surface color, and its hover and active
backgrounds are tints of the close color over it.

## Lifecycle and events

`open()` mounts the iframe and emits `open`. Wait for `ready` before assuming the embedded app has
finished initializing:

```ts
client.once(eventTypes.READY, () => {
  console.log('Embedded app ready');
});

client.open(signUrl);
```

| Event            | Payload                                                                          | Meaning                                                                         |
| ---------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `open`           | `{ url }`                                                                        | The iframe was mounted.                                                         |
| `ready`          | none                                                                             | The embedded app finished initializing.                                         |
| `sign`           | `{ signatureId }`                                                                | The signer completed signing.                                                   |
| `send`           | `{ success, signatureRequestId, signatureRequestInfo }`                          | The requester sent a signature request (`signatures[]` uses snake_case fields). |
| `decline`        | `{ signatureId, reason }`                                                        | The signer declined the request.                                                |
| `reassign`       | `{ signatureId, name, email, reason }`                                           | The signer reassigned the request.                                              |
| `createTemplate` | `{ success, templateId, templateStatusId, templateInfo }` or `{ template_guid }` | A template was submitted for processing. It might not be ready immediately.     |
| `finish`         | none                                                                             | The flow ended without cancellation. This alone does not mean it was signed.    |
| `cancel`         | none                                                                             | The user canceled the flow; `close` follows.                                    |
| `close`          | none                                                                             | The iframe was removed and client state was reset.                              |
| `error`          | `{ code, signatureId? }`                                                         | The embedded app reported an error (stays open), or a timeout occurred.         |
| `message`        | `{ type: \`hellosign:${string}\`, payload? }`                                    | A raw `hellosign:` message arrived from the active iframe.                      |

Because `createTemplate` can arrive in two shapes, narrow it before reading fields:

```ts
client.on(eventTypes.CREATE_TEMPLATE, (event) => {
  const id = 'templateId' in event ? event.templateId : event.template_guid;
  console.log(`Template created: ${id}`);
});
```

- Clicking the modal close button asks the embedded app to cancel. If the app does not reply within
  3 seconds, the client emits `error` with `{ code: 'cancel_request_timeout' }` and closes. Calling
  `close()` directly closes immediately without emitting `cancel`, and is safe to call more than
  once.
- If a `cancel`, `finish`, or timeout `error` listener throws, the client still closes before
  rethrowing the error.
- After `ready`, the client registers a browser `beforeunload` warning until `sign`, `send`,
  `createTemplate`, `decline`, `reassign`, or `close`. The browser controls the prompt UI and text.
- The initialization `timeout` applies only to embedded signing URLs. On timeout, the client emits
  `error` with `{ code: 'initialization_timeout' }` and closes without showing `window.alert()`.
- Client-side events are for updating the UI, not for persisting state. Use Dropbox Sign webhooks
  (callbacks) on your server for authoritative status updates.

## Security and URL lifetime

`open()` requires an `https:` URL. Pass only an embedded URL returned by the Dropbox Sign API. The
client verifies each incoming message's origin and requires it to come from the active iframe window
before emitting events. The raw `message` event passes through all `hellosign:` messages without
validating their payloads.

Embedded signing URLs are temporary and expire after access, so generate them only when the signer
is ready. Production apps also need domain restrictions and API app approval configured in Dropbox
Sign.

## Logging

Use the constructor-only `logLevel` option to enable console logs from this package:

```ts
const client = new DropboxSign({
  clientId: 'your API app client ID',
  logLevel: 'warn',
});
```

`debug` is separate and controls embedded signing product debug mode. V3 does not read
`localStorage.debug = 'hellosign-embedded:*'`.

## Browser and server support

Both the ESM and UMD builds support Chrome 111+, Edge 111+, Firefox 114+, Safari 16.4+, and iOS
Safari 16.4+. Internet Explorer is not supported, and no polyfills are bundled. The Dropbox Sign app
loaded inside the iframe has its own browser requirements.

Importing the package and constructing `DropboxSign` work on the server. `open()` is browser-only,
so call it after mount or from a browser event handler (for example in a Next.js Client Component,
client-only code in TanStack Start, or a `.client` plugin / `<ClientOnly>` in Nuxt).

## Migrating from `hellosign-embedded`

The recommended way to migrate (from either v1 or v2) is using the bundled AI coding-agent
migration skills. After installing `@dropbox/sign-embedded`, add them to your coding agent:

```sh
npx skills add ./node_modules/@dropbox/sign-embedded
```

The v2 skill runs the bundled codemod and walks through the remaining manual and runtime changes;
the v1 skill handles the full rewrite.

If you are migrating manually, install `@dropbox/sign-embedded` and remove `hellosign-embedded` and
`@types/hellosign-embedded`. Main v2 to v3 breaking changes:

- **Package and exports:** Use `import { DropboxSign } from '@dropbox/sign-embedded'` (no default
  export). Statics (`events`, `messages`, `classNames`, `locales`) are now named exports
  (`eventTypes`, `messageTypes`, `signClassnames`, `locales`).
- **Explicit stylesheet:** Import `@dropbox/sign-embedded/styles.css` (or link `dist/styles.css`
  for UMD); JavaScript builds do not inject CSS.
- **ESM and UMD only:** No CommonJS build. The UMD global is now `window.DropboxSignEmbedded`
  (`DropboxSignEmbedded.DropboxSign`).
- **HTTPS required:** `open()` rejects non-HTTPS URLs.
- **Removed options and legacy logging:** Removed `finalButtonText`, `hideHeader`,
  `requestingEmail`, and `localStorage.debug` (use constructor `logLevel` instead).

For v2 codebases, after installing `@dropbox/sign-embedded`, run the bundled codemod on your source
directories:

```sh
npx sign-embedded-migrate src
```

It rewrites imports, statics, types, and renamed or removed options, and adds the stylesheet import
outside test files. Pass `--styles=false` to skip adding the stylesheet import, or `--dry` to
preview changes. Each `REP` line marks a change to handle manually.

If you run Jest in CommonJS mode, map `.css` imports and allow Jest to transform this package:

```js
// jest.config.js
module.exports = {
  moduleNameMapper: {
    '\\.css$': 'identity-obj-proxy',
  },
  transformIgnorePatterns: ['/node_modules/(?!@dropbox/sign-embedded/)'],
};
```

## Contributing

External contributions are subject to the
[Dropbox Contributor License Agreement](https://opensource.dropbox.com/cla/). The CLA assistant
bot asks you to sign it when you open your first pull request.

## License

Copyright (c) 2026 Dropbox, Inc.

Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file except
in compliance with the License. You may obtain a copy of the License at

http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software distributed under the License
is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express
or implied. See the License for the specific language governing permissions and limitations under
the License.
