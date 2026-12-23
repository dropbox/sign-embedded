import type { MessageEvent } from './messages';
import type { CamelToConstCase } from './utils/types';

export interface SignerRole {
  /** The role name shown in the template. */
  name: string;

  /** The role's position when signing order is enabled. */
  order: number | null;
}

export interface Signature {
  /** The signer's display name. */
  signer_name: string;

  /** The address to which the signature request is sent. */
  signer_email_address: string;

  /** The signing position, or `null` when signing order is not set. */
  order: number | null;
}

/** The result sent by the standard embedded template workflow. */
export interface CreateTemplateResultEvent {
  success: boolean;
  templateId: string;
  templateStatusId: string;
  templateInfo: {
    title: string;
    message: string;
    signerRoles: SignerRole[];
    ccRoles: string[];
  };
}

/** The result sent after the Deep Integration template-status poll completes. */
export interface CreateTemplateGuidEvent {
  template_guid: string;
}

/**
 * A template result from the embedded app.
 *
 * The product sends two shapes. This package passes either shape through without normalization.
 */
export type CreateTemplateEvent = CreateTemplateResultEvent | CreateTemplateGuidEvent;

export interface DeclineEvent {
  signatureId: string;
  reason: string;
}

export interface ErrorEvent {
  /** The signature ID, when the failing page or signer app has one. */
  signatureId?: string | undefined;

  /** A product error code. New codes can be added without a package release. */
  code: string;
}

export interface OpenEvent {
  /** The final iframe URL, including parameters added by this package. */
  url: string;
}

/** Current embedded apps initialize without a payload. */
export type ReadyEvent = undefined;

export interface ReassignEvent {
  signatureId: string;
  name: string;
  email: string;
  reason: string;
}

export interface SendEvent {
  success: boolean;
  signatureRequestId: string;
  signatureRequestInfo: {
    title: string;
    message: string;
    expiresAt?: Date | null;
    signatures: Signature[];
    ccEmailAddresses: string[];
  };
}

export interface SignEvent {
  signatureId: string;
}

export interface EventMap {
  /** The user canceled the workflow. A `close` event follows. */
  cancel: [];

  /** The iframe was removed and the client state was reset. */
  close: [];

  /** The template was submitted for processing; it might not be ready for use yet. */
  createTemplate: [event: CreateTemplateEvent];

  /** The signer declined the request. */
  decline: [event: DeclineEvent];

  /**
   * The embedded app reported an error, which leaves the session open, or the package gave up
   * waiting for the app (`initialization_timeout`, `cancel_request_timeout`) and closes it.
   */
  error: [event: ErrorEvent];

  /** The embedded flow ended without cancellation. This does not imply that it was signed. */
  finish: [];

  /**
   * A message with a `hellosign:` type arrived from the embedded iframe's origin.
   *
   * This fires before any corresponding workflow event. Unknown message types are included, and
   * payloads are not runtime-validated.
   */
  message: [event: MessageEvent];

  /** The iframe was mounted. This fires before the embedded app is necessarily ready. */
  open: [event: OpenEvent];

  /** The embedded app completed its initialization handshake. */
  ready: [];

  /** The signer reassigned the request. */
  reassign: [event: ReassignEvent];

  /** The requester sent the signature request. */
  send: [event: SendEvent];

  /** The signer completed signing. */
  sign: [event: SignEvent];
}

export type EventType = keyof EventMap;

export const eventTypes = {
  ERROR: 'error',
  SEND: 'send',
  CANCEL: 'cancel',
  CLOSE: 'close',
  CREATE_TEMPLATE: 'createTemplate',
  DECLINE: 'decline',
  FINISH: 'finish',
  MESSAGE: 'message',
  OPEN: 'open',
  READY: 'ready',
  REASSIGN: 'reassign',
  SIGN: 'sign',
} as const satisfies Record<CamelToConstCase<EventType>, EventType>;
