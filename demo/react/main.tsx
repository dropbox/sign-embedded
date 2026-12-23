import { Component, StrictMode, useState, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

import {
  DropboxSignInline,
  DropboxSignModal,
  type DropboxSignEventHandlers,
} from '../../src/react';

type Workflow = { url: string; clientId: string; inline: boolean };

// Let the user correct an invalid URL or client ID and try again.
class SessionBoundary extends Component<
  { onError: (error: Error) => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    this.props.onError(error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function App() {
  const [workflow, setWorkflow] = useState<Workflow>();
  const [log, setLog] = useState<string[]>([]);

  function record(event: string, payload?: unknown) {
    const details = payload === undefined ? '' : ' ' + JSON.stringify(payload);
    const entry = `${new Date().toLocaleTimeString()} ${event}${details}`;
    setLog((entries) => [entry, ...entries].slice(0, 50));
  }

  function open(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const clientId = (data.get('clientId') as string).trim();
    const url = (data.get('url') as string).trim();
    localStorage.setItem('clientId', clientId);
    setWorkflow({ clientId, url, inline: data.get('mode') === 'inline' });
    // Each signing attempt needs a fresh URL.
    form.querySelector<HTMLInputElement>('#embed-url')!.value = '';
  }

  const handlers: DropboxSignEventHandlers = {
    onOpen: () => record('open'),
    onReady: () => record('ready'),
    onSign: (event) => record('sign', event),
    onSend: (event) => record('send', event),
    onCreateTemplate: (event) => record('createTemplate', event),
    onDecline: (event) => record('decline', event),
    onReassign: (event) => record('reassign', event),
    onFinish: () => record('finish'),
    onCancel: () => record('cancel'),
    onError: (event) => record('error', event),
    onClose: () => {
      record('close');
      setWorkflow(undefined);
    },
  };

  return (
    <main>
      <a className="back" href="../">
        All demos
      </a>
      <h1>Dropbox Sign Embedded for React</h1>
      <p className="intro">Choose where to display the workflow and paste a fresh test URL.</p>

      <form onSubmit={open}>
        <label htmlFor="client-id">Client ID</label>
        <input
          id="client-id"
          name="clientId"
          defaultValue={localStorage.getItem('clientId') ?? ''}
          disabled={!!workflow}
          autoComplete="off"
          required
        />

        <label htmlFor="embed-url">Embedded URL</label>
        <input
          id="embed-url"
          name="url"
          type="url"
          placeholder="https://app.hellosign.com/editor/embeddedSign?..."
          autoComplete="off"
          spellCheck={false}
          disabled={!!workflow}
          required
        />

        <fieldset className="modes" disabled={!!workflow}>
          <legend>Display</legend>
          <label className="mode">
            <input type="radio" name="mode" value="modal" defaultChecked />
            Modal
          </label>
          <label className="mode">
            <input type="radio" name="mode" value="inline" />
            Inline
          </label>
        </fieldset>

        <div className="actions">
          <button type="submit" disabled={!!workflow}>
            Open
          </button>
          <button
            className="secondary"
            type="button"
            disabled={!workflow}
            onClick={() => setWorkflow(undefined)}
          >
            Close
          </button>
        </div>
      </form>

      {workflow && (
        <SessionBoundary
          onError={(error) => {
            record('error', error.message);
            setWorkflow(undefined);
          }}
        >
          {workflow.inline ? (
            <DropboxSignInline
              {...handlers}
              url={workflow.url}
              clientId={workflow.clientId}
              testMode
              className="inline-session"
              iframeTitle="Inline session"
            />
          ) : (
            <DropboxSignModal
              {...handlers}
              url={workflow.url}
              clientId={workflow.clientId}
              testMode
            />
          )}
        </SessionBoundary>
      )}

      <section className="log" aria-label="Events">
        <h2>Events</h2>
        {log.length ? (
          <ol>
            {log.map((entry, index) => (
              <li key={log.length - index}>{entry}</li>
            ))}
          </ol>
        ) : (
          <p className="status">No events yet.</p>
        )}
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
