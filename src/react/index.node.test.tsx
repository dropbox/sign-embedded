// @vitest-environment node
import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';

import { DropboxSignInline, DropboxSignModal, useDropboxSign } from './index';

test('imports and server-renders both components without opening a session', () => {
  const props = { url: 'https://example.com', clientId: 'client-id' };
  expect(renderToString(<DropboxSignModal {...props} />)).toBe('');
  expect(renderToString(<DropboxSignInline {...props} />)).toMatch(
    /^<div(?: data-reactroot="")?><\/div>$/,
  );
});

test('server-renders a hook consumer without constructing a session', () => {
  function Consumer() {
    const { open, close } = useDropboxSign({ clientId: 'client-id' });
    return (
      <button
        type="button"
        onClick={() => {
          open('https://example.com');
          close();
        }}
      >
        Sign
      </button>
    );
  }
  expect(renderToString(<Consumer />)).toContain('Sign</button>');
});
