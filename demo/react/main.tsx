import {
  Component,
  StrictMode,
  useCallback,
  useState,
  useRef,
  type FormEvent,
  type ReactNode,
} from 'react';
import { createRoot } from 'react-dom/client';

import { eventTypes } from '../../src/base/events';
import {
  DropboxSignInline,
  DropboxSignModal,
  type DropboxSignHandle,
  type DropboxSignEventHandlers,
} from '../../src/react';

const modes = {
  modal: 'DropboxSignModal',
  inline: 'DropboxSignInline',
};
type Mode = keyof typeof modes;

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
  const [control, setControl] = useState<'ref' | 'url'>('ref');
  const [clientId, setClientId] = useState(() => localStorage.getItem('clientId') ?? '');
  const [url, setUrl] = useState<string>();
  const [isOpen, setOpen] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const signing = useRef<DropboxSignHandle>(null);
  const [log, setLog] = useState<string[]>([]);

  const record = useCallback((entry: string) => {
    setLog((entries) => [`${new Date().toLocaleTimeString()} ${entry}`, ...entries].slice(0, 50));
  }, []);
  const props = {
    ...(url ? { url, clientId: clientId.trim() } : { url: null }),
    testMode: true,
    logLevel: 'info' as const,
    ...logEvents(record),
    onOpen: ({ url }: { url: string }) => {
      record(`open ${JSON.stringify({ url })}`);
      setOpen(true);
    },
    onClose: () => {
      record('close');
      setOpen(false);
      setUrl((current) => (current === url ? undefined : current));
    },
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const nextUrl = (data.get('url') as string).trim();
    localStorage.setItem('clientId', clientId.trim());

    if (control === 'url') {
      setUrl(nextUrl);
      return;
    }
    try {
      signing.current?.open(nextUrl, { clientId: clientId.trim() });
    } catch (error) {
      record(`error ${describe(error)}`);
    }
  };

  const close = () => {
    if (control === 'ref') signing.current?.close();
    else setUrl(undefined);
  };

  return (
    <main>
      <a className="back" href="../">
        All demos
      </a>
      <h1>Dropbox Sign Embedded for React</h1>
      <p className="intro">
        Use a fresh embedded URL for each signing session. Choose a component and how to open it.
      </p>

      <form onSubmit={submit}>
        <label htmlFor="client-id">Client ID</label>
        <input
          id="client-id"
          name="clientId"
          value={clientId}
          onChange={(event) => setClientId(event.target.value)}
          disabled={isOpen}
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

        <fieldset className="modes" disabled={isOpen}>
          <legend>Component</legend>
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

        <fieldset className="modes" disabled={isOpen}>
          <legend>Control</legend>
          <label className="mode">
            <input
              type="radio"
              name="control"
              checked={control === 'ref'}
              onChange={() => setControl('ref')}
            />
            <code>{'ref.current.open(url, { clientId })'}</code>
          </label>
          <label className="mode">
            <input
              type="radio"
              name="control"
              checked={control === 'url'}
              onChange={() => setControl('url')}
            />
            <code>url</code> prop
          </label>
        </fieldset>

        <div className="actions">
          <button type="submit" disabled={isOpen}>
            Open
          </button>
          <button className="secondary" type="button" disabled={!isOpen} onClick={close}>
            Close
          </button>
        </div>
      </form>

      <SessionBoundary
        key={resetCount}
        onError={(error) => {
          record(`error ${describe(error)}`);
          setOpen(false);
          setUrl(undefined);
          setResetCount((count) => count + 1);
        }}
      >
        {mode === 'modal' ? (
          <DropboxSignModal {...props} ref={signing} />
        ) : (
          <DropboxSignInline
            {...props}
            ref={signing}
            className={isOpen ? 'inline-session' : undefined}
            iframeTitle="Inline session"
          />
        )}
      </SessionBoundary>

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
