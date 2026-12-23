// @vitest-environment node
import { createRef } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';

import * as api from './index';
import type { DropboxSignHandle } from './index';

test('exports only the two components at runtime', () => {
  expect(Object.keys(api).sort()).toEqual(['DropboxSignInline', 'DropboxSignModal']);
});

test.each([undefined, 'https://example.com'])(
  'server-renders both components without opening a session (url: %s)',
  (url) => {
    const ref = createRef<DropboxSignHandle>();
    const props = { url, clientId: 'client-id', ref };
    expect(renderToString(<api.DropboxSignModal {...props} />)).toBe('');
    expect(renderToString(<api.DropboxSignInline {...props} />)).toMatch(
      /^<div(?: data-reactroot="")?><\/div>$/,
    );
    expect(ref.current).toBeNull();
  },
);
