# Options

[Workflow](#workflow-options) · [Labels](#accessible-labels) · [Test mode](#development-and-logging) · [React refs](#react-refs) · [Branding](#premium-branding)

Set defaults on the JavaScript client or pass them as props to `DropboxSignModal` or
`DropboxSignInline`. Each session uses the options in effect when it opens. Pass overrides
to `open(url, options)` for a single session.

```ts
import { DropboxSign, locales } from '@dropbox/sign-embedded';

const client = new DropboxSign({
  clientId: 'your API app client ID',
  locale: locales.EN_US,
});

client.open(signUrl, { locale: locales.PL_PL });
```

## Workflow options

| Option                  | Default                      | What it does                                                                                                              |
| ----------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `clientId`              | Required to open             | Public Dropbox Sign API app ID. Supply it with the URL or as a default. Keep your API key on your server.                 |
| `locale`                | Browser language             | Sets the language, e.g. `'pl-PL'`. An empty string is ignored.                                                            |
| `redirectTo`            | API request or draft setting | Overrides where the user goes after completing the workflow.                                                              |
| `allowCancel`           | `true`                       | Allows the user to cancel and shows the external close button in the desktop modal.                                       |
| `timeout`               | `30000`                      | Positive number of milliseconds to wait for signing to initialize. See [timeout errors](events.md#errors).                |
| `container`             | Modal                        | JavaScript only. Pass an `HTMLElement` to render inline. In React, use `DropboxSignInline`.                               |
| `allowViewportOverride` | `false`                      | Temporarily sets `maximum-scale=1` on an existing viewport meta tag to limit mobile auto-zoom. This can restrict zooming. |
| `whiteLabeling`         | API app branding             | Customizes the signer experience for a single request. See [Premium Branding](#premium-branding).                         |

In React, changing `url` opens a new workflow. Updating client options such as `locale` affects
the next session. Updating [event callbacks](events.md) keeps the current iframe.

## Accessible labels

Use non-empty text in the language of your app. For example, an `iframeTitle` of
`Review and sign your lease` identifies the document to screen reader users.

| Option             | Default                                   | Applies to                                |
| ------------------ | ----------------------------------------- | ----------------------------------------- |
| `iframeTitle`      | `'Dropbox Sign Embedded'`                 | The iframe's `title` in either mode.      |
| `dialogLabel`      | `'Sign document'` or `'Prepare document'` | The modal dialog's accessible name.       |
| `closeButtonLabel` | `'Close'`                                 | The modal close button's accessible name. |

## Development and logging

| Option                   | Default | What it does                                                                                                 |
| ------------------------ | ------- | ------------------------------------------------------------------------------------------------------------ |
| `testMode`               | `false` | Skips domain verification for requests created with `test_mode=1`.                                           |
| `skipDomainVerification` | Unset   | Deprecated alias for `testMode`.                                                                             |
| `debug`                  | `false` | Enables debugging in the embedded signing app. Requesting and template flows ignore it.                      |
| `logLevel`               | `'off'` | Controls SDK console logs. Choose `'off'`, `'error'`, `'warn'`, or `'info'` on the constructor or component. |

Per-session options override defaults. At the same level, `testMode` takes precedence over
`skipDomainVerification`. You cannot override `logLevel` in `open()`.

## React refs

[Conditional rendering](../README.md#react) is recommended. For imperative control, omit the
`url` prop and use a `DropboxSignHandle` ref. Both components support `open()` and `close()`.
You can pass the public client ID alongside a fresh URL from your server.

```tsx
import { DropboxSignInline, type DropboxSignHandle } from '@dropbox/sign-embedded/react';
import { useRef } from 'react';

import '@dropbox/sign-embedded/styles.css';

type Workflow = { signUrl: string; clientId: string };

function SigningPanel({ getWorkflow }: { getWorkflow: () => Promise<Workflow> }) {
  const signing = useRef<DropboxSignHandle>(null);

  async function sign() {
    try {
      const { signUrl, clientId } = await getWorkflow();
      signing.current?.open(signUrl, { clientId });
    } catch (error) {
      console.error(error);
    }
  }

  return (
    <>
      <button onClick={sign}>Sign</button>
      <button onClick={() => signing.current?.close()}>Close</button>
      <DropboxSignInline ref={signing} style={{ height: 600 }} />
    </>
  );
}
```

`open()` reads the last committed props. To change the language in the same click that
starts signing, pass `open(signUrl, { clientId, locale: 'pl-PL' })`. Opening the active URL again keeps
its iframe and options. Calling `open()` while a URL prop is set throws.

For inline signing, `className`, `style`, and `containerProps` apply to the outer div.
Use `containerRef` for direct access to that element. See [inline sizing](styling.md#size-an-inline-workflow).

## Premium Branding

For eligible API apps, `whiteLabeling` overrides colors and consent text inside embedded
signing. Requesting and template flows use the app's branding. To customize the surrounding
modal, use [CSS variables](styling.md#css-variables).

```ts
client.open(signUrl, {
  whiteLabeling: {
    primary_button_color: '#164baf',
    primary_button_text_color: '#ffffff',
    link_color: '#164baf',
  },
});
```

Colors use six hexadecimal digits with an optional leading `#`. Hover colors default to their
corresponding base colors.

| Element          | Keys                                                                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Page and header  | `page_background_color`, `header_background_color`                                                                           |
| Text and links   | `text_color1`, `text_color2`, `link_color`                                                                                   |
| Primary button   | `primary_button_color`, `primary_button_text_color`, `primary_button_color_hover`, `primary_button_text_color_hover`         |
| Secondary button | `secondary_button_color`, `secondary_button_text_color`, `secondary_button_color_hover`, `secondary_button_text_color_hover` |
| Consent text     | `legal_version` accepts `'terms1'` or `'terms2'`.                                                                            |

[Getting started](../README.md) · [Events](events.md) · [Styling](styling.md)
