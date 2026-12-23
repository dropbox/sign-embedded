export { DropboxSign } from './vanilla/dropbox-sign';

export type { DropboxSignOptions, OpenOptions, WhiteLabelingOptions } from './base/config';
export {
  classnames as signClassnames,
  dataAttributes as signDataAttributes,
  iframeName as signIframeName,
} from './base/iframe-attributes';
export * from './base/events';
export { locales, type Locale } from './base/locales';
export {
  type IncomingMessage,
  type IncomingMessagePayloads,
  type MessageEvent,
  messageTypes,
  type OutgoingMessage,
  type OutgoingMessagePayloads,
} from './base/messages';
export type { LogLevel } from './base/utils/logger';
