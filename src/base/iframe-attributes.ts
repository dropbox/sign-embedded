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
