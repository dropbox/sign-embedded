# Changelog

## 3.0.0-alpha.2

No changes to the package since 3.0.0-alpha.1. This release is published through npm Trusted
Publishing.

## 3.0.0-alpha.1

`@dropbox/sign-embedded` v3 replaces `hellosign-embedded` v2 (`2.12.3`) with a new package name,
built-in TypeScript types, an optional React entry point, and zero runtime dependencies.

### Breaking changes

- **Package name and exports:** Install `@dropbox/sign-embedded` instead of `hellosign-embedded`
  (and remove `@types/hellosign-embedded`). Use the named `DropboxSign` export instead of a default
  export.
- **ESM and UMD only:** Removed CommonJS support. The package is ESM (`type: "module"`) with a
  browser UMD bundle (`dist/sign-embedded.umd.js`). The browser global changed from
  `window.HelloSign` to the `window.DropboxSignEmbedded` namespace
  (`DropboxSignEmbedded.DropboxSign`, `DropboxSignEmbedded.eventTypes`, and other exports).
- **Statics moved to named exports:** Replace `HelloSign.events`, `HelloSign.messages`,
  `HelloSign.classNames`, and `HelloSign.locales` with named exports `eventTypes`, `messageTypes`,
  `signClassnames`, and `locales`. `DropboxSign.version` remains a static property.
- **Explicit stylesheet import:** JavaScript builds no longer inject CSS. Import
  `@dropbox/sign-embedded/styles.css` in bundled apps, or load `dist/styles.css` with a `<link>`
  tag when using the UMD script.
- **HTTPS required:** `open()` now throws if the embedded URL does not use `https:`.
- **Removed unused options:** Removed `finalButtonText`, `hideHeader`, and `requestingEmail`, which
  current embedded flows do not support.
- **Logging:** Replaced `localStorage.debug = 'hellosign-embedded:*'` with the constructor option
  `logLevel` (`'off' | 'error' | 'warn' | 'info'`). The `debug` option remains separate for
  embedded signing.
- **Test-mode precedence:** `testMode` is the canonical option, with `skipDomainVerification` kept
  as a deprecated alias. Unlike v2 (which enabled test mode if either flag was `true`), `open()`
  options now override constructor defaults, and `testMode` wins over `skipDomainVerification` at
  the same level.
- **Initialization timeout:** On timeout, v3 emits `error` with `{ code: 'initialization_timeout' }`
  and closes instead of calling `window.alert()`.
- **Navigation warning:** Uses the browser's native `beforeunload` prompt (`event.preventDefault()`
  and `event.returnValue`) instead of calling `window.confirm()` with custom text.
- **Browser support:** Requires Chrome 111+, Edge 111+, Firefox 114+, Safari 16.4+, or iOS Safari
  16.4+. Dropped Internet Explorer support and bundled polyfills.
- **Stricter option validation and URL params:** Invalid option types (such as non-boolean flags,
  non-positive `timeout`, or `null` for `whiteLabeling`) now throw a `TypeError`. An option set to
  `undefined` keeps its default, so it is not an override. SDK-managed query
  parameters on the iframe URL replace existing duplicates (`set()`) instead of appending.
- **Message filtering:** Incoming `postMessage` events are now accepted only when they match the
  iframe's origin, come from the active iframe's `contentWindow`, and use the `hellosign:` message
  format.

### Added

- **React entry point.** `@dropbox/sign-embedded/react` provides `DropboxSignModal` and
  `DropboxSignInline` for React 17, 18, and 19.
- **TypeScript types and source maps:** Ships built-in `.d.ts` declarations for `.`, `./react`, and
  `./styles.css`, plus JavaScript source maps.
- **Accessibility options:** Adds `iframeTitle`, `dialogLabel`, and `closeButtonLabel` with
  non-empty defaults, `role="dialog"` on the modal, and `aria-hidden="true"` on the backdrop.
- **Styling hooks:** Refreshes the default modal styles and adds `data-dropbox-sign-*` attributes
  (`signDataAttributes`), `--dropbox-sign-embedded-*` CSS custom properties, and `signIframeName`.
  Existing `.x-hellosign-embedded*` class names remain available.
- **SSR support:** Importing the package and constructing `DropboxSign` no longer require `window`
  or `document`.
- **Migration tooling:** Bundles the `sign-embedded-migrate` codemod CLI
  (`@dropbox/sign-embedded/codemods/v2-to-v3`) and agent migration skills under `skills/`.

### Changed

- **Zero runtime dependencies:** Removed all runtime dependencies and bundled polyfills.
- **DOM construction and cleanup:** Builds modal markup with DOM APIs instead of `innerHTML`, and
  `close()` no longer throws if the container was already removed from the DOM.
- **License:** Changed from MIT to Apache-2.0.

### Fixed

- **Duplicate initialization:** Ignores repeat initialization messages once a session is already
  ready, preventing duplicate `ready` events.
- **Leave-page warning cleanup:** Clears the `beforeunload` handler after `createTemplate`,
  `decline`, and `reassign` events, and allows the modal close button to close directly after
  `createTemplate`.
- **Unresponsive close button:** If the embedded app does not respond to a close-button cancel
  request within 3 seconds, the client emits `error` with `{ code: 'cancel_request_timeout' }` and
  closes.
- **Listener errors during close:** If a `cancel`, `finish`, or timeout `error` listener throws,
  the client still closes before rethrowing the error.
