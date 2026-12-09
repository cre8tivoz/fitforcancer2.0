import { useCallback, useEffect, useRef, useState } from 'react';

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

export function UseSpeech(onResult: (transcript: string) => void): UseSpeechReturn {
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  // False after a cancel, so a late result cannot refill a draft that was just cleared.
  const acceptResultsRef = useRef(false);
  // Callers usually pass a new function each render. Keep the latest one in a
  // ref so the recogniser is created once and is not stopped by a re-render.
  const onResultRef = useRef(onResult);
  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  useEffect(() => {
    const SpeechRecognitionApi = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognitionApi) {
      setIsSupported(false);
      return;
    }

    const recognition = new SpeechRecognitionApi();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-AU';

    recognition.onresult = (event) => {
      if (!acceptResultsRef.current) return;
      const transcript = Array.from(event.results)
        .slice(event.resultIndex)
        .map((result) => result[0]?.transcript ?? '')
        .join(' ')
        .trim();
      if (transcript) onResultRef.current(transcript);
    };

    recognition.onerror = (event) => {
      setError(speechErrorMessage(event.error));
      setIsListening(false);
    };
    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;
    setIsSupported(true);

    return () => {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.stop();
      recognitionRef.current = null;
    };
  }, []);

  const startListening = useCallback(() => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    setError(null);
    try {
      acceptResultsRef.current = true;
      recognition.start();
      setIsListening(true);
    } catch {
      // start() throws if a session is already running; reset rather than get stuck.
      acceptResultsRef.current = false;
      setIsListening(false);
    }
  }, []);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setIsListening(false);
  }, []);

  const cancelListening = useCallback(() => {
    acceptResultsRef.current = false;
    const recognition = recognitionRef.current;
    if (recognition) {
      if (recognition.abort) recognition.abort();
      else recognition.stop();
    }
    setIsListening(false);
    setError(null);
  }, []);

  const toggleListening = useCallback(() => {
    if (isListening) stopListening();
    else startListening();
  }, [isListening, startListening, stopListening]);

  return { isListening, isSupported, error, startListening, stopListening, cancelListening, toggleListening };
}
