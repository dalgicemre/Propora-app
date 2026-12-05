/**
 * Spoken input for the search assistant. Speech becomes text, the user
 * checks it, and the text then goes through exactly the same path as a typed
 * request: voice is only another way to fill the input.
 *
 * Microphone and speech-recognition access is requested only when the user
 * taps the microphone. On iOS and Android the system asks first; in a
 * browser, the browser asks when listening starts and a refusal arrives as a
 * "not-allowed" error. A refusal, or a device without speech recognition,
 * leaves typing fully usable.
 *
 * Audio is handled by the platform's recognizer (Apple Speech, Google's
 * recognizer on Android, the browser's Web Speech API); the app never stores
 * or uploads a recording.
 */
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
  type ExpoSpeechRecognitionErrorCode,
} from 'expo-speech-recognition';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

export type VoiceLanguage = 'tr' | 'en';
export const VOICE_LOCALES: Readonly<Record<VoiceLanguage, string>> = { tr: 'tr-TR', en: 'en-US' };

export type VoiceStatus =
  | 'idle'
  | 'requesting'
  | 'listening'
  | 'transcribing'
  | 'denied'
  | 'unavailable'
  | 'no_speech'
  | 'failed'
  | 'cancelled';

/** What an error from the recognizer means for the user; `null` for one the app caused itself (a cancel). */
export function voiceStatusForError(code: ExpoSpeechRecognitionErrorCode | string): VoiceStatus | null {
  switch (code) {
    case 'aborted':
      return null;
    case 'not-allowed':
      return 'denied';
    case 'service-not-allowed':
    case 'language-not-supported':
      return 'unavailable';
    case 'no-speech':
    case 'speech-timeout':
      return 'no_speech';
    default:
      return 'failed';
  }
}

export interface VoiceInput {
  readonly status: VoiceStatus;
  /** Words heard so far, while listening. */
  readonly interim: string;
  readonly errorCode?: string;
  /** False when the system will not ask again, so the user has to allow access in Settings. */
  readonly canAskAgain: boolean;
  start(language: VoiceLanguage): Promise<void>;
  /** Stops listening and keeps what was heard. */
  stop(): void;
  /** Stops listening and drops what was heard. */
  cancel(): void;
  /** Clears a finished state (denied, no speech…) back to idle. */
  dismiss(): void;
}

interface Session {
  active: boolean;
  /** The recognizer said it started; an 'end' before that belongs to an earlier, cancelled session. */
  started: boolean;
  cancelled: boolean;
  failed: boolean;
  final: string;
  interim: string;
}

const idleSession = (): Session => ({ active: false, started: false, cancelled: false, failed: false, final: '', interim: '' });

function recognitionAvailable(): boolean {
  try {
    return ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch {
    return false;
  }
}

/**
 * @param onTranscript Called once with the final text when the user stops
 *   speaking (or taps Stop). Not called after Cancel or an error.
 */
export function useVoiceInput(onTranscript: (text: string) => void): VoiceInput {
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [interim, setInterim] = useState('');
  const [errorCode, setErrorCode] = useState<string>();
  const [canAskAgain, setCanAskAgain] = useState(true);
  const session = useRef<Session>(idleSession());
  const deliver = useRef(onTranscript);

  useEffect(() => {
    deliver.current = onTranscript;
  }, [onTranscript]);

  useEffect(
    () => () => {
      if (session.current.active) ExpoSpeechRecognitionModule.abort();
    },
    [],
  );

  useSpeechRecognitionEvent('start', () => {
    const s = session.current;
    if (!s.active || s.cancelled) return;
    s.started = true;
    setStatus('listening');
  });

  useSpeechRecognitionEvent('result', (event) => {
    const s = session.current;
    if (!s.active || s.cancelled) return;
    const text = event.results[0]?.transcript ?? '';
    if (event.isFinal) s.final = text;
    else s.interim = text;
    setInterim(text);
  });

  useSpeechRecognitionEvent('error', (event) => {
    const s = session.current;
    if (!s.active || s.cancelled) return;
    const next = voiceStatusForError(event.error);
    if (!next) return;
    s.active = false;
    s.failed = true;
    setErrorCode(event.error);
    setStatus(next);
  });

  useSpeechRecognitionEvent('end', () => {
    const s = session.current;
    if (!s.active || !s.started) return;
    s.active = false;
    // Some recognizers end without a final result after Stop: keep what was heard.
    const text = (s.final || s.interim).trim();
    setInterim('');
    if (!text) {
      setStatus('no_speech');
      return;
    }
    setStatus('idle');
    deliver.current(text);
  });

  const start = async (language: VoiceLanguage) => {
    if (session.current.active) return;
    setErrorCode(undefined);
    setInterim('');
    if (!recognitionAvailable()) {
      setStatus('unavailable');
      return;
    }
    const s: Session = { ...idleSession(), active: true };
    session.current = s;
    setStatus('requesting');
    try {
      if (Platform.OS !== 'web') {
        // Asks for the microphone and, on iOS, speech recognition. In a browser the browser asks when listening starts.
        const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
        if (!permission.granted) {
          s.active = false;
          setCanAskAgain(permission.canAskAgain);
          setStatus('denied');
          return;
        }
      }
      if (s.cancelled) {
        s.active = false;
        return;
      }
      ExpoSpeechRecognitionModule.start({
        lang: VOICE_LOCALES[language],
        interimResults: true,
        continuous: false,
        maxAlternatives: 1,
      });
    } catch {
      s.active = false;
      setErrorCode('start');
      setStatus('failed');
    }
  };

  const stop = () => {
    if (!session.current.active) return;
    setStatus('transcribing');
    ExpoSpeechRecognitionModule.stop();
  };

  const cancel = () => {
    const s = session.current;
    if (!s.active) return;
    s.cancelled = true;
    s.active = false;
    setInterim('');
    setStatus('cancelled');
    ExpoSpeechRecognitionModule.abort();
  };

  const dismiss = () => {
    if (!session.current.active) setStatus('idle');
  };

  return { status, interim, errorCode, canAskAgain, start, stop, cancel, dismiss };
}
