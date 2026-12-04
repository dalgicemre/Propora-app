import { router } from 'expo-router';

import { ListRow } from '@/components/ui';
import { LEARN_TOPICS } from '@/features/learn/topics';
import { useTranslation } from '@/i18n';

export function LearnList({ limit }: { readonly limit?: number }) {
  const { t } = useTranslation();
  const topics = limit ? LEARN_TOPICS.slice(0, limit) : LEARN_TOPICS;
  return (
    <>
      {topics.map((topic, i) => (
        <ListRow
          key={topic.id}
          icon={topic.icon}
          title={t(`learn.topics.${topic.id}.title`)}
          subtitle={`${t(`learn.topics.${topic.id}.summary`)} · ${t('learn.readTime', { minutes: topic.minutes })}`}
          divider={i < topics.length - 1}
          onPress={() => router.push({ pathname: '/learn/[topic]', params: { topic: topic.id } })}
        />
      ))}
    </>
  );
}
