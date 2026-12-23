import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

import { classnames, dataAttributes, iframeName } from '../base/iframe-attributes';
import type { SigningSession } from '../base/signing-session';
import type { DropboxSignEventHandlers } from './types';
import { bindHandlers, useBrowserEffect } from './utils';

// Activity keeps the iframe in the document but disconnects effects. If the
// hidden tree is later discarded, React won't run their cleanup a second time.
function closeWhenRemoved(session: SigningSession, owner: Node) {
  const iframe = session.iFrame;
  if (!iframe) return;
  // Detached React roots (e.g. unit tests) can replay effects before insertion.
  const removed = () => !iframe.isConnected && iframe.getRootNode({ composed: true }) !== owner;
  if (removed()) {
    session.close();
    return;
  }

  const observer = new MutationObserver(() => {
    if (!removed()) return;
    // Disconnect before user callbacks, including an onClose that throws.
    stop();
    session.close();
  });
  const stop = () => {
    observer.disconnect();
    session.off('close', stop);
  };
  const ShadowRoot = iframe.ownerDocument.defaultView?.ShadowRoot;
  // Watch only direct children along the ancestor chain, never the entire subtree.
  for (
    let parent = iframe.parentNode;
    parent;
    parent = parent.parentNode ?? (ShadowRoot && parent instanceof ShadowRoot ? parent.host : null)
  ) {
    observer.observe(parent, { childList: true });
  }
  session.on('close', stop);
  return stop;
}

interface SigningViewProps {
  session: SigningSession;
  callbacks: DropboxSignEventHandlers;
  inline: boolean;
}

export function SigningView({ session, callbacks, inline }: SigningViewProps) {
  const latest = useRef(callbacks);
  const root = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const stopWatching = useRef<(() => void) | undefined>(undefined);

  // The same click can update parent state and open the iframe. Publish the
  // committed callbacks here before attach emits the first open event.
  useBrowserEffect(() => {
    latest.current = callbacks;
  });

  useBrowserEffect(() => {
    const element = root.current!;
    element.style.removeProperty('display');
    try {
      if (!session.isOpen) bindHandlers(session, latest);
      session.attach(frame.current!);
    } catch (error) {
      // A throwing onOpen can prevent React from installing the cleanup below.
      session.close();
      throw error;
    }
    return () => {
      // A portal target can be outside the hidden Activity.
      element.style.setProperty('display', 'none', 'important');
      session.releaseViewport();
    };
  }, [session]);

  useEffect(() => {
    stopWatching.current?.();
    const owner = session.iFrame?.getRootNode({ composed: true });
    return () => {
      if (owner) stopWatching.current = closeWhenRemoved(session, owner);
    };
  }, [session]);

  const { config } = session;
  const iframe = (
    <iframe
      ref={frame}
      className={classnames.IFRAME}
      title={config.iframeTitle}
      name={iframeName}
      scrolling="no"
      {...{ [dataAttributes.IFRAME]: '' }}
    />
  );
  if (inline) {
    return (
      <div ref={root} className={classnames.BASE} {...{ [dataAttributes.CONTAINER]: '' }}>
        {iframe}
      </div>
    );
  }
  return createPortal(
    <div
      ref={root}
      className={classnames.BASE + ' ' + classnames.BASE_IN_MODAL}
      onClick={(event) => event.stopPropagation()}
      {...{ [dataAttributes.CONTAINER]: '' }}
    >
      <div
        className={classnames.MODAL_SCREEN}
        aria-hidden="true"
        {...{ [dataAttributes.MODAL_OVERLAY]: '' }}
      />
      <div
        className={classnames.MODAL_CONTENT}
        role="dialog"
        aria-label={session.dialogLabel}
        {...{ [dataAttributes.MODAL]: '' }}
      >
        {config.allowCancel && (
          <div className={classnames.MODAL_CLOSE}>
            <button
              type="button"
              className={classnames.MODAL_CLOSE_BTN}
              aria-label={config.closeButtonLabel}
              {...{ [dataAttributes.MODAL_CLOSE_BUTTON]: '' }}
              onClick={session.requestCancel}
            />
          </div>
        )}
        {iframe}
      </div>
    </div>,
    document.body,
  );
}
