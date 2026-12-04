import Constants from 'expo-constants';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { View } from 'react-native';

import { brand } from '@/brand';
import { Badge, Button, Card, ListRow, Screen, Section, Text } from '@/components/ui';
import { signOut, useAuth } from '@/data/auth';
import { isSupabaseConfigured } from '@/data/supabase';
import { useSubscription } from '@/data/subscriptions';
import { countryName, flag } from '@/domain/reference';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { D } from '@/lib/finance';
import { reportError } from '@/lib/monitoring';
import { useProfile } from '@/stores/profile';
import { useTheme } from '@/theme/ThemeProvider';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { spacing } = useTheme();
  const session = useAuth((s) => s.session);
  const isPro = useSubscription((s) => s.isPro);
  const managementUrl = useSubscription((s) => s.managementUrl);
  const profile = useProfile();
  const notSet = t('profile.notSet');

  return (
    <Screen title={t('profile.title')} testID="profile-screen">
      <Section>
        <Card>
          {session ? (
            <View style={{ gap: spacing.md }}>
              <Text variant="headline">{t('profile.signedInAs', { email: session.user.email ?? '' })}</Text>
              <Button
                label={t('profile.signOut')}
                variant="secondary"
                size="sm"
                icon="logout"
                onPress={() => void signOut().catch(reportError)}
                style={{ alignSelf: 'flex-start' }}
                testID="sign-out"
              />
            </View>
          ) : (
            <View style={{ gap: spacing.sm }}>
              <Text variant="headline">{t('profile.guest')}</Text>
              <Text variant="footnote" color="textSecondary">
                {t('profile.guestBody')}
              </Text>
              {isSupabaseConfigured ? (
                <Button
                  label={t('profile.signIn')}
                  size="sm"
                  onPress={() => router.push('/sign-in')}
                  style={{ alignSelf: 'flex-start', marginTop: spacing.sm }}
                  testID="profile-sign-in"
                />
              ) : null}
            </View>
          )}
        </Card>
      </Section>

      <Section title={t('profile.plan')}>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="headline">{isPro ? t('profile.proActive') : t('profile.freePlan')}</Text>
            <Badge label={isPro ? t('common.pro') : t('common.free')} tone={isPro ? 'accent' : 'neutral'} />
          </View>
          {isPro ? (
            managementUrl ? (
              <Button
                label={t('profile.manage')}
                variant="secondary"
                size="sm"
                onPress={() => void WebBrowser.openBrowserAsync(managementUrl)}
                style={{ alignSelf: 'flex-start', marginTop: spacing.md }}
              />
            ) : null
          ) : (
            <Button
              label={t('subscription.seePlans')}
              size="sm"
              icon="premium"
              onPress={() => router.push('/subscription')}
              style={{ alignSelf: 'flex-start', marginTop: spacing.md }}
              testID="profile-upgrade"
            />
          )}
        </Card>
      </Section>

      <Section title={t('profile.investorProfile')} actionLabel={t('common.edit')} onAction={() => router.push({ pathname: '/onboarding', params: { edit: '1' } })}>
        <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
          <ListRow
            title={t('onboarding.basics.country')}
            value={profile.countryOfResidence ? `${flag(profile.countryOfResidence)} ${countryName(profile.countryOfResidence, fmt.locale)}` : notSet}
            valueTone="secondary"
          />
          <ListRow
            title={t('onboarding.experience.title')}
            value={profile.experience ? t(`onboarding.experience.${profile.experience}`) : notSet}
            valueTone="secondary"
          />
          <ListRow
            title={t('home.targetYield')}
            value={profile.expectedYield ? fmt.percent(D(profile.expectedYield), 1) : notSet}
            valueTone="secondary"
          />
          <ListRow
            title={t('home.targetMarkets')}
            value={profile.targetCountries.length ? profile.targetCountries.map(flag).join(' ') : notSet}
            valueTone="secondary"
            divider={false}
          />
        </Card>
      </Section>

      <Section>
        <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
          <ListRow icon="bookmark" title={t('profile.savedOpportunities')} onPress={() => router.push('/saved')} />
          <ListRow icon="payments" title={t('profile.rentals')} onPress={() => router.push('/rentals')} />
          <ListRow icon="notifications" title={t('profile.notifications')} onPress={() => router.push('/notifications')} />
          <ListRow icon="document" title={t('profile.reports')} onPress={() => router.push('/reports')} />
          <ListRow icon="settings" title={t('profile.settings')} onPress={() => router.push('/settings')} testID="profile-settings" />
          <ListRow icon="shield" title={t('profile.privacy')} onPress={() => router.push('/privacy')} />
          <ListRow icon="help" title={t('profile.help')} onPress={() => router.push('/help')} divider={false} />
        </Card>
      </Section>

      <View style={{ alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xl }}>
        <View style={{ flexDirection: 'row', gap: spacing.lg }}>
          <Text variant="footnote" color="accentText" onPress={() => void WebBrowser.openBrowserAsync(brand.web.termsUrl)} accessibilityRole="link">
            {t('profile.terms')}
          </Text>
          <Text
            variant="footnote"
            color="accentText"
            onPress={() => void WebBrowser.openBrowserAsync(brand.web.privacyPolicyUrl)}
            accessibilityRole="link"
          >
            {t('profile.privacyPolicy')}
          </Text>
        </View>
        <Text variant="caption" color="textTertiary" align="center">
          {t('profile.legal', { entity: brand.legal.entityName, version: Constants.expoConfig?.version ?? '' })}
        </Text>
      </View>
    </Screen>
  );
}
