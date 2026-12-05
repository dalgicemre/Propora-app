/**
 * The search field on Discover: one line to type a search or a change
 * ("otoparklıları öne al"), with the microphone inside it. Speech fills the
 * same field; the transcript stays there so a misheard word can be corrected
 * and sent again. Listening, stop, cancel and errors show right under it.
 */
import { useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, TextInput, View } from 'react-native';

import { Button, Card, Icon, Text } from '@/components/ui';
import { brand } from '@/brand';
import { useVoiceInput, type VoiceLanguage, type VoiceStatus } from '@/features/assistant/useVoiceInput';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { fontFamilies } from '@/theme/tokens';

export interface AssistantInputProps {
  readonly busy: boolean;
  /** Example text in the empty field; defaults to a follow-up example. */
  readonly placeholder?: string;
  onSubmit(text: string, input: 'voice' | 'text'): void;
}

const ACTIVE: readonly VoiceStatus[] = ['requesting', 'listening', 'transcribing'];

export function AssistantInput({ busy, onSubmit, placeholder }: AssistantInputProps) {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const [text, setText] = useState('');
  /** The field holds a transcript the user has not changed. */
  const [fromVoice, setFromVoice] = useState(false);
  const [focused, setFocused] = useState(false);
  const [language, setLanguage] = useState<VoiceLanguage>(i18n.language === 'tr' ? 'tr' : 'en');

  const voice = useVoiceInput((transcript) => {
    setText(transcript);
    setFromVoice(true);
    // The request runs at once; the transcript stays in the field to be corrected.
    onSubmit(transcript, 'voice');
  });
  const active = ACTIVE.includes(voice.status);
  const hasText = text.trim().length > 0;

  const send = () => {
    const value = text.trim();
    if (!value || busy) return;
    onSubmit(value, fromVoice ? 'voice' : 'text');
    setText('');
    setFromVoice(false);
  };

  return (
    <View style={{ gap: spacing.sm }} testID="assistant-input">
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: 50,
          paddingLeft: spacing.md,
          paddingRight: 5,
          gap: spacing.xs,
          borderRadius: radii.sm,
          borderWidth: focused ? 1.5 : 1,
          borderColor: focused ? colors.text : colors.outline,
          backgroundColor: colors.surface,
        }}
        testID="assistant-panel"
      >
        <Icon name="search" size={18} color={colors.textSecondary} />
        <TextInput
          value={text}
          onChangeText={(v) => {
            setText(v);
            setFromVoice(false);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={send}
          placeholder={placeholder ?? t('discover.searchPlaceholder')}
          placeholderTextColor={colors.textTertiary}
          accessibilityLabel={t('discover.searchLabel')}
          returnKeyType="search"
          submitBehavior="blurAndSubmit"
          // react-native-web reads the older prop (without it Enter adds a line), and a
          // textarea starts two rows tall unless told otherwise.
          {...(Platform.OS === 'web' ? ({ blurOnSubmit: true, rows: 1 } as object) : null)}
          multiline
          maxFontSizeMultiplier={1.6}
          testID="assistant-text"
          style={{
            flex: 1,
            minHeight: 44,
            maxHeight: 110,
            paddingVertical: 12,
            fontFamily: fontFamilies.regular,
            fontSize: 15,
            lineHeight: 20,
            color: colors.text,
            ...(Platform.OS === 'web' ? { outlineStyle: 'none' as never } : null),
          }}
        />
        {hasText ? (
          <Pressable
            onPress={send}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={t('assistant.send')}
            accessibilityState={{ disabled: busy, busy }}
            testID="assistant-send"
            style={({ pressed }) => ({
              width: 40,
              height: 40,
              borderRadius: radii.pill,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.primary,
              opacity: pressed ? 0.85 : busy ? 0.5 : 1,
            })}
          >
            {busy ? <ActivityIndicator size="small" color={colors.onPrimary} /> : <Icon name="send" size={17} color={colors.onPrimary} />}
          </Pressable>
        ) : (
          <Pressable
            onPress={() => setLanguage((l) => (l === 'tr' ? 'en' : 'tr'))}
            disabled={active}
            accessibilityRole="button"
            accessibilityLabel={t('discover.speechLanguage', { language: t(`assistant.languageOption.${language}`) })}
            testID="assistant-voice-language"
            style={({ pressed }) => ({ minWidth: 36, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
          >
            <Text variant="caption" weight="semibold" color="textSecondary">
              {language.toUpperCase()}
            </Text>
          </Pressable>
        )}
        <Pressable
          testID="assistant-mic"
          accessibilityRole="button"
          accessibilityLabel={active ? t('assistant.voice.stop') : t('assistant.voice.start')}
          accessibilityState={{ busy: active, disabled: busy && !active }}
          disabled={busy && !active}
          onPress={() => (active ? voice.stop() : void voice.start(language))}
          style={({ pressed }) => ({
            width: 40,
            height: 40,
            borderRadius: radii.pill,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: active ? colors.negative : hasText ? 'transparent' : colors.primary,
            opacity: pressed ? 0.85 : busy && !active ? 0.5 : 1,
          })}
        >
          <Icon name={active ? 'stop' : 'mic'} size={20} color={active || !hasText ? colors.onPrimary : colors.text} />
        </Pressable>
      </View>

      {fromVoice && hasText ? (
        <Text variant="caption" color="textSecondary" testID="assistant-voice-review">
          {t('assistant.voice.review')}
        </Text>
      ) : null}

      <VoiceStatusLine
        status={voice.status}
        interim={voice.interim}
        errorCode={voice.errorCode}
        canAskAgain={voice.canAskAgain}
        onCancel={voice.cancel}
        onStop={voice.stop}
        onDismiss={voice.dismiss}
      />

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
