export type ValueOf<T extends Record<string, any>> = T[keyof T];

export type CamelToConstCase<S extends string> = S extends `${infer C}${infer Rest}`
  ? `${C extends Uppercase<C> ? `_${C}` : Uppercase<C>}${CamelToConstCase<Rest>}`
  : '';
