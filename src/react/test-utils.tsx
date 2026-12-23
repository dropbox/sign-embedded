import * as React from 'react';
import type { ReactElement } from 'react';
import * as ReactDOM from 'react-dom';
import { act as legacyAct } from 'react-dom/test-utils';
import { afterEach, beforeEach, vi } from 'vitest';

export const url = 'https://app.hellosign.com/editor/embeddedSign?signature_id=first';
export const props = { url, clientId: 'client-id', testMode: true };
// Test each supported major with its native renderer. React 17 has no react-dom/client or React.act.
export const act = (React as typeof React & { act?: typeof legacyAct }).act ?? legacyAct;
interface TestRoot {
  render(element: ReactElement): void;
  unmount(): void;
}
export let host: HTMLDivElement;
export let root: TestRoot;

/** Mounts a fresh root for each test in the calling file. */
export const setUpRoot = () => {
  beforeEach(async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    host = document.createElement('div');
    document.body.append(host);
    if (Number(React.version.split('.')[0]) >= 18) {
      const clientEntry = 'react-dom/client';
      const { createRoot } = await import(clientEntry);
      root = createRoot(host);
    } else {
      const legacy = ReactDOM as unknown as {
        render(element: ReactElement, container: HTMLElement): void;
        unmountComponentAtNode(container: HTMLElement): void;
      };
      root = {
        render: (element) => legacy.render(element, host),
        unmount: () => legacy.unmountComponentAtNode(host),
      };
    }
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.restoreAllMocks();
  });
};

export const render = async (element: ReactElement) => {
  await act(async () => root.render(element));
  return {
    rerender: async (nextElement: ReactElement) => {
      await act(async () => root.render(nextElement));
    },
    unmount: async () => {
      await act(async () => root.unmount());
    },
  };
};

// Wrap synchronous calls that can update React state.
export const run = (callback: () => void) => {
  act(() => {
    callback();
  });
};

export const dispatch = (type: string, payload?: unknown) => {
  const iframe = document.querySelector('iframe')!;
  run(() =>
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://app.hellosign.com',
        source: iframe.contentWindow,
        data: { type, payload },
      }),
    ),
  );
};
