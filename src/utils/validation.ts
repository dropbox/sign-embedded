type ValidatorFn = <T>(value: T) => boolean;
type Validator = [validator: ValidatorFn, message: string];
export type PreparedValidator<K, V> = ([key, value]: [K, V]) => string[];

const isString = (value: unknown): value is string => typeof value === 'string';
const isNonEmpty = (value: unknown): boolean => typeof value !== 'string' || value.trim() !== '';
const isPositiveNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
const isRequired = <T>(value: T | null | undefined): value is T => value != null;
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isElement = (value: unknown): value is HTMLElement => value instanceof HTMLElement;

export const prepare =
  <T>(...validators: Validator[]) =>
  ([key, value]: [string, T]): string[] => {
    const isOptionalAndMissing =
      value === undefined && validators.every(([validator]) => validator !== isRequired);
    if (isOptionalAndMissing) return [];

    return validators.flatMap(([validator, message]) =>
      validator(value) ? [] : [`- "${key}" ${message}`],
    );
  };

export const v = {
  required: [isRequired, 'is required'],
  string: [isString, 'must be a string'],
  nonEmpty: [isNonEmpty, 'must not be empty'],
  positiveNumber: [isPositiveNumber, 'must be a positive finite number'],
  boolean: [isBoolean, 'must be a boolean'],
  object: [isObject, 'must be an object'],
  element: [isElement, 'must be an element'],
} as const satisfies Record<string, Validator>;
