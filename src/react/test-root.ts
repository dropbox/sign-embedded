import { version, type ReactElement } from 'react';
import * as ReactDOM from 'react-dom';

export interface TestRoot {
  render(element: ReactElement): void;
  unmount(): void;
}

/** Use the installed React renderer for both jsdom and browser tests. */
export async function createTestRoot(host: Element | DocumentFragment): Promise<TestRoot> {
  if (version.startsWith('17.')) {
    const legacy = ReactDOM as unknown as {
      render(element: ReactElement, container: Element | DocumentFragment): void;
      unmountComponentAtNode(container: Element | DocumentFragment): void;
    };
    return {
      render: (element) => {
        legacy.render(element, host);
      },
      unmount: () => {
        legacy.unmountComponentAtNode(host);
      },
    };
  }

  // React 17 has neither this module nor its declarations.
  const { createRoot } = await import('react-dom/client' as string);
  return createRoot(host);
}
