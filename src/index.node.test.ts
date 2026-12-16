// @vitest-environment node

import { describe, expect, test } from 'vitest';

describe('server import', () => {
  test('imports and constructs the client without a browser DOM', async () => {
    const { DropboxSign } = await import('./index');

    const client = new DropboxSign({ clientId: 'client-id' });

    expect(client).toBeInstanceOf(DropboxSign);
    expect(client.isOpen).toBe(false);
    expect(() => client.open('https://app.hellosign.com/editor/embeddedSign')).toThrow(
      /browser environment/,
    );
  });
});
