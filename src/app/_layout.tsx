import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider as NavigationThemeProvider,
  type ErrorBoundaryProps,
  type Theme as NavTheme,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, type PropsWithChildren } from 'react';
import { Alert, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Button, Text } from '@/components/ui';
import { startAuthListener, useAuth } from '@/data/auth';
import { configurePurchases, identifyPurchaser } from '@/data/subscriptions';
import { supabase } from '@/data/supabase';
import { hasLocalData, migrateLocalData } from '@/data/sync';
import { useHydration } from '@/hooks/useHydration';
import { applyLanguage, i18n, useTranslation } from '@/i18n';
import { reportError, startMonitoring } from '@/lib/monitoring';
import { useSettings } from '@/stores/settings';
import { appFonts } from '@/theme/fonts';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { fontFamilies } from '@/theme/tokens';

void SplashScreen.preventAutoHideAsync();

export const unstable_settings = { anchor: '(tabs)' };

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
    mutations: { onError: (error) => reportError(error) },
  },
});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(appFonts);
  const hydrated = useHydration();
  const ready = (fontsLoaded || fontError !== null) && hydrated;

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  return (
    <Providers>
      <Bootstrap />
      <AppStack />
    </Providers>
  );
}

function Providers({ children }: PropsWithChildren) {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AppNavigationTheme>{children}</AppNavigationTheme>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

/** Feeds our design tokens to native headers, tab bars and transitions. */
function AppNavigationTheme({ children }: PropsWithChildren) {
  const { colors, scheme } = useTheme();
  const theme = useMemo<NavTheme>(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.primary,
        background: colors.background,
        card: colors.background,
        text: colors.text,
        border: colors.border,
        notification: colors.negative,
      },
      fonts: {
        ...base.fonts,
        regular: { fontFamily: fontFamilies.regular, fontWeight: '400' },
        medium: { fontFamily: fontFamilies.medium, fontWeight: '500' },
        bold: { fontFamily: fontFamilies.semibold, fontWeight: '600' },
        heavy: { fontFamily: fontFamilies.semibold, fontWeight: '600' },
      },
    };
  }, [colors, scheme]);
  return (
    <NavigationThemeProvider value={theme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <WebFocusRing color={colors.focus} />
      {children}
    </NavigationThemeProvider>
  );
}

/**
 * On the web, a visible focus ring on every control reached with the
 * keyboard (not on mouse or touch), in the theme's focus colour.
 */
function WebFocusRing({ color }: { readonly color: string }) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const style = document.createElement('style');
    style.setAttribute('data-focus-ring', '');
    style.textContent = `:focus-visible { outline: 3px solid ${color} !important; outline-offset: 2px; } :focus:not(:focus-visible) { outline: none; }`;
    document.head.appendChild(style);
    return () => style.remove();
  }, [color]);
  return null;
}

/** One-time services and reactions to sign-in, language and consent changes. */
function Bootstrap() {
  const language = useSettings((s) => s.language);
  const crashConsent = useSettings((s) => s.crashReportingConsent);
  const userId = useAuth((s) => s.session?.user.id ?? null);
  const previousUser = useRef<string | null>(null);

  useEffect(() => {
    startAuthListener();
    configurePurchases();
  }, []);

  useEffect(() => startMonitoring(crashConsent), [crashConsent]);
  useEffect(() => applyLanguage(language), [language]);

  useEffect(() => {
    void identifyPurchaser(userId).catch(reportError);
    const signedInNow = userId && previousUser.current !== userId;
    previousUser.current = userId;
    if (!signedInNow || !supabase || !hasLocalData()) return;
    // Guest records move into the new account once, then the device copy is cleared.
    migrateLocalData(supabase)
      .then(() => {
        void queryClient.invalidateQueries();
        Alert.alert(i18n.t('auth.localDataMoved'));
      })
      .catch(reportError);
  }, [userId]);

  return null;
}

function AppStack() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerBackButtonDisplayMode: 'minimal',
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { fontFamily: fontFamilies.semibold, color: colors.text },
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="analysis/edit" options={{ title: t('analyzer.newTitle') }} />
      <Stack.Screen name="analysis/from-listing" options={{ title: t('listings.fromListingTitle') }} />
      <Stack.Screen name="analysis/preview" options={{ title: t('results.title') }} />
      <Stack.Screen name="listings/index" options={{ title: t('listings.title') }} />
      <Stack.Screen name="listings/[id]" options={{ title: '' }} />
      <Stack.Screen name="similar/[id]" options={{ title: t('discover.similar.title') }} />
      <Stack.Screen name="more-homes" options={{ title: t('discover.more.title') }} />
      <Stack.Screen name="analysis/[id]" options={{ title: t('results.title') }} />
      <Stack.Screen name="calculator" options={{ title: t('calculator.title') }} />
      <Stack.Screen name="compare" options={{ title: t('compare.title') }} />
      <Stack.Screen name="saved" options={{ title: t('saved.title') }} />
      <Stack.Screen name="report" options={{ title: t('report.title'), headerTitle: '' }} />
      <Stack.Screen name="overview" options={{ title: '' }} />
      <Stack.Screen name="portfolio" options={{ title: '' }} />
      <Stack.Screen name="property/edit" options={{ title: t('property.newTitle') }} />
      <Stack.Screen name="property/[id]" options={{ title: '' }} />
      <Stack.Screen name="property/valuation" options={{ title: t('valuation.title'), presentation: 'modal' }} />
      <Stack.Screen name="property/transaction" options={{ title: t('transaction.title'), presentation: 'modal' }} />
      <Stack.Screen name="property/document" options={{ title: t('property.addDocument'), presentation: 'modal' }} />
      <Stack.Screen name="rentals" options={{ title: t('rentals.title') }} />
      <Stack.Screen name="notifications" options={{ title: t('notifications.title') }} />
      <Stack.Screen name="reports" options={{ title: t('reports.title') }} />
      <Stack.Screen name="settings" options={{ title: t('settings.title') }} />
      <Stack.Screen name="exchange-rates" options={{ title: t('settings.exchangeRates') }} />
      <Stack.Screen name="customize" options={{ title: t('widgets.title'), presentation: 'modal' }} />
      <Stack.Screen name="subscription" options={{ title: '', presentation: 'modal' }} />
      <Stack.Screen name="sign-in" options={{ title: '', presentation: 'modal' }} />
      <Stack.Screen name="auth-callback" options={{ title: '' }} />
      <Stack.Screen name="reset-password" options={{ title: t('auth.newPassword') }} />
      <Stack.Screen name="help" options={{ title: t('help.title') }} />
      <Stack.Screen name="privacy" options={{ title: t('privacy.title') }} />
      <Stack.Screen name="learn/[topic]" options={{ title: t('learn.title') }} />
    </Stack>
  );
}

/** Last-resort screen for render errors, reported to crash reporting when enabled. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => reportError(error), [error]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 }}>
      <Text variant="title2" align="center">
        {i18n.t('common.errorTitle')}
      </Text>
      <Text variant="body" color="textSecondary" align="center">
        {i18n.t('common.errorBody')}
      </Text>
      <Button label={i18n.t('common.retry')} onPress={() => void retry()} />
    </View>
  );
}
