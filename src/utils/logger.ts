export interface Logger {
  info: (...args: any[]) => void;
  warn: (...args: any[]) => void;
  error: (...args: any[]) => void;
}
export type LogLevel = 'off' | 'info' | 'warn' | 'error';

const levelMasks: Record<LogLevel, number> = {
  off: 0b000,
  error: 0b001,
  warn: 0b011,
  info: 0b111,
};

const noop = () => {};

export const createLogger = (logLevel: LogLevel): Logger => {
  if (!Object.hasOwn(levelMasks, logLevel)) {
    console.warn(
      `[${__PKG_NAME__}:warn]`,
      `Unknown logLevel "${String(logLevel)}". Expected one of: ${Object.keys(levelMasks).join(', ')}. Defaulting to "off".`,
    );
    return { info: noop, warn: noop, error: noop };
  }

  const enabledLevels = levelMasks[logLevel];

  return {
    info:
      enabledLevels & 0b100 ? (...args) => console.info(`[${__PKG_NAME__}:info]`, ...args) : noop,
    warn:
      enabledLevels & 0b010 ? (...args) => console.warn(`[${__PKG_NAME__}:warn]`, ...args) : noop,
    error:
      enabledLevels & 0b001 ? (...args) => console.error(`[${__PKG_NAME__}:error]`, ...args) : noop,
  };
};
