import type { en } from './en';

/** Same shape as the English source, with any string value. */
type Widen<T> = T extends string
  ? string
  : T extends readonly (infer U)[]
    ? readonly Widen<U>[]
    : { readonly [K in keyof T]: Widen<T[K]> };

export type Translation = Widen<typeof en>;

// Type-checked translation keys: t('missing.key') is a compile error.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof en };
    defaultVariables: { appName: string };
  }
}
