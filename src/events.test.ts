import { describe, expectTypeOf, test } from 'vitest';

import type {
  CreateTemplateEvent,
  CreateTemplateGuidEvent,
  CreateTemplateResultEvent,
  ErrorEvent,
  EventMap,
  ReadyEvent,
  SendEvent,
  Signature,
  SignerRole,
} from './events';
import type { IncomingMessage } from './messages';

describe('public event payload types', () => {
  test('matches the standard send payload', () => {
    const event = {
      success: true,
      signatureRequestId: 'request-id',
      signatureRequestInfo: {
        title: 'Example title',
        message: 'Example message',
        expiresAt: null,
        signatures: [
          {
            signer_name: 'Alice',
            signer_email_address: 'alice@example.com',
            order: null,
          },
        ],
        ccEmailAddresses: ['cc@example.com'],
      },
    } satisfies SendEvent;
    const legacyEditorEvent = {
      success: true,
      signatureRequestId: 'request-id',
      signatureRequestInfo: {
        title: 'Example title',
        message: 'Example message',
        signatures: [],
        ccEmailAddresses: [],
      },
    } satisfies SendEvent;

    expectTypeOf(event).toMatchTypeOf<SendEvent>();
    expectTypeOf(legacyEditorEvent).toMatchTypeOf<SendEvent>();
    expectTypeOf(event.signatureRequestInfo.signatures[0]).toMatchTypeOf<Signature>();
    expectTypeOf<SendEvent['signatureRequestInfo']['expiresAt']>().toEqualTypeOf<
      Date | null | undefined
    >();
  });

  test('matches both live create-template payloads', () => {
    const result = {
      success: true,
      templateId: 'template-id',
      templateStatusId: 'status-id',
      templateInfo: {
        title: 'Example title',
        message: 'Example message',
        signerRoles: [{ name: 'Customer', order: null }],
        ccRoles: ['Manager'],
      },
    } satisfies CreateTemplateResultEvent;
    const deepIntegrationResult = {
      template_guid: 'template-id',
    } satisfies CreateTemplateGuidEvent;

    expectTypeOf(result).toMatchTypeOf<CreateTemplateEvent>();
    expectTypeOf(deepIntegrationResult).toMatchTypeOf<CreateTemplateEvent>();
    expectTypeOf<CreateTemplateEvent>().toEqualTypeOf<
      CreateTemplateResultEvent | CreateTemplateGuidEvent
    >();
    expectTypeOf<SignerRole['order']>().toEqualTypeOf<number | null>();
  });

  test('keeps product-defined error codes open', () => {
    const signerError = {
      signatureId: 'signature-id',
      code: 'network_error',
    } satisfies ErrorEvent;
    const launchError = {
      code: 'product_code_added_later',
    } satisfies ErrorEvent;

    expectTypeOf(signerError).toMatchTypeOf<ErrorEvent>();
    expectTypeOf(launchError).toMatchTypeOf<ErrorEvent>();
    expectTypeOf<ErrorEvent['signatureId']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<ErrorEvent['code']>().toEqualTypeOf<string>();
  });

  test('models initialize and ready without a payload', () => {
    type InitializeMessage = Extract<IncomingMessage, { type: 'hellosign:initialize' }>;

    expectTypeOf<ReadyEvent>().toEqualTypeOf<undefined>();
    expectTypeOf<EventMap['ready']>().toEqualTypeOf<[]>();
    expectTypeOf<InitializeMessage>().toEqualTypeOf<{
      type: 'hellosign:initialize';
      payload?: undefined;
    }>();
  });

  test('includes the live Deep Integration cancel-message extension', () => {
    type CancelMessage = Extract<IncomingMessage, { type: 'hellosign:userCancelRequest' }>;

    expectTypeOf<CancelMessage>().toEqualTypeOf<{
      type: 'hellosign:userCancelRequest';
      payload?: { path: string } | undefined;
    }>();
    expectTypeOf<EventMap['cancel']>().toEqualTypeOf<[]>();
  });
});
