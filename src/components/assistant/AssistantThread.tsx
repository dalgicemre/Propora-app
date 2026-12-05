/**
 * The search conversation on Discover, kept short: the last request and the
 * app's reply (with its question, comparison or rent evidence). Earlier
 * messages open on request. The list below the chips is the result.
 */
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Icon, Text } from '@/components/ui';
import { choiceLabel } from '@/features/assistant/reply';
import { useAssistantStore, type AssistantCard, type Turn } from '@/features/assistant/store';
import type { AssistantView } from '@/features/assistant/useAssistant';
import type { Listing } from '@/features/listings/types';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

import { CompareCard } from './CompareCard';
import { RentEvidenceCard } from './RentEvidenceCard';

export function AssistantThread({ view }: { readonly view: AssistantView }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const turns = useAssistantStore((s) => s.turns);
  const busy = useAssistantStore((s) => s.busy);
  const reset = useAssistantStore((s) => s.reset);
  const [expanded, setExpanded] = useState(false);
  if (!turns.length) return null;

  // The last exchange: the last request and everything after it.
  let lastUser = -1;
  turns.forEach((turn, i) => {
    if (turn.role === 'user') lastUser = i;
  });
  const start = expanded ? 0 : Math.max(lastUser, 0);
  const earlier = start;

  return (
    <View style={{ gap: spacing.sm }} testID="assistant-conversation">
      {turns.length > 2 || expanded ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {expanded || earlier > 0 ? (
            <Pressable
              onPress={() => setExpanded((e) => !e)}
              accessibilityRole="button"
              hitSlop={8}
              testID="assistant-show-earlier"
              style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
            >
              <Text variant="caption" color="textSecondary">
                {expanded ? t('discover.conversation.hide') : t('discover.conversation.show', { count: earlier })}
              </Text>
            </Pressable>
          ) : (
            <View />
          )}
          <Pressable onPress={reset} accessibilityRole="button" hitSlop={8} testID="assistant-clear" style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
            <Text variant="caption" color="textSecondary">
              {t('discover.conversation.clear')}
            </Text>
          </Pressable>
        </View>
      ) : null}
      {turns.slice(start).map((turn) => (
        <TurnView key={turn.id} turn={turn} view={view} busy={busy} />
      ))}
    </View>
  );
}

function TurnView({ turn, view, busy }: { readonly turn: Turn; readonly view: AssistantView; readonly busy: boolean }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing } = useTheme();

  if (turn.role === 'user') {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs }} testID="assistant-turn-user">
        <Icon name={turn.input === 'voice' ? 'mic' : 'search'} size={14} color={colors.textTertiary} style={{ marginTop: 2 }} />
        {/* One line: the chips above already show how it was read. */}
        <Text variant="footnote" color="textSecondary" numberOfLines={1} accessibilityLabel={turn.text} style={{ flexShrink: 1 }}>
          {`“${turn.text}”`}
        </Text>
      </View>
    );
  }

  const interpreted =
    turn.interpreter === 'ai'
      ? t('assistant.interpreted.ai')
      : turn.interpreter === 'device' && turn.fallbackReason
        ? t('assistant.interpreted.fallback', {
            reason: t(`assistant.fallbackReason.${turn.fallbackReason as 'not_configured'}`, { defaultValue: turn.fallbackReason }),
          })
        : turn.interpreter === 'device'
          ? t('assistant.interpreted.device')
          : undefined;

  return (
    <View style={{ gap: spacing.sm }} testID="assistant-turn-assistant">
      <View style={{ borderLeftWidth: 2, borderLeftColor: colors.accentText, paddingLeft: spacing.md, gap: spacing.xs }}>
        <Text variant="callout" accessibilityLiveRegion="polite" testID="assistant-reply">
          {turn.text}
        </Text>
        {interpreted ? (
          <Text variant="caption" color="textTertiary" testID="assistant-interpreter">
            {interpreted}
          </Text>
        ) : null}
        {turn.choices?.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs }}>
            {turn.choices.map((c, i) => {
              const label = choiceLabel(c.patch, view.criteria, t, fmt, c.topic);
              return (
                <Button
                  key={label}
                  label={label}
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onPress={() => view.choose(c, label)}
                  testID={`assistant-choice-${i + 1}`}
                />
              );
            })}
          </View>
        ) : null}
      </View>
      {turn.cards?.map((card, i) => <CardView key={`${turn.id}-${i}`} card={card} view={view} />)}
    </View>
  );
}

function CardView({ card, view }: { readonly card: AssistantCard; readonly view: AssistantView }) {
  const byId = (id: string): Listing | undefined => view.everything.find((l) => l.id === id);
  if (card.kind === 'rent') {
    const listing = byId(card.listingId);
    return listing ? <RentEvidenceCard listing={listing} position={card.position} rentals={view.rentals} /> : null;
  }
  const items = card.items.flatMap((i) => {
    const listing = byId(i.listingId);
    return listing ? [{ listing, position: i.position }] : [];
  });
  return items.length >= 2 ? <CompareCard items={items} rentals={view.rentals} /> : null;
}
