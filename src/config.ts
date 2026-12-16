import type { Locale } from './locales';
import type { LogLevel } from './utils/logger';
import { prepare, v, type PreparedValidator } from './utils/validation';

type ValidationSchema = {
  [K in keyof Required<FinalConfig>]: PreparedValidator<K, Partial<FinalConfig>[K]>;
};

const schema: ValidationSchema = {
  clientId: prepare(v.required, v.string, v.nonEmpty),
  locale: prepare(v.string),
  allowCancel: prepare(v.required, v.boolean),
  debug: prepare(v.required, v.boolean),
  testMode: prepare(v.required, v.boolean),
  skipDomainVerification: prepare(v.boolean),
  timeout: prepare(v.required, v.positiveNumber),
  redirectTo: prepare(v.string),
  container: prepare(v.element),
  allowViewportOverride: prepare(v.required, v.boolean),
  whiteLabeling: prepare(v.object),
  iframeTitle: prepare(v.required, v.string, v.nonEmpty),
  closeButtonLabel: prepare(v.required, v.string, v.nonEmpty),
  dialogLabel: prepare(v.string, v.nonEmpty),
};
const fields = Object.keys(schema) as Array<keyof ValidationSchema>;

export const validateConfig = (config: Partial<FinalConfig>): FinalConfig => {
  const errors = fields.flatMap(<K extends keyof ValidationSchema>(key: K) => {
    const validator = schema[key]!;
    return validator([key, config[key]]);
  });

  if (errors.length) {
    throw new TypeError(`Config validation failed:\n\n${errors.join('\n')}`);
  }

  return config as FinalConfig;
};

export interface OpenOptions {
  /**
   * Your Dropbox Sign API App's client ID.
   *
   * This value overrides the constructor's client ID for the current session. It is required when
   * the client was constructed without a client ID.
   */
  clientId?: string;

  /**
   * The locale code that will be used to determine
   * which language the embedded request will be displayed in.
   * For a list of Dropbox Sign's supported languages, visit our
   * [Languages](https://help.dropbox.com/integrations/force-foreign-language-on-signer-page) page.
   * If no locale is specified, Dropbox Sign will attempt to determine
   * the user's preferred language by their browser settings
   * or fall back to English.
   *
   * **Note:** Czech (`CS_CZ`) is only supported by Embedded Signing.
   *
   * @example "pl-PL"
   * @example `locales.ZH_CN`
   */
  locale?: Locale;

  /**
   * The URL where the user will be redirected after completing the embedded workflow.
   *
   * @example "https://example.com/thank-you"
   */
  redirectTo?: string;

  /**
   * Value of `title` attribute on the rendered iframe.
   * Provides better accessibility for vision impaired users.
   *
   * @default "Dropbox Sign Embedded"
   */
  iframeTitle?: string;

  /**
   * Value of `aria-label` attribute of the rendered modal.
   * Provides better accessibility for vision impaired users.
   *
   * **Note:** This parameter is not used if `container` parameter has been provided.
   *
   * @default "Sign document" or "Prepare document"
   */
  dialogLabel?: string;

  /**
   * Value of `aria-label` attribute of the close button in the rendered modal.
   * Provides better accessibility for vision impaired users.
   *
   * **Note:** This parameter is not used if `container` parameter has been provided.
   *
   * @default "Close"
   */
  closeButtonLabel?: string;

  /**
   * Whether the user should be able to close the iFrame without finishing the request.
   *
   * @default true
   */
  allowCancel?: boolean;

  /**
   * Enables the embedded product's debug mode for signing flows.
   *
   * This does not control logs from this package. Use the constructor-only `logLevel` option for
   * package logs. Requesting and template flows ignore this value.
   *
   * @default false
   */
  debug?: boolean;

  /**
   * Whether or not to skip the domain verification step. Useful during development,
   * when testing on domains that don't match the API app's domain, e.g. `localhost`.
   *
   * **Note:** This will only be honored if the signature request was created with `test_mode=1`.
   *
   * @default false
   */
  testMode?: boolean;

  /**
   * Deprecated alias for `testMode`.
   *
   * When both properties are set at the same level, `testMode` takes precedence.
   *
   * @deprecated Use `testMode` instead.
   */
  skipDomainVerification?: boolean;

  /**
   * How long (in milliseconds) to wait for the app to initialize before aborting.
   *
   * @default 30_000
   */
  timeout?: number;

  /**
   * By default a modal will be opened, but by specifying this field,
   * you can choose a DOM element on the page in which the iFrame will be embedded.
   *
   * @example document.getElementById("sign-here")
   */
  container?: HTMLElement;

  /**
   * Allows the library to override the viewport meta tag, if there is one, to improve behavior on mobile devices.
   *
   * @default false
   */
  allowViewportOverride?: boolean;

  /**
   * Per-request signer style overrides for customers with Premium Branding.
   *
   * The current product applies these overrides to embedded signing only. Requesting and template
   * flows use the API app's branding configuration.
   *
   * For supported plans and validation rules, see the
   * [Premium Branding](https://developers.hellosign.com/api/manual-reference-pages/premium-branding)
   * documentation.
   */
  whiteLabeling?: WhiteLabelingOptions;
}

/**
 * Per-request Premium Branding overrides.
 *
 * Color values must be six-digit hexadecimal strings. The leading `#` is optional.
 * When a hover color is omitted, Dropbox Sign uses its corresponding base color.
 */
export interface WhiteLabelingOptions {
  /** Signer page background color. */
  page_background_color?: string;

  /** Signer header background color. */
  header_background_color?: string;

  /** Primary signer text color. */
  text_color1?: string;

  /** Secondary signer text color. */
  text_color2?: string;

  /** Link color. */
  link_color?: string;

  /** Primary button background color. */
  primary_button_color?: string;

  /** Primary button text color. */
  primary_button_text_color?: string;

  /** Primary button background color when hovered. */
  primary_button_color_hover?: string;

  /** Primary button text color when hovered. */
  primary_button_text_color_hover?: string;

  /** Secondary button background color. */
  secondary_button_color?: string;

  /** Secondary button text color. */
  secondary_button_text_color?: string;

  /** Secondary button background color when hovered. */
  secondary_button_color_hover?: string;

  /** Secondary button text color when hovered. */
  secondary_button_text_color_hover?: string;

  /** Legal consent text shown before signing. */
  legal_version?: 'terms1' | 'terms2';
}

export interface DropboxSignOptions extends OpenOptions {
  /**
   * The minimum severity logged to the console.
   *
   * @default "off"
   */
  logLevel?: LogLevel;
}

export type DropboxSignConstructorArguments<ClientId extends string | undefined> = [
  ClientId,
] extends [string]
  ? [options: Omit<DropboxSignOptions, 'clientId'> & { clientId: ClientId }]
  : [options?: DropboxSignOptions];

export type DropboxSignOpenArguments<ClientId extends string | undefined> = [ClientId] extends [
  string,
]
  ? [options?: OpenOptions]
  : [options: OpenOptions & { clientId: string }];

type DefaultedOption =
  | 'allowCancel'
  | 'allowViewportOverride'
  | 'closeButtonLabel'
  | 'debug'
  | 'iframeTitle'
  | 'testMode'
  | 'timeout';

export type FinalConfig = Required<Pick<OpenOptions, DefaultedOption | 'clientId'>> &
  Omit<OpenOptions, DefaultedOption | 'clientId'>;
