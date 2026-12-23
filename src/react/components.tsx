import { forwardRef } from 'react';

import { useSigningSession } from './hooks';
import { SigningView } from './signing-view';
import type { DropboxSignHandle, DropboxSignInlineProps, DropboxSignModalProps } from './types';

/**
 * Opens a Dropbox Sign workflow in a modal attached to `document.body`.
 *
 * Pass a fresh embedded `url` to open automatically. Changing it replaces the
 * session and fires `onClose` for the previous workflow. To open from
 * a button instead, omit `url` and call `open(url)` on a {@link DropboxSignHandle} ref.
 *
 * Supply `clientId` with the URL, either as a prop or in `open(url, { clientId })`.
 * Client option changes apply only to the next session. You can update
 * event callbacks during a session without reloading the iframe.
 *
 * @example
 * ```tsx
 * <DropboxSignModal
 *   clientId={clientId}
 *   url={signUrl}
 *   onSign={({ signatureId }) => onSigned(signatureId)}
 * />
 * ```
 */
export const DropboxSignModal = forwardRef<DropboxSignHandle, DropboxSignModalProps>(
  function DropboxSignModal(props, ref) {
    const view = useSigningSession(props, ref);
    return (
      view && <SigningView key={view.key} session={view.session} callbacks={props} inline={false} />
    );
  },
);

/**
 * Embeds a Dropbox Sign workflow directly in the page. Give the outer div
 * a height with `style` or `className` so the iframe has room to display.
 *
 * Pass `url` to open automatically, or omit it and use the {@link DropboxSignHandle}
 * ref to open and close from event handlers. Use `containerRef` for direct
 * access to the outer div. It stays mounted when the session closes.
 *
 * Supply `clientId` with the URL, either as a prop or in `open(url, { clientId })`.
 * Client option changes apply only to the next session. You can update
 * event callbacks during a session without reloading the iframe.
 *
 * @example
 * ```tsx
 * const signing = useRef<DropboxSignHandle>(null);
 * return (
 *   <>
 *     <button onClick={async () => {
 *       const { signUrl, clientId } = await getWorkflow();
 *       signing.current?.open(signUrl, { clientId });
 *     }}>Sign</button>
 *     <DropboxSignInline ref={signing} style={{ height: 600 }} />
 *   </>
 * );
 * ```
 */
export const DropboxSignInline = forwardRef<DropboxSignHandle, DropboxSignInlineProps>(
  function DropboxSignInline({ className, style, containerProps, containerRef, ...props }, ref) {
    const view = useSigningSession(props, ref);
    return (
      <div {...containerProps} ref={containerRef} className={className} style={style}>
        {view && <SigningView key={view.key} session={view.session} callbacks={props} inline />}
      </div>
    );
  },
);
