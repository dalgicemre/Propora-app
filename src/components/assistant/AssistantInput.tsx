/**
 * The request box on Discover: a large microphone, a text field and a send
 * button. Speech fills the same field the user types in; the transcript
 * stays there so a misheard word can be corrected and sent again.
 */
import { useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, View } from 'react-native';

import { Button, Card, Icon, Segmented, Text, TextField } from '@/components/ui';
import { brand } from '@/brand';
import { useVoiceInput, type VoiceLanguage, type VoiceStatus } from '@/features/assistant/useVoiceInput';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

export interface AssistantInputProps {
  readonly busy: boolean;
  onSubmit(text: string, input: 'voice' | 'text'): void;
}

const ACTIVE: readonly VoiceStatus[] = ['requesting', 'listening', 'transcribing'];

export function AssistantInput({ busy, onSubmit }: AssistantInputProps) {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const [text, setText] = useState('');
  /** The field holds a transcript the user has not changed. */
  const [fromVoice, setFromVoice] = useState(false);
  const [language, setLanguage] = useState<VoiceLanguage>(i18n.language === 'tr' ? 'tr' : 'en');

  const voice = useVoiceInput((transcript) => {
    setText(transcript);
    setFromVoice(true);
    // The request runs at once; the transcript stays in the field to be corrected.
    onSubmit(transcript, 'voice');
  });
  const active = ACTIVE.includes(voice.status);

  const send = () => {
    const value = text.trim();
    if (!value || busy) return;
    onSubmit(value, fromVoice ? 'voice' : 'text');
    setText('');
    setFromVoice(false);
  };

  return (
    <View style={{ gap: spacing.md }} testID="assistant-input">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Pressable
          testID="assistant-mic"
          accessibilityRole="button"
          accessibilityLabel={active ? t('assistant.voice.stop') : t('assistant.voice.start')}
          accessibilityState={{ busy: active, disabled: busy && !active }}
          disabled={busy && !active}
          onPress={() => (active ? voice.stop() : void voice.start(language))}
          style={({ pressed }) => ({
            width: 64,
            height: 64,
            borderRadius: radii.pill,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: active ? colors.negative : colors.primary,
            opacity: pressed ? 0.85 : busy && !active ? 0.5 : 1,
          })}
        >
          <Icon name={active ? 'stop' : 'mic'} size={28} color={colors.onPrimary} />
        </Pressable>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text variant="headline">{active ? t('assistant.voice.stop') : t('assistant.voice.start')}</Text>
          <Segmented
            size="sm"
            accessibilityLabel={t('assistant.voice.language')}
            value={language}
            onChange={(v) => setLanguage(v)}
            options={[
              { value: 'tr', label: t('assistant.languageOption.tr') },
              { value: 'en', label: t('assistant.languageOption.en') },
            ]}
          />
        </View>
      </View>

      <VoiceStatusLine
        status={voice.status}
        interim={voice.interim}
        errorCode={voice.errorCode}
        canAskAgain={voice.canAskAgain}
        onCancel={voice.cancel}
        onStop={voice.stop}
        onDismiss={voice.dismiss}
      />

      <TextField
        label={t('assistant.inputLabel')}
        value={text}
        placeholder={t('assistant.placeholder')}
        onChangeText={(v) => {
          setText(v);
          setFromVoice(false);
        }}
        onSubmitEditing={send}
        returnKeyType="search"
        submitBehavior="blurAndSubmit"
        multiline
        hint={fromVoice && text ? t('assistant.voice.review') : undefined}
        testID="assistant-text"
      />
      <Button
        label={t('assistant.send')}
        icon="send"
        disabled={!text.trim() || busy}
        loading={busy}
        onPress={send}
        testID="assistant-send"
      />
      {/* Keeps the colour of the spinner consistent with the button when the device reads the request. */}
      {busy ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={colors.textSecondary} />
          <Text variant="footnote" color="textSecondary">
            {t('assistant.thinking')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function VoiceStatusLine({
  status,
  interim,
  errorCode,
  canAskAgain,
  onCancel,
  onStop,
  onDismiss,
}: {
  readonly status: VoiceStatus;
  readonly interim: string;
  readonly errorCode?: string;
  readonly canAskAgain: boolean;
  onCancel(): void;
  onStop(): void;
  onDismiss(): void;
}) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();

  if (status === 'idle') return null;

  if (status === 'requesting' || status === 'listening' || status === 'transcribing') {
    const label =
      status === 'requesting'
        ? t('assistant.voice.requesting')
        : status === 'listening'
          ? t('assistant.voice.listening')
          : t('assistant.voice.transcribing');
    return (
      <Card tone="muted" testID={`assistant-voice-${status}`}>
        <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {status === 'listening' ? (
            <Icon name="mic" size={18} color={colors.negative} />
          ) : (
            <ActivityIndicator size="small" color={colors.textSecondary} />
          )}
          <Text variant="subhead" style={{ flex: 1 }}>
            {label}
          </Text>
        </View>
        {interim ? (
          <Text variant="body" style={{ marginTop: spacing.sm, fontStyle: 'italic' }} testID="assistant-voice-interim">
            {interim}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
          {status === 'listening' ? (
            <Button label={t('assistant.voice.stop')} icon="stop" size="sm" onPress={onStop} testID="assistant-voice-stop" />
          ) : null}
          {status !== 'transcribing' ? (
            <Button label={t('assistant.voice.cancel')} variant="secondary" size="sm" onPress={onCancel} testID="assistant-voice-cancel" />
          ) : null}
        </View>
      </Card>
    );
  }

  const message =
    status === 'denied'
      ? t('assistant.voice.denied', { appName: brand.appName })
      : status === 'unavailable'
        ? t('assistant.voice.unavailable')
        : status === 'no_speech'
          ? t('assistant.voice.noSpeech')
          : status === 'cancelled'
            ? t('assistant.voice.cancelled')
            : t('assistant.voice.failed', { code: errorCode ?? '' });
  const settingsAvailable = status === 'denied' && Platform.OS !== 'web';
  return (
    <Card tone="muted" testID={`assistant-voice-${status}`}>
      <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
        <Icon
          name={status === 'denied' || status === 'unavailable' ? 'micOff' : 'info'}
          size={18}
          color={status === 'cancelled' ? colors.textSecondary : colors.warning}
        />
        <Text variant="footnote" style={{ flex: 1 }}>
          {message}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
        {settingsAvailable && !canAskAgain ? (
          <Button label={t('common.openSettings')} size="sm" variant="secondary" onPress={() => void Linking.openSettings()} />
        ) : null}
        <Button label={t('common.dismiss')} size="sm" variant="ghost" onPress={onDismiss} testID="assistant-voice-dismiss" />
      </View>
    </Card>
  );
}
