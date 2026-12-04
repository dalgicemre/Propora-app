import type { TFunction } from 'i18next';

import { en } from './en';

type ValidationKey = keyof typeof en.validation;

function isValidationKey(code: string): code is ValidationKey {
  return Object.prototype.hasOwnProperty.call(en.validation, code);
}

/** Localized message for a validation code from the engine schema. */
export function validationMessage(t: TFunction, code: string | undefined): string | null {
  if (!code) return null;
  return isValidationKey(code) ? t(`validation.${code}`) : t('validation.invalid_type');
}
