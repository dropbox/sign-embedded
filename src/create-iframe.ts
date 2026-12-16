import './styles.css';

export const iframeName = 'x-hellosign-embedded';

export const classnames = {
  BASE: 'x-hellosign-embedded',
  BASE_IN_MODAL: 'x-hellosign-embedded--in-modal',
  IFRAME: 'x-hellosign-embedded__iframe',
  MODAL_CLOSE: 'x-hellosign-embedded__modal-close',
  MODAL_CLOSE_BTN: 'x-hellosign-embedded__modal-close-button',
  MODAL_CONTENT: 'x-hellosign-embedded__modal-content',
  MODAL_SCREEN: 'x-hellosign-embedded__modal-screen',
} as const;

/** Stable element hooks for styling and host integrations. */
export const dataAttributes = {
  CONTAINER: 'data-dropbox-sign-container',
  IFRAME: 'data-dropbox-sign-iframe',
  MODAL: 'data-dropbox-sign-modal',
  MODAL_CLOSE_BUTTON: 'data-dropbox-sign-modal-close',
  MODAL_OVERLAY: 'data-dropbox-sign-modal-overlay',
} as const;

interface BaseIframeParams {
  url: string;
  title: string;
}

const createIframe = ({ url, title }: BaseIframeParams) => {
  const iframe = document.createElement('iframe');
  iframe.classList.add(classnames.IFRAME);
  iframe.setAttribute('src', url);
  iframe.setAttribute('title', title);
  iframe.setAttribute('name', iframeName);
  iframe.setAttribute('scrolling', 'no');
  iframe.setAttribute(dataAttributes.IFRAME, '');

  return iframe;
};

export const createInlineIframe = (iframeParams: BaseIframeParams) => {
  const container = document.createElement('div');
  container.classList.add(classnames.BASE);
  container.setAttribute(dataAttributes.CONTAINER, '');

  const iframe = createIframe(iframeParams);

  container.appendChild(iframe);

  return { container, iframe };
};

interface ModalIframeParams extends BaseIframeParams {
  allowCancel: boolean;
  onCloseClick: (event: PointerEvent) => void;
  dialogLabel: string;
  closeButtonLabel: string;
}

// The dialog is named, but it does not yet manage focus, trap focus, or handle Escape.
export const createModalIframe = ({
  url,
  title,
  allowCancel,
  onCloseClick,
  closeButtonLabel,
  dialogLabel,
}: ModalIframeParams) => {
  const container = document.createElement('div');
  container.classList.add(classnames.BASE, classnames.BASE_IN_MODAL);
  container.setAttribute(dataAttributes.CONTAINER, '');

  const backdrop = document.createElement('div');
  backdrop.className = classnames.MODAL_SCREEN;
  backdrop.setAttribute('aria-hidden', 'true');
  backdrop.setAttribute(dataAttributes.MODAL_OVERLAY, '');

  container.appendChild(backdrop);

  const dialog = document.createElement('div');
  dialog.className = classnames.MODAL_CONTENT;
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-label', dialogLabel);
  dialog.setAttribute(dataAttributes.MODAL, '');

  container.appendChild(dialog);

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = classnames.MODAL_CLOSE_BTN;
  closeButton.setAttribute('aria-label', closeButtonLabel);
  closeButton.setAttribute(dataAttributes.MODAL_CLOSE_BUTTON, '');
  closeButton.addEventListener('click', onCloseClick);

  if (allowCancel) {
    const closeButtonContainer = document.createElement('div');
    closeButtonContainer.className = classnames.MODAL_CLOSE;
    closeButtonContainer.appendChild(closeButton);
    dialog.appendChild(closeButtonContainer);
  }

  const iframe = createIframe({ url, title });
  dialog.append(iframe);

  return { container, iframe };
};
