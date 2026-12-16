import { createElement, forwardRef, useCallback } from 'react';

import { useDropboxSignSession } from './hooks';
import type { DropboxSignInlineProps, DropboxSignModalProps } from './types';

/** Mount to open the default modal; unmount to close it. Only URL changes start a new session. */
export function DropboxSignModal(props: DropboxSignModalProps) {
  useDropboxSignSession(props, false, 'DropboxSignModal');
  return null;
}

/** Mount an inline workflow in a React-owned container without the client's modal UI. */
export const DropboxSignInline = forwardRef<HTMLDivElement, DropboxSignInlineProps>(
  function DropboxSignInline({ className, style, containerProps, ...props }, ref) {
    const container = useDropboxSignSession(props, true, 'DropboxSignInline');
    const setContainer = useCallback(
      (node: HTMLDivElement | null) => {
        container.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      },
      [container, ref],
    );
    return createElement('div', { ...containerProps, ref: setContainer, className, style });
  },
);
