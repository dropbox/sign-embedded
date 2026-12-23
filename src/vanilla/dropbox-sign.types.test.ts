import { describe, expectTypeOf, test } from 'vitest';

import { DropboxSign, type DropboxSignOptions, type LogLevel, type OpenOptions } from '../index';

const url = 'https://example.com';

describe('DropboxSign client ID types', () => {
  describe('with a constructor client ID', () => {
    const client = new DropboxSign({ clientId: 'default' });

    test('infers an instance with a client ID', () => {
      expectTypeOf(client).toExtend<DropboxSign<string>>();
    });

    test('allows open without options', () => {
      expectTypeOf(client).toHaveProperty('open').toBeCallableWith(url);
    });

    test('allows a per-open override', () => {
      expectTypeOf(client).toHaveProperty('open').toBeCallableWith(url, { clientId: 'override' });
    });
  });

  describe('without a constructor client ID', () => {
    const client = new DropboxSign();

    test('allows open with a client ID', () => {
      expectTypeOf(client).toHaveProperty('open').toBeCallableWith(url, { clientId: 'open' });
    });

    test('rejects open without a client ID', () => {
      // @ts-expect-error clientId is required when the constructor does not receive one.
      expectTypeOf(client).toHaveProperty('open').toBeCallableWith(url);
    });
  });

  describe('with other constructor defaults', () => {
    const client = new DropboxSign({ locale: 'pl-PL' });

    test('allows open with a client ID', () => {
      expectTypeOf(client).toHaveProperty('open').toBeCallableWith(url, { clientId: 'open' });
    });

    test('rejects open without a client ID', () => {
      // @ts-expect-error Other defaults do not make clientId optional in open().
      expectTypeOf(client).toHaveProperty('open').toBeCallableWith(url);
    });
  });

  describe('with an optional constructor client ID', () => {
    const options: DropboxSignOptions = Math.random() ? { clientId: 'maybe' } : {};
    const client = new DropboxSign(options);

    test('allows open with a definite client ID', () => {
      expectTypeOf(client).toHaveProperty('open').toBeCallableWith(url, { clientId: 'required' });
    });

    test('rejects open without a definite client ID', () => {
      // @ts-expect-error An optional constructor clientId is not a safe default.
      expectTypeOf(client).toHaveProperty('open').toBeCallableWith(url);
    });
  });

  test('rejects unknown constructor options', () => {
    // @ts-expect-error Unknown constructor options are rejected.
    expectTypeOf(DropboxSign).toBeConstructibleWith({ unknown: true });
  });

  test('accepts the deprecated test mode alias', () => {
    expectTypeOf<OpenOptions>()
      .toHaveProperty('skipDomainVerification')
      .toEqualTypeOf<boolean | undefined>();
  });

  test('exports LogLevel matching DropboxSignOptions', () => {
    expectTypeOf<LogLevel>().toEqualTypeOf<'off' | 'info' | 'warn' | 'error'>();
    expectTypeOf<DropboxSignOptions['logLevel']>().toEqualTypeOf<LogLevel | undefined>();
  });
});
