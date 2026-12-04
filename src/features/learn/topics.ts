import type { IconName } from '@/components/ui';

/** Education articles; text lives in i18n under learn.topics.<id>. */
export const LEARN_TOPICS = [
  { id: 'yields', icon: 'pieChart', minutes: 2 },
  { id: 'cashFlow', icon: 'payments', minutes: 2 },
  { id: 'leverage', icon: 'bank', minutes: 2 },
  { id: 'irr', icon: 'lineChart', minutes: 3 },
  { id: 'buyingAbroad', icon: 'globe', minutes: 3 },
  { id: 'dataQuality', icon: 'verified', minutes: 1 },
] as const satisfies readonly { id: string; icon: IconName; minutes: number }[];

export type LearnTopicId = (typeof LEARN_TOPICS)[number]['id'];

export function isLearnTopic(id: string | undefined): id is LearnTopicId {
  return LEARN_TOPICS.some((t) => t.id === id);
}
