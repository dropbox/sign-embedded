---
name: migrate-hellosign-embedded-v2-to-v3
description: Use when migrating a codebase from `hellosign-embedded` 2.x (`new HelloSign({ clientId })`, `client.open(url, options)`, `HelloSign.events`) to `@dropbox/sign-embedded` 3.x. Runs the bundled codemod, then resolves what it reports and the runtime changes it cannot detect.
---

# Migrate `hellosign-embedded` v2 to `@dropbox/sign-embedded` v3

V3 keeps the v2 instance API: one client, `open(url, options)`, `close()`, `on`/`once`/`off`, and the
same event names and payloads. Most migrations are mechanical, so let the codemod do those first.

The installed package is the source of truth. When a statement here conflicts with
`node_modules/@dropbox/sign-embedded/README.md` or `dist/index.d.ts`, trust the package.

## 1. Confirm the version and take inventory

Check the `hellosign-embedded` version in `package.json` or the lockfile. A 1.x version, or code
that calls `HelloSign.init()` or passes a `messageListener`, needs the
`migrate-hellosign-embedded-v1-to-v3` skill instead. Do not run this codemod on v1 code.

Search for these before changing anything (`rg -n`, excluding `node_modules`):

- `hellosign-embedded` in imports, `require()` calls, `jest.mock`/`vi.mock`, `package.json`, HTML,
  and CDN URLs;
- `@types/hellosign-embedded`;
- `window.HelloSign` or a bare `HelloSign` global in inline scripts;
- `finalButtonText`, `hideHeader`, `requestingEmail`, and `skipDomainVerification`;
- `localStorage.debug` set to `hellosign-embedded:*`;
- `http://` embedded URLs in fixtures, mocks, or development proxies;
- CSS overrides for `.x-hellosign-embedded*` classes.

If the project uses React, tell the user that `@dropbox/sign-embedded/react` provides
`DropboxSignModal`, `DropboxSignInline`, and `useDropboxSign`. **Do not convert components to them
unless the user explicitly asks.** The vanilla client works in React unchanged.

## 2. Swap the dependency

Use the project's package manager, and the version or dist-tag the user wants. While v3 is a
prerelease, that may be `@dropbox/sign-embedded@alpha`.

```sh
npm uninstall hellosign-embedded @types/hellosign-embedded
npm install @dropbox/sign-embedded
```

V3 ships its own TypeScript declarations, including one for the stylesheet import.

## 3. Run the codemod

```sh
npx sign-embedded-migrate <source dirs>
```

- **Directories.** Pass the application source directories, not the repository root, so
  `node_modules` and build output are skipped.
- **Flags.** Extra flags are forwarded to jscodeshift (for example `--dry` to preview changes). The
  transform chooses its parser itself: TypeScript for `.ts`, `.mts`, and `.cts`, and TSX for
  everything else. A `--parser` flag has no effect.
- **Stylesheet.** Add `--styles=false` when the project loads global CSS another way, for example
  Angular's `angular.json` `styles` array.
- **Formatting.** Run the project formatter afterward, because the codemod can reflow the objects
  and imports it edits.

The codemod does the following:

- `import HelloSign from 'hellosign-embedded'` becomes `import { DropboxSign } from
  '@dropbox/sign-embedded'`. A custom local name is kept as an alias. An existing v3 import is
  reused, and `export { HelloSign }` keeps its public name.
- It adds `import '@dropbox/sign-embedded/styles.css'`, because v3 does not inject CSS. Test files
  (`*.test.*`, `*.spec.*`, `__tests__/`) are skipped.
- It maps statics to named exports: `events` → `eventTypes`, `messages` → `messageTypes`,
  `classNames` → `signClassnames`, and `locales` → `locales`. `HelloSign.version` stays
  `DropboxSign.version`. Simple destructuring is handled. A name collision gets a
  `dropboxSign*` alias.
- It edits constructor options, and `open()` options of clients stored in a variable or property.
  It renames `skipDomainVerification` to `testMode`. It also removes `finalButtonText`, `hideHeader`,
  and `requestingEmail`.
- It maps `@types/hellosign-embedded` namespace types (`HelloSign.Options`,
  `HelloSign.SignEventPayload`, and the rest) to v3 types. A `HelloSign` type annotation becomes
  `DropboxSign<string>`.

## 4. Resolve every `ERR` and `REP` line

An `ERR <file>` line means the file could not be parsed or transformed and is unchanged. Migrate it
by hand using the rules above, and tell the user about the error.

`REP <file> line N: ...` marks work the codemod did not do. Handle each one:

| Report                                                | Action                                                                                                                                                                                                            |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CommonJS`                                            | V3 has no CommonJS build and no default export. Convert to `import { DropboxSign } from '@dropbox/sign-embedded'`, or use a dynamic `import()`.                                                                   |
| `dynamic import`                                      | `const { DropboxSign } = await import('@dropbox/sign-embedded')`. Also import the stylesheet once.                                                                                                                |
| `deep import` / `re-export`                           | Import from the package root (`@dropbox/sign-embedded`) and re-export its named exports.                                                                                                                          |
| `module reference (for example jest.mock)`            | Point the mock at `@dropbox/sign-embedded`. A factory must return named exports such as `{ DropboxSign }`, not `{ default }`.                                                                                     |
| `module declaration`                                  | Delete the `declare module 'hellosign-embedded'` block.                                                                                                                                                           |
| `unsupported import ... file skipped`                 | Rewrite that import by hand, then rerun the codemod on the file.                                                                                                                                                  |
| `window.HelloSign`                                    | The UMD global is now a namespace: `const { DropboxSign, eventTypes } = window.DropboxSignEmbedded`. Load `dist/sign-embedded.umd.js` **and** `dist/styles.css` with `<script>` and `<link>` tags.                |
| `v2 debug namespace`                                  | Delete the `localStorage.debug` setup. Pass `logLevel: 'info'` (or `'warn'` or `'error'`) to the constructor if package logs are needed. `debug: true` is a separate product option that applies only to signing. |
| `removed finalButtonText/hideHeader/requestingEmail`  | Nothing replaces them; the current product ignores them. Tell the user which behavior they had expected, and do not add a workaround.                                                                             |
| `both testMode and skipDomainVerification`            | V2 enabled test mode if **either** name was true. V3 uses `testMode` when both are set. Keep a single `testMode` with the intended value.                                                                         |
| `renamed skipDomainVerification next to a spread`     | Check whether the spread object can set `testMode: false`. If it can, v3 now turns test mode off; reorder or merge the values deliberately.                                                                       |
| `options are not a local object literal`              | Find where those options are built, and apply the option rules from step 3 there.                                                                                                                                 |
| `client is not stored in a variable or property`      | The client comes from a hook (`useMemo`, `useState`, `useRef(new ...)`), a factory, or an argument. Find its `open()` calls and apply the option rules by hand.                                                   |
| `class used as a value`                               | The class is passed or re-exported. Static reads through that other name (`Klass.events`) now return `undefined`; switch them to named imports.                                                                   |
| `unknown static` / `computed static access`           | Map it by hand to `eventTypes`, `messageTypes`, `signClassnames`, `locales`, or `DropboxSign.version`. `HelloSign.iframe` never existed as a static; use `signIframeName` instead.                                |
| `complex static destructuring`                        | Replace the destructuring with named imports.                                                                                                                                                                     |
| `constructor options annotated as DropboxSignOptions` | Narrow the options with `satisfies DropboxSignOptions` or `DropboxSignOptions & { clientId: string }` if `open()` omits `clientId`.                                                                               |
| `type ... has no v3 equivalent`                       | Replace `HelloSign.CB` with a concrete listener type, for example `(event: SignEvent) => void`.                                                                                                                   |

## 5. Check what the codemod cannot see

- **Options in other files.** Search again for the removed option names and
  `skipDomainVerification` in shared config modules and helpers. `skipDomainVerification` still
  works as a deprecated alias, but prefer `testMode`.
- **Test-mode precedence across levels.** V2 enabled test mode if either name was true anywhere in
  the merged constructor and `open()` options. V3 resolves them in order: the per-open `testMode`,
  then the per-open `skipDomainVerification`, then the constructor `testMode`, then the constructor
  `skipDomainVerification`. Check combinations such as a constructor `testMode: true` with a
  per-open `testMode: false`.
- **HTTPS.** `open()` throws for a URL that is not `https:`. Fix HTTP fixtures, mocks, and proxies.
  Real API URLs already use HTTPS.
- **CSS.** The stylesheet import must be handled by the bundler.
  - Jest needs a `moduleNameMapper` entry for `\.css$`, such as `identity-obj-proxy` or an empty stub.
  - Plain Node scripts cannot import `.css`.
  - In Angular, remove the import and add
    `node_modules/@dropbox/sign-embedded/dist/styles.css` to `angular.json` `styles`.
  - Class names are unchanged, but the modal visuals changed. Prefer the
    `--dropbox-sign-embedded-*` CSS custom properties over old selector overrides, and load
    overrides after the package stylesheet.
- **Client ID typing.**
  - `DropboxSign<string>` matches a client constructed with a `clientId`. If the client is
    constructed without one and every `open()` passes `clientId`, use plain `DropboxSign`.
  - A `DropboxSignOptions` annotation makes `clientId` optional, so `new DropboxSign(options)` no
    longer knows that it has one. Prefer `const options = { ... } satisfies DropboxSignOptions`, or
    annotate with `DropboxSignOptions & { clientId: string }`.
  - A `clientId` that might be `undefined` must be narrowed to `string`.
- **Event types are stricter, but the runtime is unchanged.**
  - `ready` has no payload.
  - The `open` payload is `{ url }`; there is no `iFrameUrl`.
  - `error.signatureId` is optional, and `error.code` is an open string.
  - `createTemplate` is a union of `{ success, templateId, ... }` and `{ template_guid }`.
  - `send` signatures keep snake-case `signer_name` and `signer_email_address`.

  Fix code that read fields the product never sent.

- **Initialization and cancel timeouts.** V3 emits `error` with `{ code: 'initialization_timeout' }`
  before closing instead of showing a blocking `window.alert()` (still applies only to signing
  URLs). Clicking the modal close button also emits `error` with `{ code: 'cancel_request_timeout' }`
  and closes if the embedded app does not respond within 3 seconds.
- **Navigation warning.** V3 uses the browser's native `beforeunload` prompt. Code that stubs or
  intercepts `window.confirm` for that prompt no longer has an effect.
- **Browsers.** The baseline is Chrome or Edge 111+, Firefox 114+, and Safari or iOS 16.4+. There is
  no IE support and no polyfills. Flag any stricter browser targets in the project.
- **SSR.** Importing and constructing the client on the server is safe. Call `open()` only in the
  browser (after mount, or from an event handler).
- **Locales.** Any string is accepted. `es-MX` is not in `locales`; use `locales.ES_LA`.

Unchanged and safe to leave:

- listener `this` context and duplicate registrations, and `close()`;
- the read-only state: `element` and `iFrame` (`null` while closed), and `isOpen` and `isReady`
  (`false` while closed);
- `timeout` (still signing-only), `allowCancel`, `allowViewportOverride`, `container`,
  `redirectTo`, `whiteLabeling`, and `locale`;
- the redirect query parameters that the product adds.

## 6. Verify

1. `rg -n "hellosign-embedded|HelloSign\b"` returns only intentional hits, such as CSS class names
   or comments.
2. Typecheck, lint, test, and build pass.
3. If the user can run the app, smoke-test one embedded flow with a `test_mode` request and
   `testMode: true`. Confirm the modal is styled and the `sign`/`send`/`close` handlers fire.

Report to the user: files changed, `ERR` and `REP` items resolved, any removed option they relied
on, and anything not verified at runtime.
