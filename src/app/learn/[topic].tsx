/** A short guide to one investment concept. */
import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { NotFoundView } from '@/components/common/StateViews';
import { Disclaimer, Icon, Screen, Text } from '@/components/ui';
import { isLearnTopic, LEARN_TOPICS } from '@/features/learn/topics';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

export default function LearnTopicScreen() {
  const { topic } = useLocalSearchParams<{ topic: string }>();
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  if (!isLearnTopic(topic)) return <NotFoundView />;
  const meta = LEARN_TOPICS.find((x) => x.id === topic)!;
  const paragraphs = t(`learn.topics.${topic}.body`).split('\n\n');

  return (
    <Screen underHeader testID="learn-topic">
      <Stack.Screen options={{ title: t('learn.title') }} />
      <View style={{ gap: spacing.sm, marginBottom: spacing.xl }}>
        <Icon name={meta.icon} size={28} color={colors.accentText} />
        <Text variant="title1" accessibilityRole="header">
          {t(`learn.topics.${topic}.title`)}
        </Text>
        <Text variant="caption" color="textTertiary">
          {t('learn.readTime', { minutes: meta.minutes })}
        </Text>
      </View>
      <View style={{ gap: spacing.lg, marginBottom: spacing.xl }}>
        {paragraphs.map((p, i) => (
          <Text key={i} style={{ lineHeight: 24 }}>
            {p}
          </Text>
        ))}
      </View>
      <Disclaimer variant="projection" />
    </Screen>
  );
}
