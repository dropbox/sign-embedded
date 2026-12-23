import { expect, test, vi } from 'vitest';

import { sessionDefaults, SigningSession } from './signing-session';

test('a session attaches once and leaves the supplied iframe to its renderer', () => {
  const session = new SigningSession(
    'https://app.hellosign.com/embeddedSign',
    sessionDefaults({ clientId: 'test' }),
  );
  const open = vi.fn(() => session.iFrame?.src);
  const close = vi.fn();
  session.on('open', open).on('close', close);
  const iframe = document.createElement('iframe');
  document.body.append(iframe);
  try {
    const navigate = vi.spyOn(iframe, 'src', 'set');
    expect(open).not.toHaveBeenCalled();
    session.attach(iframe);
    session.attach(iframe);
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveReturnedWith(session.url.href);
    expect(navigate).toHaveBeenCalledExactlyOnceWith(session.url.href);
    expect(session.iFrame).toBe(iframe);
    session.close();
    session.close();
    expect(close).toHaveBeenCalledTimes(1);
    expect(session.iFrame).toBeNull();
    expect(iframe.isConnected).toBe(true);
    session.attach(iframe);
    expect(session.isOpen).toBe(false);
  } finally {
    session.close();
    iframe.remove();
  }
});

test('canceling a pending session prevents navigation even if the frame later mounts', () => {
  const session = new SigningSession(
    'https://app.hellosign.com/embeddedSign',
    sessionDefaults({ clientId: 'test' }),
  );
  const iframe = document.createElement('iframe');
  session.close();
  session.attach(iframe);
  expect(iframe.hasAttribute('src')).toBe(false);
  expect(session.isOpen).toBe(false);
});
