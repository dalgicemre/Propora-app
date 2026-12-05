/**
 * Property search by conversation, at the top of Discover: speak or type a
 * request, see the criteria the app understood as chips, and the numbered
 * results the next request can refer to.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Badge, Button, Card, Icon, Section, Text } from '@/components/ui';
import { choiceLabel } from '@/features/assistant/reply';
import { useAssistantStore, type AssistantCard, type Turn } from '@/features/assistant/store';
import { useAssistant, type AssistantView } from '@/features/assistant/useAssistant';
import { METRO_ATTRIBUTION } from '@/features/listings/metro/sofia';
import { useMarketRentals } from '@/features/listings/providers';
import { useListingSearchStore } from '@/features/listings/store';
import type { Listing, RentalListing } from '@/features/listings/types';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { track } from '@/lib/analytics';
import { useTheme } from '@/theme/ThemeProvider';

import { AssistantInput } from './AssistantInput';
import { CompareCard } from './CompareCard';
import { CriteriaChips } from './CriteriaChips';
import { RentEvidenceCard } from './RentEvidenceCard';
import { ResultRow } from './ResultRow';

const RECENT_TURNS = 6;

export function AssistantPanel() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const view = useAssistant();
  const mode = useListingSearchStore((s) => s.mode);
  const rentals = useMarketRentals(mode, view.criteria.market);
  const turns = useAssistantStore((s) => s.turns);
  const busy = useAssistantStore((s) => s.busy);
  const hasSearch = useAssistantStore((s) => s.hasSearch);
  const reset = useAssistantStore((s) => s.reset);
  const [showEarlier, setShowEarlier] = useState(false);

  const visibleTurns = showEarlier ? turns : turns.slice(-RECENT_TURNS);

  return (
    <Section
      title={t('assistant.title')}
      caption={t('assistant.subtitle')}
      actionLabel={turns.length ? t('assistant.reset') : undefined}
      onAction={() => {
        reset();
        useListingSearchStore.getState().reset();
      }}
    >
      <Card testID="assistant-panel">
        <AssistantInput busy={busy} onSubmit={(text, input) => void view.submit(text, input)} />
      </Card>

      {mode === 'demo' ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }} testID="assistant-demo-notice">
          <Icon name="warning" size={14} color={colors.warning} style={{ marginTop: 2 }} />
          <Text variant="caption" color="textSecondary" style={{ flex: 1 }}>
            {t('assistant.demoNotice')}
          </Text>
        </View>
      ) : null}

      <Button
        label={t('assistant.allFilters')}
        icon="tune"
        variant="ghost"
        size="sm"
        onPress={() => router.push({ pathname: '/listings', params: { market: view.criteria.market } })}
        style={{ alignSelf: 'flex-start' }}
        testID="assistant-all-filters"
      />

      {turns.length === 0 ? <Examples onPick={(text) => void view.submit(text, 'text')} busy={busy} /> : null}

      {turns.length > visibleTurns.length ? (
        <Button
          label={t('assistant.showEarlier')}
          variant="ghost"
          size="sm"
          onPress={() => setShowEarlier(true)}
          style={{ alignSelf: 'flex-start' }}
        />
      ) : null}
      <View style={{ gap: spacing.sm }} testID="assistant-conversation">
        {visibleTurns.map((turn) => (
          <TurnView key={turn.id} turn={turn} view={view} rentals={rentals.data ?? []} busy={busy} />
        ))}
      </View>

      {hasSearch ? <Results view={view} /> : null}
    </Section>
  );
}

function Examples({ onPick, busy }: { onPick(text: string): void; readonly busy: boolean }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const examples = [t('assistant.example1'), t('assistant.example2')];
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="caption" color="textTertiary">
        {t('assistant.examplesTitle')}
      </Text>
      {examples.map((e, i) => (
        <Card key={e} tone="muted" onPress={busy ? undefined : () => onPick(e)} testID={`assistant-example-${i + 1}`}>
          <Text variant="footnote">{e}</Text>
        </Card>
      ))}
    </View>
  );
}

function TurnView({
  turn,
  view,
  rentals,
  busy,
}: {
  readonly turn: Turn;
  readonly view: AssistantView;
  readonly rentals: readonly RentalListing[];
  readonly busy: boolean;
}) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing, radii } = useTheme();

  if (turn.role === 'user') {
    return (
      <View
        style={{
          alignSelf: 'flex-end',
          maxWidth: '88%',
          backgroundColor: colors.surfaceMuted,
          borderRadius: radii.lg,
          padding: spacing.md,
          gap: 2,
        }}
        testID="assistant-turn-user"
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          {turn.input === 'voice' ? <Icon name="mic" size={12} color={colors.textTertiary} /> : null}
          <Text variant="caption" color="textTertiary">
            {t('assistant.you')}
          </Text>
        </View>
        <Text variant="body">{turn.text}</Text>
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
      <Card>
        <Text variant="body" accessibilityLiveRegion="polite" testID="assistant-reply">
          {turn.text}
        </Text>
        {interpreted ? (
          <Text variant="caption" color="textTertiary" style={{ marginTop: spacing.sm }} testID="assistant-interpreter">
            {interpreted}
          </Text>
        ) : null}
        {turn.choices?.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md }}>
            {turn.choices.map((c, i) => {
              const label = choiceLabel(c.patch, view.criteria, t, fmt);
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
      </Card>
      {turn.cards?.map((card, i) => (
        <CardView key={`${turn.id}-${i}`} card={card} all={view} rentals={rentals} />
      ))}
    </View>
  );
}

function CardView({ card, all, rentals }: { readonly card: AssistantCard; readonly all: AssistantView; readonly rentals: readonly RentalListing[] }) {
  const byId = (id: string): Listing | undefined => all.everything.find((l) => l.id === id);
  if (card.kind === 'rent') {
    const listing = byId(card.listingId);
    return listing ? <RentEvidenceCard listing={listing} position={card.position} rentals={rentals} /> : null;
  }
  const items = card.items.flatMap((i) => {
    const listing = byId(i.listingId);
    return listing ? [{ listing, position: i.position }] : [];
  });
  return items.length >= 2 ? <CompareCard items={items} rentals={rentals} /> : null;
}

function Results({ view }: { readonly view: AssistantView }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const selectedId = useAssistantStore((s) => s.selectedId);
  const select = useAssistantStore((s) => s.select);
  const showMore = useAssistantStore((s) => s.showMore);
  const mode = useListingSearchStore((s) => s.mode);
  const { criteria, results, shown } = view;

  return (
    <View style={{ gap: spacing.sm }} testID="assistant-results">
      <Text variant="overline" color="textSecondary" accessibilityRole="header">
        {t('assistant.criteriaTitle')}
      </Text>
      <CriteriaChips criteria={criteria} />
      <Text variant="caption" color="textTertiary">
        {t('assistant.criteriaHint')}
      </Text>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: spacing.md }}>
        <Text variant="overline" color="textSecondary" accessibilityRole="header">
          {t('assistant.results.title')}
        </Text>
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/listings', params: { market: criteria.market } })}
          testID="assistant-open-all"
        >
          <Text variant="subhead" style={{ color: colors.accentText }}>
            {t('assistant.results.openAll')}
          </Text>
        </Pressable>
      </View>
      <Text variant="footnote" color="textSecondary" testID="assistant-results-count">
        {t('assistant.results.count', { count: results.length })}
      </Text>
      {criteria.sort === 'metro_distance' ? (
        <View style={{ gap: 2 }} testID="assistant-metro-basis">
          <Text variant="caption" color="textSecondary">
            {t('assistant.results.basisMetro')}
          </Text>
          <Text variant="caption" color="textTertiary">
            {t('assistant.metro.basis', { attribution: METRO_ATTRIBUTION })} {t('assistant.metro.missingStations')}
          </Text>
        </View>
      ) : null}
      {criteria.parking === 'preferred' ? (
        <Text variant="caption" color="textSecondary" testID="assistant-parking-basis">
          {t('assistant.results.basisParking')}
        </Text>
      ) : null}
      {view.missingRates.length ? <Badge label={t('listings.missingRate', { pairs: view.missingRates.join(', ') })} tone="warning" /> : null}

      {shown.map((l, i) => (
        <ResultRow
          key={l.id}
          listing={l}
          position={i + 1}
          selected={l.id === selectedId}
          onPress={() => {
            select(l.id);
            track('listing_opened', { mode, from: 'assistant' });
            router.push({ pathname: '/listings/[id]', params: { id: l.id } });
          }}
        />
      ))}
      {results.length > shown.length ? (
        <Button
          label={t('assistant.results.showMore', { count: results.length - shown.length })}
          variant="secondary"
          size="sm"
          onPress={showMore}
          testID="assistant-show-more"
        />
      ) : null}
    </View>
  );
}
