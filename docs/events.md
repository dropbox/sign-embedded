# Events

[JavaScript](#listen-in-javascript) · [React](#listen-in-react) · [Lifecycle](#session-lifecycle) · [Payloads](#workflow-results) · [Errors](#errors)

Use `ready` to dismiss a loading indicator, `sign` to show the signer a confirmation, and
`close` to clear the session from your UI. **A workflow can finish without a signature.**
Use Dropbox Sign webhooks on your server to confirm document status.

## Listen in JavaScript

Register listeners before calling `open()`. You can use event names such as `'sign'` or the
corresponding `eventTypes` constants.

```ts
import { DropboxSign, eventTypes } from '@dropbox/sign-embedded';

const client = new DropboxSign({ clientId: 'your API app client ID' });

client.once(eventTypes.READY, () => console.log('Ready'));
client.on(eventTypes.SIGN, ({ signatureId }) => console.log('Signed', signatureId));
client.on(eventTypes.ERROR, ({ code }) => console.error(code));

client.open(signUrl);
```

- `on(event, listener)` keeps the listener across sessions, including after `close()`.
- `once(event, listener)` removes the listener before its first call.
- `off(event, listener)` removes that function. `off(event)` removes all listeners for the event.

## Listen in React

Both components accept callback props with the same payloads. Updating a callback keeps
the current iframe. If the component is hidden by a React Activity, events use the last
visible callbacks until the component is revealed.

```tsx
import { DropboxSignModal } from '@dropbox/sign-embedded/react';

function Agreement({ url, clientId }: { url: string; clientId: string }) {
  return (
    <DropboxSignModal
      url={url}
      clientId={clientId}
      onSign={({ signatureId }) => console.log('Signed', signatureId)}
      onError={({ code }) => console.error(code)}
    />
  );
}
```

## Event reference

### Session lifecycle

| Event     | React prop  | Payload                  | When it fires                                                          |
| --------- | ----------- | ------------------------ | ---------------------------------------------------------------------- |
| `open`    | `onOpen`    | `{ url }`                | The iframe is mounted. The URL includes SDK parameters.                |
| `ready`   | `onReady`   | None                     | The embedded app has initialized.                                      |
| `finish`  | `onFinish`  | None                     | The workflow ended without cancellation. A `close` event follows.      |
| `cancel`  | `onCancel`  | None                     | The user canceled the workflow. A `close` event follows.               |
| `close`   | `onClose`   | None                     | The session closed, including when a new document replaces it.         |
| `error`   | `onError`   | `{ code, signatureId? }` | The app reported an error or the SDK timed out. See [errors](#errors). |
| `message` | `onMessage` | `{ type, payload? }`     | A raw iframe message arrived, before the corresponding workflow event. |

Calling `close()` ends the session without emitting `cancel`. The modal close button asks the
initialized app to cancel an unfinished workflow. Before initialization or after submission,
the button closes the session directly.

When switching documents in React, an old session's `onClose` can run after you've selected
the next URL. If you store the URL in state, clear it only when it still matches the closing
document.

```tsx
<DropboxSignModal
  url={url}
  clientId={clientId}
  onClose={() => setUrl((current) => (current === url ? undefined : current))}
/>
```

### Workflow results

| Event            | React prop         | Payload                                                                          | When it fires                                                       |
| ---------------- | ------------------ | -------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `sign`           | `onSign`           | `{ signatureId }`                                                                | The signer signed the document.                                     |
| `decline`        | `onDecline`        | `{ signatureId, reason }`                                                        | The signer declined the request.                                    |
| `reassign`       | `onReassign`       | `{ signatureId, name, email, reason }`                                           | The signer reassigned the request.                                  |
| `send`           | `onSend`           | `{ success, signatureRequestId, signatureRequestInfo }`                          | The requester sent a signature request.                             |
| `createTemplate` | `onCreateTemplate` | `{ success, templateId, templateStatusId, templateInfo }` or `{ template_guid }` | The template was submitted for processing. It may still be pending. |

`signatureRequestInfo` contains `title`, `message`, `signatures`, `ccEmailAddresses` and an
optional `expiresAt`. Each signature has `signer_name`, `signer_email_address` and `order`.

`templateInfo` contains `title`, `message`, `signerRoles` and `ccRoles`. Each signer role has
`name` and `order`. Deep Integration can return only `template_guid`. Check which shape you
received before reading the ID.

```ts
client.on('createTemplate', (event) => {
  const id = 'templateId' in event ? event.templateId : event.template_guid;
  console.log('Template ID', id);
});
```

## Errors

An invalid URL or configuration throws synchronously from `open()`. For a React component
opened with the `url` prop, use a React error boundary. These errors bypass `onError`.

An error reported by the embedded app leaves the session open. The SDK closes the session
after either of these timeout errors.

| Error code               | Cause                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------ |
| `initialization_timeout` | The signing app did not initialize within the configured [timeout](options.md#workflow-options). |
| `cancel_request_timeout` | The app did not answer a cancellation request within 3 seconds.                                  |

The SDK checks the message origin and source window before forwarding `hellosign:` messages.
Raw messages can have unknown types. Validate their payloads before using them.

[Getting started](../README.md) · [Options](options.md) · [Styling](styling.md)
