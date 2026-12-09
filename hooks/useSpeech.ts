import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Voice input is turned off until it works reliably on iPhone and iPad.
 * See GitHub issue #123 and docs/voice-input.md before switching it back on:
 * the microphone must also be allowed in vercel.json.
 */
export const VOICE_INPUT_ENABLED = false;

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly 0: {
    readonly transcript: string;
  };
}

interface SpeechRecognitionEventLike extends Event {
  readonly resultIndex: number;
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike extends Event {
  readonly error?: string;
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

interface SpeechRecognitionConstructor {
  new (): BrowserSpeechRecognition;
}

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

export interface UseSpeechReturn {
  isListening: boolean;
  isSupported: boolean;
  /** A plain-language message when dictation could not start or stopped with an error. */
  error: string | null;
  /** Words heard so far in the current session, before they are final. */
  interimTranscript: string;
  startListening: () => void;
  stopListening: () => void;
  /** Stops at once and throws away any result still on its way (used when data is cleared). */
  cancelListening: () => void;
  toggleListening: () => void;
}

/** Turns Web Speech error codes into words a patient can act on. */
export const speechErrorMessage = (code: string | undefined): string | null => {
  switch (code) {
    case 'aborted':
    case 'no-speech':
      return null;
    case 'service-not-allowed':
      return 'Voice input is turned off in this browser or device. On iPhone or iPad, check that Dictation is on in Settings, then try again.';
    case 'not-allowed':
      return 'Voice input needs microphone access. Allow the microphone for this site in your browser settings, then try again.';
    case 'audio-capture':
      return 'No microphone was found. Check that one is connected, then try again.';
    case 'network':
      return 'Voice input needs an internet connection in this browser. Please type your message instead.';
    default:
      return 'Voice input stopped unexpectedly. Please try again or type your message.';
  }
};

/** Longest a single dictation may run before it is stopped for the user. */
export const MAX_SESSION_MS = 20_000;
/** How long to wait for the browser to confirm a stop before resetting anyway. */
export const STOP_GRACE_MS = 1_500;

export function UseSpeech(onResult: (transcript: string) => void): UseSpeechReturn {
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [interimTranscript, setInterimTranscript] = useState('');
  // Each tap gets a fresh recogniser. Some browsers (notably Safari on iPhone
  // and iPad) stop delivering results when one recogniser is started a second
  // time. Events from any recogniser other than the current one are ignored.
  const sessionRef = useRef<BrowserSpeechRecognition | null>(null);
  const listeningRef = useRef(false);
  // Words heard but not yet marked final. Safari can end a session without a
  // final result, so these are kept and used when the session ends.
  const pendingRef = useRef('');
  const timerRef = useRef<number | null>(null);
  // Callers usually pass a new function each render; keep the latest one.
  const onResultRef = useRef(onResult);
  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const detach = (recognition: BrowserSpeechRecognition) => {
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
  };

  const halt = (recognition: BrowserSpeechRecognition) => {
    try {
      if (recognition.abort) recognition.abort();
      else recognition.stop();
    } catch {
      // Already stopped.
    }
  };

  /** Ends the current session, keeping any words heard so far. */
  const finish = useCallback(
    (recognition: BrowserSpeechRecognition) => {
      if (sessionRef.current !== recognition) return;
      clearTimer();
      sessionRef.current = null;
      detach(recognition);
      const pending = pendingRef.current.trim();
      pendingRef.current = '';
      setInterimTranscript('');
      if (pending) onResultRef.current(pending);
      listeningRef.current = false;
      setIsListening(false);
    },
    [clearTimer],
  );

  /** Ends the current session at once and throws away anything not yet delivered. */
  const cancelListening = useCallback(() => {
    clearTimer();
    const recognition = sessionRef.current;
    sessionRef.current = null;
    pendingRef.current = '';
    setInterimTranscript('');
    if (recognition) {
      detach(recognition);
      halt(recognition);
    }
    listeningRef.current = false;
    setIsListening(false);
    setError(null);
  }, [clearTimer]);

  useEffect(() => {
    setIsSupported(Boolean(window.SpeechRecognition || window.webkitSpeechRecognition));
    return () => {
      clearTimer();
      const recognition = sessionRef.current;
      sessionRef.current = null;
      if (recognition) {
        detach(recognition);
        halt(recognition);
      }
    };
  }, [clearTimer]);

  const startListening = useCallback(() => {
    const SpeechRecognitionApi = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognitionApi) return;
    // Close a session that is still finishing, keeping any words it already heard.
    const previous = sessionRef.current;
    if (previous) {
      halt(previous);
      finish(previous);
    }
    setError(null);

    const recognition = new SpeechRecognitionApi();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-AU';

    recognition.onresult = (event) => {
      if (sessionRef.current !== recognition) return;
      // Final words: only entries that changed in this event, so none are sent twice.
      let finalText = '';
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result?.isFinal) finalText += ` ${result[0]?.transcript ?? ''}`;
      }
      // Half-heard words: rebuilt from the whole list, because unchanged entries sit before resultIndex.
      let interimText = '';
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result && !result.isFinal) interimText += ` ${result[0]?.transcript ?? ''}`;
      }
      pendingRef.current = interimText.trim();
      setInterimTranscript(pendingRef.current);
      finalText = finalText.trim();
      if (finalText) onResultRef.current(finalText);
    };
    recognition.onerror = (event) => {
      if (sessionRef.current !== recognition) return;
      setError(speechErrorMessage(event.error));
      finish(recognition);
    };
    recognition.onend = () => finish(recognition);

    sessionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      sessionRef.current = null;
      detach(recognition);
      listeningRef.current = false;
      setIsListening(false);
      return;
    }
    listeningRef.current = true;
    setIsListening(true);
    // Some browsers never report that a session ended; stop it for the user.
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      halt(recognition);
      finish(recognition);
    }, MAX_SESSION_MS);
  }, [clearTimer, finish]);

  const stopListening = useCallback(() => {
    const recognition = sessionRef.current;
    listeningRef.current = false;
    setIsListening(false);
    if (!recognition) return;
    try {
      recognition.stop();
    } catch {
      // Already stopped.
    }
    // Wait briefly for the last words, then reset even if the browser stays quiet.
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      // The browser never confirmed the stop: shut the microphone off for sure.
      halt(recognition);
      finish(recognition);
    }, STOP_GRACE_MS);
  }, [clearTimer, finish]);

  const toggleListening = useCallback(() => {
    if (listeningRef.current) stopListening();
    else startListening();
  }, [startListening, stopListening]);

  return { isListening, isSupported, error, interimTranscript, startListening, stopListening, cancelListening, toggleListening };
}
