import type { ValueOf } from './utils/types';

export const locales = {
  CS_CZ: 'cs-CZ', // Czech (Czech Republic)
  DA_DK: 'da-DK', // Danish (Denmark)
  DE_DE: 'de-DE', // German (Germany)
  EN_GB: 'en-GB', // English (Great Britain)
  EN_US: 'en-US', // English (United States)
  ES_LA: 'es-LA', // Spanish (Latin America)
  ES_ES: 'es-ES', // Spanish (Spain)
  FR_FR: 'fr-FR', // French (France)
  ID_ID: 'id-ID', // Indonesian (Indonesia)
  IT_IT: 'it-IT', // Italian (Italy)
  JA_JP: 'ja-JP', // Japanese (Japan)
  KO_KR: 'ko-KR', // Korean (Korea)
  MS_MY: 'ms-MY', // Malaysian (Malaysia)
  NB_NO: 'nb-NO', // Norwegian (Norway)
  NL_NL: 'nl-NL', // Dutch (Netherlands)
  PL_PL: 'pl-PL', // Polish (Poland)
  PT_BR: 'pt-BR', // Portuguese (Brazil)
  RU_RU: 'ru-RU', // Russian (Russia)
  SV_SE: 'sv-SE', // Swedish (Sweden)
  TH_TH: 'th-TH', // Thai (Thailand)
  UK_UA: 'uk-UA', // Ukrainian (Ukraine)
  ZH_CN: 'zh-CN', // Chinese (Simplified) (China)
  ZH_TW: 'zh-TW', // Chinese (Taiwan)
} as const;

/**
 * A Dropbox Sign product locale.
 *
 * Known values are available through `locales`, but the string remains open so newly supported
 * product locales do not require a library release.
 */
export type Locale = ValueOf<typeof locales> | (string & Record<never, never>);
