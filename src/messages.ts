import type {
  CreateTemplateEvent,
  DeclineEvent,
  ErrorEvent,
  ReadyEvent,
  ReassignEvent,
  SendEvent,
  SignEvent,
} from './events';

export const messageTypes = {
  APP_CONFIGURE: 'hellosign:configure',
  APP_ERROR: 'hellosign:error',
  APP_INITIALIZE: 'hellosign:initialize',
  APP_VERIFY_DOMAIN_REQUEST: 'hellosign:verifyDomainRequest',
  APP_VERIFY_DOMAIN_RESPONSE: 'hellosign:verifyDomainResponse',
  USER_CANCEL_REQUEST: 'hellosign:userCancelRequest',
  USER_CREATE_TEMPLATE: 'hellosign:userCreateTemplate',
  USER_DECLINE_REQUEST: 'hellosign:userDeclineRequest',
  USER_FINISH_REQUEST: 'hellosign:userFinishRequest',
  USER_REASSIGN_REQUEST: 'hellosign:userReassignRequest',
  USER_SEND_REQUEST: 'hellosign:userSendRequest',
  USER_SIGN_REQUEST: 'hellosign:userSignRequest',
} as const;

type Message<T extends string, Payload> = undefined extends Payload
  ? { type: T; payload?: Payload }
  : { type: T; payload: Payload };

type MessageUnion<Payloads> = {
  [T in keyof Payloads & string]: Message<T, Payloads[T]>;
}[keyof Payloads & string];

/** Maps messages sent by the embedded app to their payloads. */
export interface IncomingMessagePayloads {
  [messageTypes.APP_ERROR]: ErrorEvent;
  [messageTypes.APP_INITIALIZE]: ReadyEvent;
  [messageTypes.APP_VERIFY_DOMAIN_REQUEST]: { token: string };
  [messageTypes.USER_CANCEL_REQUEST]: { path: string } | undefined;
  [messageTypes.USER_CREATE_TEMPLATE]: CreateTemplateEvent;
  [messageTypes.USER_DECLINE_REQUEST]: DeclineEvent;
  [messageTypes.USER_FINISH_REQUEST]: undefined;
  [messageTypes.USER_REASSIGN_REQUEST]: ReassignEvent;
  [messageTypes.USER_SEND_REQUEST]: SendEvent;
  [messageTypes.USER_SIGN_REQUEST]: SignEvent;
}

/** Maps messages sent by the host library to their payloads. */
export interface OutgoingMessagePayloads {
  [messageTypes.APP_CONFIGURE]: { allowCancel: boolean };
  [messageTypes.APP_VERIFY_DOMAIN_RESPONSE]: { token: string };
  [messageTypes.USER_CANCEL_REQUEST]: undefined;
}

/** A supported message sent from the embedded app to the host page. */
export type IncomingMessage = MessageUnion<IncomingMessagePayloads>;

/** A supported message sent from the host page to the embedded app. */
export type OutgoingMessage = MessageUnion<OutgoingMessagePayloads>;

/**
 * The envelope exposed by the public `message` event.
 *
 * Only the `hellosign:` type prefix is checked at runtime. Consumers must validate an unknown
 * message's payload before using it.
 */
export interface MessageEvent {
  type: `hellosign:${string}`;
  payload?: unknown;
}

const incomingMessageTypes = {
  [messageTypes.APP_ERROR]: true,
  [messageTypes.APP_INITIALIZE]: true,
  [messageTypes.APP_VERIFY_DOMAIN_REQUEST]: true,
  [messageTypes.USER_CANCEL_REQUEST]: true,
  [messageTypes.USER_CREATE_TEMPLATE]: true,
  [messageTypes.USER_DECLINE_REQUEST]: true,
  [messageTypes.USER_FINISH_REQUEST]: true,
  [messageTypes.USER_REASSIGN_REQUEST]: true,
  [messageTypes.USER_SEND_REQUEST]: true,
  [messageTypes.USER_SIGN_REQUEST]: true,
} satisfies Record<IncomingMessage['type'], true>;

export const isMessageEvent = (value: unknown): value is MessageEvent =>
  typeof value === 'object' &&
  value !== null &&
  'type' in value &&
  typeof value.type === 'string' &&
  value.type.startsWith('hellosign:');

export const isIncomingMessage = (message: MessageEvent): message is IncomingMessage =>
  message.type in incomingMessageTypes;
