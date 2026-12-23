# @dropbox/sign-embedded

Embed Dropbox Sign signing, requesting, and template workflows in your web application. Includes
TypeScript types and has zero runtime dependencies.

> **Alpha preview** · [Report an issue](https://github.com/dropbox/sign-embedded/issues) · [Migrate from v1 or v2](#migrating-from-hellosign-embedded)

## Install

```sh
npm install @dropbox/sign-embedded@alpha
# or
yarn add @dropbox/sign-embedded@alpha
```

Request an HTTPS workflow URL (`sign_url`, `edit_url`, or `claim_url`) from the Dropbox Sign API
on your server. Send the URL and your public app `clientId` to the browser. Keep your API key
on the server. Signing URLs expire after access, so request a fresh one when the signer is ready.

Get started with [React](#react) or [JavaScript](#javascript). For production, configure
domain restrictions and get your API app approved by Dropbox Sign.

## React

**We recommend conditional rendering.** Store the URL in React state, render the modal
when the URL is available, and clear it when the session closes. In this example,
`getSignUrl` fetches a fresh signing URL from your server.

```tsx
import { DropboxSignModal } from '@dropbox/sign-embedded/react';
import { useState } from 'react';

import '@dropbox/sign-embedded/styles.css';

type Props = { clientId: string; getSignUrl: () => Promise<string> };

function SigningPage({ clientId, getSignUrl }: Props) {
  const [url, setUrl] = useState<string>();

  return (
    <>
      <button onClick={() => getSignUrl().then(setUrl).catch(console.error)}>Sign</button>
      {url && (
        <DropboxSignModal
          url={url}
          clientId={clientId}
          onClose={() => setUrl((current) => (current === url ? undefined : current))}
        />
      )}
    </>
  );
}
```

For inline signing, replace `DropboxSignModal` with `DropboxSignInline` and give it a height,
for example `style={{ height: 600 }}`.

Both components accept [options](docs/options.md) as props and [events](docs/events.md)
as callbacks such as `onReady`, `onSign`, and `onClose`. Option changes apply to the next session.
For imperative control, omit `url` and [use a ref](docs/options.md#react-refs).

## JavaScript

```js
import { DropboxSign, eventTypes } from '@dropbox/sign-embedded';

import '@dropbox/sign-embedded/styles.css';

const client = new DropboxSign({ clientId: 'your API app client ID' });

client.on(eventTypes.SIGN, ({ signatureId }) => {
  console.log(`Signed: ${signatureId}`);
});

client.open(signUrl);
```

By default, `open()` displays a modal. For inline signing, give your container a height
and pass it to `open()`.

```js
client.open(signUrl, { container: document.getElementById('sign-here') });
```

Use `client.close()` to end the session. Opening another URL closes the previous session
and keeps your event listeners. Use `client.once()` for a single event and `client.off()` to
remove a listener.

### Script tags

For apps without a bundler, serve the UMD bundle and stylesheet from `dist/`.

```html
<link rel="stylesheet" href="/assets/styles.css" />
<script src="/assets/sign-embedded.umd.js"></script>
<script>
  const client = new DropboxSignEmbedded.DropboxSign({ clientId: 'your API app client ID' });
  client.open(signUrl);
</script>
```

## Reference

- [Options](docs/options.md): defaults, per-session overrides, React refs, and test mode.
- [Events](docs/events.md): JavaScript events, React callbacks, payloads, and error handling.
- [Styling](docs/styling.md): CSS variables, default values, selectors, and theme examples.

Use client events to update the UI and server-side webhooks to confirm document status.

## Browser and server support

The SDK supports Chrome 111+, Edge 111+, Firefox 114+, Safari 16.4+, and iOS Safari 16.4+.
React apps need matching versions of `react` and `react-dom` (17, 18, or 19).
You can import the package and construct a client on the server. Call `open()` in the browser.

## Migrating from `hellosign-embedded`

The recommended way to migrate from `hellosign-embedded` v1 or v2 is with the
[bundled coding-agent skills](skills). After installing `@dropbox/sign-embedded`, add the skills to
your coding agent and ask it to migrate your project:

```sh
npx skills add ./node_modules/@dropbox/sign-embedded
```

The v2 skill runs the bundled codemod and handles the remaining manual and runtime changes; the v1
skill guides a step-by-step rewrite.

If you prefer to migrate manually from v2, run the codemod directly and review each `REP` line
alongside the [changelog](CHANGELOG.md):

```sh
npx sign-embedded-migrate src --dry
npx sign-embedded-migrate src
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
