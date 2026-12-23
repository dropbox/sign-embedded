import { afterEach, describe, expect, test, vi } from 'vitest';

import { createLogger, type LogLevel } from './logger';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createLogger', () => {
  test.each([
    ['off', 0, 0, 0],
    ['error', 0, 0, 1],
    ['warn', 0, 1, 1],
    ['info', 1, 1, 1],
  ] satisfies Array<[LogLevel, number, number, number]>)(
    'enables the expected methods for %s',
    (level, infoCalls, warnCalls, errorCalls) => {
      const info = vi.spyOn(console, 'info').mockImplementation(() => {});
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      const logger = createLogger(level);

      logger.info('message');
      logger.warn('message');
      logger.error('message');

      expect(info).toHaveBeenCalledTimes(infoCalls);
      expect(warn).toHaveBeenCalledTimes(warnCalls);
      expect(error).toHaveBeenCalledTimes(errorCalls);
    },
  );

  test('warns and defaults to off for an unknown log level', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    const logger = createLogger('debug' as LogLevel);
    expect(warn).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(':warn]'),
      expect.stringContaining('Unknown logLevel "debug"'),
    );

    warn.mockClear();
    logger.info('ignored');
    logger.warn('ignored');
    logger.error('ignored');

    expect(info).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });
});
