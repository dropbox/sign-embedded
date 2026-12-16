import type { FinalConfig } from './config';

type IFrameConfigEntry = Pick<
  FinalConfig,
  'clientId' | 'debug' | 'locale' | 'redirectTo' | 'testMode' | 'whiteLabeling'
>;

interface ParamMapper<T> {
  name: string;
  mapper: (value: T) => string | undefined;
}

type IFrameConfigParamMappers = {
  [K in keyof IFrameConfigEntry]: ParamMapper<FinalConfig[K]>;
};

const identity = <T>(value: T): T => value;

const paramMappers: IFrameConfigParamMappers = {
  clientId: {
    name: 'client_id',
    mapper: identity,
  },
  debug: {
    name: 'debug',
    mapper: (value) => (value ? '1' : '0'),
  },
  locale: {
    name: 'user_culture',
    mapper: (value) => value || undefined,
  },
  redirectTo: {
    name: 'redirect_url',
    mapper: identity,
  },
  whiteLabeling: {
    name: 'white_labeling_options',
    mapper: (value) => (value ? JSON.stringify(value) : undefined),
  },
  testMode: {
    name: 'skip_domain_verification',
    mapper: (value) => (value ? '1' : '0'),
  },
};
const configEntriesToMap = Object.keys(paramMappers) as Array<keyof IFrameConfigParamMappers>;

const fixedParams = [
  ['js_version', () => __PKG_VERSION__],
  ['parent_url', () => document.location.href],
] as const;

export const getIframeUrl = (url: string, config: FinalConfig): URL => {
  const frameURL = new URL(url);

  if (frameURL.protocol !== 'https:') {
    throw new Error('The iframe URL must use the HTTPS protocol.');
  }

  const params = new URLSearchParams(frameURL.search);

  const applyConfigEntry = <K extends keyof IFrameConfigEntry>(key: K) => {
    const { mapper, name } = paramMappers[key]!;
    const mappedValue = mapper(config[key]);

    if (mappedValue !== undefined) {
      params.set(name, mappedValue);
    }
  };

  configEntriesToMap.forEach(applyConfigEntry);

  fixedParams.forEach(([key, getValue]) => {
    params.set(key, getValue());
  });

  frameURL.search = params.toString();
  return frameURL;
};
