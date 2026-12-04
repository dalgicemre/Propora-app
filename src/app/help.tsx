/** Frequently asked questions, how calculations work, and contact. */
import * as Linking from 'expo-linking';
import { router } from 'expo-router';

import { Collapsible } from '@/components/common/Collapsible';
import { LearnList } from '@/components/lists/LearnList';
import { Card, ListRow, Screen, Section, Text } from '@/components/ui';
import { brand } from '@/brand';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

const FAQ = ['accuracy', 'marketData', 'currency', 'ai', 'data', 'cancel'] as const;

export default function HelpScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  return (
    <Screen underHeader testID="help-screen">
      <Section title={t('help.faq')}>
        {FAQ.map((k) => (
          <Collapsible key={k} title={t(`help.items.${k}.q`)}>
            <Text color="textSecondary">{t(`help.items.${k}.a`)}</Text>
          </Collapsible>
        ))}
      </Section>
      <Section title={t('help.formulas')}>
        <LearnList />
      </Section>
      <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
        <ListRow
          icon="mail"
          title={t('help.contact')}
          subtitle={t('help.contactBody')}
          onPress={() => void Linking.openURL(`mailto:${brand.contact.supportEmail}`)}
        />
        <ListRow icon="shield" title={t('profile.privacy')} onPress={() => router.push('/privacy')} divider={false} />
      </Card>
    </Screen>
  );
}
