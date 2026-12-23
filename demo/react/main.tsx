import {
  Component,
  StrictMode,
  useCallback,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import { eventTypes } from '../../src/base/events';
import {
  DropboxSignInline,
  DropboxSignModal,
  useDropboxSign,
  type DropboxSignEventHandlers,
} from '../../src/react';

type Mode = 'modal' | 'inline' | 'hook';

const modes: Record<Mode, string> = {
  modal: 'DropboxSignModal',
  inline: 'DropboxSignInline',
  hook: 'useDropboxSign',
};

interface Session {
  id: number;
  mode: Exclude<Mode, 'hook'>;
  url: string;
  clientId: string;
}

const describe = (error: unknown) => (error instanceof Error ? error.message : String(error));

// Log every event except raw messages, which repeat each product event.
const logEvents = (record: (entry: string) => void): DropboxSignEventHandlers =>
  Object.fromEntries(
    Object.values(eventTypes)
      .filter((event) => event !== 'message')
      .map((event) => [
        `on${event[0]!.toUpperCase()}${event.slice(1)}`,
        (payload?: unknown) =>
          record(payload === undefined ? event : `${event} ${JSON.stringify(payload)}`),
      ]),
  );

class SessionBoundary extends Component<
  { onError: (error: unknown) => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    this.props.onError(error);
  }

  render() {
    return this.state.failed ? (
      <p className="status">Unable to open the session.</p>
    ) : (
      this.props.children
    );
  }
}

function App() {
  const [mode, setMode] = useState<Mode>('modal');
  const [session, setSession] = useState<Session | null>(null);
  const [log, setLog] = useState<string[]>([]);

  const record = useCallback((entry: string) => {
    setLog((entries) => [`${new Date().toLocaleTimeString()} ${entry}`, ...entries].slice(0, 50));
  }, []);
  const handlers = logEvents(record);

  const signing = useDropboxSign({ logLevel: 'info', testMode: true, ...handlers });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const clientId = (data.get('clientId') as string).trim();
    const url = (data.get('url') as string).trim();
    localStorage.setItem('clientId', clientId);

    if (mode === 'hook') {
      // Unmount a component session first so its close event is logged before the new open.
      flushSync(() => setSession(null));
      try {
        signing.open(url, { clientId });
      } catch (error) {
        record(`error ${describe(error)}`);
      }
    } else {
      signing.close();
      // A new id remounts the component, so the same URL field can be submitted again.
      setSession({ id: Date.now(), mode, url, clientId });
    }
  };

  const close = () => {
    signing.close();
    setSession(null);
  };

  const renderSession = ({ id, mode, url, clientId }: Session) => {
    const props = {
      url,
      clientId,
      testMode: true,
      logLevel: 'info' as const,
      ...handlers,
      onClose: () => {
        record('close');
        // onClose also fires when a replaced session unmounts. Clear only the session that closed.
        setSession((current) => (current?.id === id ? null : current));
      },
    };

    return (
      <SessionBoundary key={id} onError={(error) => record(`error ${describe(error)}`)}>
        {mode === 'modal' ? (
          <DropboxSignModal {...props} />
        ) : (
          <DropboxSignInline {...props} className="inline-session" iframeTitle="Inline session" />
        )}
      </SessionBoundary>
    );
  };

  return (
    <main>
      <a className="back" href="../">
        All demos
      </a>
      <h1>Dropbox Sign Embedded for React</h1>
      <p className="intro">Paste an embedded URL and client ID, then choose an integration.</p>

      <form onSubmit={submit}>
        <label htmlFor="client-id">Client ID</label>
        <input
          id="client-id"
          name="clientId"
          defaultValue={localStorage.getItem('clientId') ?? ''}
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
          required
        />

        <fieldset className="modes">
          <legend>Integration</legend>
          {(Object.keys(modes) as Mode[]).map((value) => (
            <label key={value} className="mode">
              <input
                type="radio"
                name="mode"
                value={value}
                checked={mode === value}
                onChange={() => setMode(value)}
              />
              <code>{modes[value]}</code>
            </label>
          ))}
        </fieldset>

        <div className="actions">
          <button type="submit">Open</button>
          <button
            className="secondary"
            type="button"
            disabled={!signing.isOpen && !session}
            onClick={close}
          >
            Close
          </button>
        </div>
      </form>

      {session && renderSession(session)}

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
