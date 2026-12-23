---
name: migrate-hellosign-embedded-v1-to-v3
description: Use when migrating a codebase from `hellosign-embedded` 1.x (the `HelloSign.init(clientId)` / `HelloSign.open({ url, messageListener })` singleton, `HelloSign.EVENT_SIGNED`, `HelloSign.CULTURES`) to `@dropbox/sign-embedded` 3.x. This is a manual, judgment-based rewrite; there is no v1 codemod.
---

# Migrate `hellosign-embedded` v1 to `@dropbox/sign-embedded` v3

V1 was a global singleton that took one options bag and one `messageListener`. V3 is a class with
event listeners. The rewrite changes structure, so do it by hand, one call site at a time. Do not
run the package's `sign-embedded-migrate` codemod; it does not handle v1 code.

The installed package is the source of truth. When a statement here conflicts with
`node_modules/@dropbox/sign-embedded/README.md` or `dist/index.d.ts`, trust the package.

## 1. Confirm the version and take inventory

Check the `hellosign-embedded` version in `package.json` or the lockfile, or the version in a CDN
script URL. This skill covers 1.x only. If the project uses another major version, stop and tell the
user.

Search the code, excluding `node_modules`:

- `hellosign-embedded` in imports, `require()` calls, `package.json`, and CDN script tags
  (`hellosign-embedded@1`, `embedded.production.min.js`);
- `HelloSign.init`, `HelloSign.open`, `HelloSign.close`, `HelloSign.EVENT_`, `HelloSign.CULTURES`,
  and `HelloSign.VERSION`;
- `messageListener`, `eventData.event`, `signature_id`, `signature_request_id`, and `template_id`;
- internals: `HelloSign.XWM`, `reportError`, `ensureParentDomain`, `isMobile`, `iframe`, `wrapper`,
  `overlay`, and the DOM ids `hsEmbeddedFrame`, `hsEmbeddedWrapper`, `hsEmbeddedOverlay`, and
  `hsEmbeddedCancel`;
- `@types/hellosign-embedded`.

If the project uses React, tell the user that `@dropbox/sign-embedded/react` provides
`DropboxSignModal` and `DropboxSignInline`. Both accept a `url` prop or a `DropboxSignHandle` ref
for imperative control. **Do not convert to them unless the
user explicitly asks.** Migrate to the vanilla client by default.

## 2. Swap the dependency

Use the project's package manager, and the version or dist-tag the user wants. While v3 is a
prerelease, that may be `@dropbox/sign-embedded@alpha`.

```sh
npm uninstall hellosign-embedded @types/hellosign-embedded
npm install @dropbox/sign-embedded
```

V3 is ESM and UMD only, with first-party types. Convert `require()` to `import`. For script-tag
pages, load `dist/sign-embedded.umd.js` and `dist/styles.css` from the package, then use
`window.DropboxSignEmbedded.DropboxSign`.

## 3. Rewrite each integration

Create **one client per page or module** and register listeners **once**. V1 replaced the listener
on every `open()`. V3 listeners persist across sessions, so registering inside a function called on
each open stacks duplicate handlers.

```js
// v1
HelloSign.init(CLIENT_ID);
HelloSign.open({
  url: signUrl,
  redirectUrl: 'https://example.com/done',
  skipDomainVerification: true,
  userCulture: HelloSign.CULTURES.DE_DE,
  messageListener(data) {
    if (data.event === HelloSign.EVENT_SIGNED) onSigned(data.signature_id);
    if (data.event === HelloSign.EVENT_CANCELED) onCanceled();
  },
});
```

```js
// v3
import { DropboxSign, eventTypes, locales } from '@dropbox/sign-embedded';

import '@dropbox/sign-embedded/styles.css';

const client = new DropboxSign({ clientId: CLIENT_ID });
client.on(eventTypes.SIGN, ({ signatureId }) => onSigned(signatureId));
client.on(eventTypes.CANCEL, onCanceled);

client.open(signUrl, {
  redirectTo: 'https://example.com/done',
  testMode: true,
  locale: locales.DE_DE,
});
```

### Methods and statics

| v1                                 | v3                                                                                                             |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `HelloSign.init(clientId)`         | `new DropboxSign({ clientId })`, or `clientId` in each `open()` options object                                 |
| `HelloSign.open({ url, ...opts })` | `client.open(url, opts)`                                                                                       |
| `HelloSign.close()`                | `client.close()`: synchronous, emits `close`, safe to call twice                                               |
| `HelloSign.EVENT_*`                | `eventTypes.*` (see the event table)                                                                           |
| `HelloSign.CULTURES.X`             | `locales.X`; `CULTURES.supportedCultures` → `Object.values(locales)`; `ES_MX` → `ES_LA`                        |
| `HelloSign.VERSION`                | `DropboxSign.version`                                                                                          |
| `HelloSign.iframe`, `wrapper`      | `client.iFrame`, `client.element` (`null` while closed)                                                        |
| `hsEmbedded*` ids, internals       | Removed. Use `signClassnames`, `signDataAttributes`, and the `--dropbox-sign-embedded-*` CSS custom properties |

### Options

| v1                                                        | v3                                                                                                                                                                           |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `url`                                                     | first argument of `open()`                                                                                                                                                   |
| `redirectUrl`                                             | `redirectTo`                                                                                                                                                                 |
| `allowCancel`                                             | `allowCancel`. V1 showed its close button only on non-signing URLs; v3 shows it in every modal flow unless `allowCancel: false`.                                             |
| `messageListener`                                         | `client.on(eventTypes.X, handler)`; `client.on('message', ...)` receives raw `hellosign:*` messages                                                                          |
| `userCulture`                                             | `locale`. V1 defaulted to `en-US`; v3 uses the browser language. Pass `locale: locales.EN_US` to keep the v1 behavior. Convert `en_US` to `en-US` yourself.                  |
| `debug`                                                   | `debug` enables only the product's signing debug mode. Use constructor `logLevel: 'info'` for package console logs. The `?debug=true` page switch is gone.                   |
| `skipDomainVerification`                                  | `testMode` (`skipDomainVerification` still works as a deprecated alias)                                                                                                      |
| `container`                                               | `container` (must be an `HTMLElement`)                                                                                                                                       |
| `height`                                                  | Removed. Give the container a CSS height; inline mode fills it, with a minimum height of 400px.                                                                              |
| `whiteLabelingOptions`                                    | `whiteLabeling` (same snake-case keys)                                                                                                                                       |
| `healthCheckTimeoutMs`                                    | `timeout`. It defaults to 30000 and applies only to signing URLs. On expiry it emits `error` with `{ code: 'initialization_timeout' }` and closes without calling `alert()`. |
| `hideHeader`, `requester`, `finalButtonText`, `uxVersion` | Removed; the current product ignores them. Delete them and tell the user.                                                                                                    |

V3-only options are `iframeTitle`, `dialogLabel`, `closeButtonLabel`, `allowViewportOverride`, and
the constructor-only `logLevel`. On mobile user agents in a top-level page, v1 rewrote the viewport
meta tag, or created one if it was missing. V3 does this only with `allowViewportOverride: true`, and
only when the page already has a viewport tag.

### Events: one `messageListener` branch becomes one `on()` call

| v1 `data.event`                                                 | v3 event                | v3 payload                                                                                                                                                                                             |
| --------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `EVENT_SIGNED` `{ signature_id }`                               | `sign`                  | `{ signatureId }`                                                                                                                                                                                      |
| `EVENT_SENT` `{ signature_request_id, signature_request_info }` | `send`                  | `{ success, signatureRequestId, signatureRequestInfo: { title, message, expiresAt?, signatures, ccEmailAddresses } }`; `signatures[]` stays snake case: `signer_name`, `signer_email_address`, `order` |
| `EVENT_TEMPLATE_CREATED` `{ template_id, template_info }`       | `createTemplate`        | `{ success, templateId, templateStatusId, templateInfo: { title, message, signerRoles, ccRoles } }` **or** `{ template_guid }`; handle both                                                            |
| `EVENT_DECLINED`                                                | `decline`               | `{ signatureId, reason }`                                                                                                                                                                              |
| `EVENT_REASSIGNED`                                              | `reassign`              | `{ signatureId, name, email, reason }`                                                                                                                                                                 |
| `EVENT_CANCELED`                                                | `cancel` (then `close`) | none                                                                                                                                                                                                   |
| `EVENT_ERROR` `{ description }`                                 | `error`                 | `{ code, signatureId? }`. There is no `description`; `code` is an open-ended string.                                                                                                                   |

The `data.event` discriminator is gone. Translate a v1 `switch (data.event)` into one `on()` per
case, and rename the payload fields from snake case to camel case as shown in the table. New v3
events are `open`, `ready`, `finish` (the flow ended; this does not mean it was signed), `close`,
and `message`.

### Behavior changes to preserve or call out

- **Close timing.** V1 closed the frame itself on decline. V3 stays open after `sign`, `send`,
  `decline`, `reassign`, and `createTemplate`, and closes only on `finish` or `cancel`. If the old
  code relied on the frame disappearing, call `client.close()` in that handler.
- **Cancel.** V3's close button asks the app to cancel, which emits `cancel` and then `close` (or
  emits `error` with `{ code: 'cancel_request_timeout' }` and closes after 3 seconds if the app does
  not answer). A direct `client.close()` emits only `close`. Put cleanup that must always run in
  `close`.
- **HTTPS only.** `open()` throws for a URL that is not `https:`. V1 accepted any URL.
- **No HTML decoding.** V1 HTML-decoded the URL, so an `&amp;`-escaped `sign_url` taken from HTML
  still worked. V3 uses the URL as given. Pass the raw API value, or decode it first.
- **New default timeout.** V1 had no initialization timeout unless `healthCheckTimeoutMs` was set.
  V3 closes a signing session that has not initialized after 30 seconds, emitting `error` with
  `{ code: 'initialization_timeout' }` followed by `close` (no `alert()`). Raise `timeout` if slow
  networks hit it.
- **Reopening.** V1 reused its single iframe when `open()` was called again. V3 closes the current
  session first, so `close` fires before the new session's `open`.
- **CSS.** Import `@dropbox/sign-embedded/styles.css` once, or link `dist/styles.css`. V1 used
  inline styles. The modal looks different, and its old DOM ids no longer exist. The subpath
  resolves only through package `exports`, so `eslint-plugin-import`'s `node` resolver reports
  `import/no-unresolved`; add it to that rule's `ignore` list.
- **ESM only.** Jest with `babel-jest` needs `@dropbox/sign-embedded` in the
  `transformIgnorePatterns` allow-list, or it fails with `SyntaxError: Unexpected token 'export'`.
- **Navigation warning.** After `ready`, v3 registers a native `beforeunload` prompt until `sign`,
  `send`, `createTemplate`, `decline`, `reassign`, or close.
- **Product flow.** V3 identifies itself as a modern client, so signers can get the current signer
  app instead of the legacy one. Redirect query parameters (`signature_id`, `event`) are unchanged.
  Leave redirect landing pages alone.
- **Browsers and SSR.** The baseline is Chrome or Edge 111+, Firefox 114+, and Safari or iOS 16.4+,
  with no IE. Call `open()` only in the browser.

## 4. Verify

1. `rg -n "hellosign-embedded|HelloSign\.|messageListener|CULTURES|EVENT_"` returns no live code.
2. Typecheck, lint, test, and build pass.
3. If the user can run the app, smoke-test each flow they use (signing, requesting, templates) with
   a `test_mode` request and `testMode: true`. Check that every former `messageListener` branch now
   fires.

Report to the user: call sites rewritten, removed options and v1 internals they used, behavior
changes that affect them (close timing, locale default, `height`), and anything not verified at
runtime.
