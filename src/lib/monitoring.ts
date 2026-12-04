/**
 * Crash reporting with Sentry, only when a DSN is configured and the user has
 * not opted out. Events carry no personal data: Sentry's default PII
 * collection stays off and user/request fields are removed before sending.
 *
 * Environment: EXPO_PUBLIC_SENTRY_DSN (public by design; it only allows sending events).
 */
import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
let started = false;

export function startMonitoring(consent: boolean): void {
  if (started || !dsn || !consent) return;
  started = true;
  Sentry.init({
    dsn,
    environment: String(Constants.expoConfig?.extra?.appVariant ?? 'development'),
    release: Constants.expoConfig?.version,
    // Breadcrumbs from console output and touches can carry amounts the user
    // typed, and request URLs can carry signed-file tokens: drop the former,
    // strip query strings from the latter.
    beforeBreadcrumb(breadcrumb) {
      const category = breadcrumb.category ?? '';
      if (category === 'console' || category === 'touch' || category.startsWith('ui.')) return null;
      const url = breadcrumb.data?.url;
      if (typeof url === 'string') breadcrumb.data = { ...breadcrumb.data, url: url.split('?')[0] };
      return breadcrumb;
    },
    beforeSend(event) {
      delete event.user;
      delete event.request;
      return event;
    },
  });
}

export function reportError(error: unknown): void {
  if (started) Sentry.captureException(error);
  else if (__DEV__) console.warn(error);
}
