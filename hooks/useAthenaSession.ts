import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';
import type { ChatMessage } from '../types';
import type { FatigueZone } from '../utils/fatigueScore';
import { getSavedDataClearedAt } from './useFatigueState';

/**
 * Tab-scoped recovery snapshot of the active conversation.
 *
 * iOS Safari can discard a backgrounded tab (for example a 10–15 minute screen
 * lock while cooking from an open recipe) and reload it when the person comes
 * back. `sessionStorage` survives that reload but belongs to this one tab: it
 * is never shared with other tabs and disappears when the tab is closed. It is
 * wiped on reset, Clear Saved Browser Data and cross-tab clears.
 * See docs/athena-architecture.md ("Tab-scoped recovery").
 */
export const ATHENA_SESSION_RECOVERY_KEY = 'fit-for-cancer-athena-session';
const RECOVERY_VERSION = 1;
const MAX_RECOVERED_MESSAGES = 80;
const MAX_RECOVERY_BYTES = 250_000;

export interface AthenaRetryRequest {
  /** The user turn this reply answers (also the check-in idempotency key). */
  userTurnId: string;
  /** Exact user content sent to the server (a held request merged with its score reply). */
  requestContent: string;
  /** The text used for swap exclusions and catalogue intent. */
  intentText: string;
  suppressRecommendations?: boolean;
}

export interface AthenaTurnMessage extends ChatMessage {
  id: string;
  /** Fatigue score and band this reply was generated with. */
  turnFatigueScore?: number | null;
  turnFatigueZone?: FatigueZone | null;
  /** Athena's own "how tired are you?" prompt that holds a catalogue request. */
  requiresFatiguePrompt?: boolean;
  /** App-generated notes (check-in prompt, acknowledgements). Never sent to the server. */
  localOnly?: boolean;
  isStreaming?: boolean;
  isInterrupted?: boolean;
  retryRequest?: AthenaRetryRequest;
}

export interface PendingAthenaRequest {
  /** ID of the user message that asked for food or movement. */
  turnId: string;
  originalPrompt: string;
  /** Unique Energy Bank write key so retrying a previously resolved held turn never gets swallowed. */
  checkInKey?: string;
}

export interface AthenaRequestHandle {
  generation: number;
  signal: AbortSignal;
}

export interface AthenaSessionState {
  messages: AthenaTurnMessage[];
  setMessages: React.Dispatch<React.SetStateAction<AthenaTurnMessage[]>>;
  input: string;
  setInput: React.Dispatch<React.SetStateAction<string>>;
  isLoading: boolean;
  setIsLoading: React.Dispatch<React.SetStateAction<boolean>>;
  hasStartedConversation: boolean;
  setHasStartedConversation: React.Dispatch<React.SetStateAction<boolean>>;
  pendingRequest: PendingAthenaRequest | null;
  setPendingRequest: React.Dispatch<React.SetStateAction<PendingAthenaRequest | null>>;
  /** True when this tab restored a conversation after an OS reload. */
  wasRecovered: boolean;
  getGeneration: () => number;
  isCurrentGeneration: (generation: number) => boolean;
  /** Starts a request: cancels any earlier stream and returns its token and signal. */
  beginRequest: () => AthenaRequestHandle;
  finishRequest: (generation: number) => void;
  /** Aborts the in-flight stream, if any. Returns true when one was cancelled. */
  abortActiveRequest: () => boolean;
  /** Returns true the first time a check-in key is seen; false for retries/duplicates. */
  claimCheckInKey: (key: string) => boolean;
  nextId: (prefix: string) => string;
  reset: () => void;
}

export interface RecoverySnapshot {
  version: number;
  /** When this snapshot was written; a later saved-data clear invalidates it. */
  savedAt?: number;
  messages: AthenaTurnMessage[];
  input: string;
  pendingRequest: PendingAthenaRequest | null;
  hasStartedConversation: boolean;
  recordedCheckInKeys: string[];
}

const canUseSessionStorage = () => {
  try {
    return typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined';
  } catch {
    return false;
  }
};

export const clearAthenaSessionRecovery = (): void => {
  if (!canUseSessionStorage()) return;
  try {
    window.sessionStorage.removeItem(ATHENA_SESSION_RECOVERY_KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
};

const isRecoveredMessage = (value: unknown): value is AthenaTurnMessage => {
  if (!value || typeof value !== 'object') return false;
  const message = value as Record<string, unknown>;
  return (
    typeof message.id === 'string' &&
    (message.role === 'user' || message.role === 'model') &&
    typeof message.content === 'string'
  );
};

const INTERRUPTED_BY_RELOAD =
  'The reply was interrupted when this page reloaded. Your message is safe — tap Retry when you are ready.';

/**
 * A half-streamed reply is never saved as an answer. If it carries the request
 * it was answering, it is saved as an interrupted turn with that request, so a
 * reload restores a working Retry (for example a held request resolved by a
 * score tap, whose user turn is not the last message).
 */
const toRecoverableMessages = (messages: readonly AthenaTurnMessage[]): AthenaTurnMessage[] =>
  messages.flatMap((message) => {
    if (!message.isStreaming) return [message];
    if (!message.retryRequest) return [];
    return [
      {
        ...message,
        content: INTERRUPTED_BY_RELOAD,
        isStreaming: false,
        isInterrupted: true,
        recommendations: undefined,
      },
    ];
  });

/**
 * Keeps the last messages within the cap, but never trims away a held request
 * or the messages sent after it: their restrictions ("no dairy") must still
 * travel with the request when it resolves after a reload.
 */
export const trimForRecovery = (
  messages: AthenaTurnMessage[],
  pendingRequest: PendingAthenaRequest | null,
): AthenaTurnMessage[] => {
  const start = Math.max(0, messages.length - MAX_RECOVERED_MESSAGES);
  const heldIndex = pendingRequest ? messages.findIndex((message) => message.id === pendingRequest.turnId) : -1;
  return messages.slice(heldIndex >= 0 ? Math.min(start, heldIndex) : start);
};

const loadRecoverySnapshot = (): RecoverySnapshot | null => {
  if (!canUseSessionStorage()) return null;
  try {
    const raw = window.sessionStorage.getItem(ATHENA_SESSION_RECOVERY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RecoverySnapshot>;
    // A clear in another tab while this one was discarded must still win.
    const clearedAt = getSavedDataClearedAt();
    if (
      parsed?.version !== RECOVERY_VERSION ||
      !Array.isArray(parsed.messages) ||
      (clearedAt > 0 && !(typeof parsed.savedAt === 'number' && parsed.savedAt > clearedAt))
    ) {
      clearAthenaSessionRecovery();
      return null;
    }
    const messages: AthenaTurnMessage[] = parsed.messages
      .filter(isRecoveredMessage)
      .map((message) => ({ ...message, isStreaming: false }));

    // A reply that was still streaming when the OS discarded the tab has no
    // saved answer. Offer an explicit Retry instead of silently dropping it.
    const last = messages[messages.length - 1];
    const pending: PendingAthenaRequest | null =
      parsed.pendingRequest &&
      typeof parsed.pendingRequest.turnId === 'string' &&
      typeof parsed.pendingRequest.originalPrompt === 'string'
        ? {
            turnId: parsed.pendingRequest.turnId,
            originalPrompt: parsed.pendingRequest.originalPrompt,
            ...(typeof parsed.pendingRequest.checkInKey === 'string'
              ? { checkInKey: parsed.pendingRequest.checkInKey }
              : {}),
          }
        : null;
    if (last?.role === 'user' && last.id !== pending?.turnId) {
      messages.push({
        id: `${last.id}-recovered`,
        role: 'model',
        content: INTERRUPTED_BY_RELOAD,
        isInterrupted: true,
        retryRequest: { userTurnId: last.id, requestContent: last.content, intentText: last.content },
      });
    }

    return {
      version: RECOVERY_VERSION,
      messages,
      input: typeof parsed.input === 'string' ? parsed.input : '',
      pendingRequest: pending,
      hasStartedConversation: Boolean(parsed.hasStartedConversation) || messages.length > 0,
      recordedCheckInKeys: Array.isArray(parsed.recordedCheckInKeys)
        ? parsed.recordedCheckInKeys.filter((key): key is string => typeof key === 'string')
        : [],
    };
  } catch {
    clearAthenaSessionRecovery();
    return null;
  }
};

const dropRecoverySnapshot = (): void => {
  try {
    window.sessionStorage.removeItem(ATHENA_SESSION_RECOVERY_KEY);
  } catch {
    // Nothing more can be done; memory-only behaviour stays in place.
  }
};

/**
 * Saves the snapshot, or removes the previous one when this one cannot be
 * saved (too large, quota, privacy mode). An older snapshot must never stay
 * behind: it could restore a held request without a restriction added since.
 */
export const saveRecoverySnapshot = (snapshot: RecoverySnapshot): void => {
  if (!canUseSessionStorage()) return;
  const isEmpty = snapshot.messages.length === 0 && !snapshot.input && !snapshot.pendingRequest;
  if (isEmpty) {
    dropRecoverySnapshot();
    return;
  }
  try {
    const serialised = JSON.stringify(snapshot);
    if (serialised.length > MAX_RECOVERY_BYTES) {
      dropRecoverySnapshot();
      return;
    }
    window.sessionStorage.setItem(ATHENA_SESSION_RECOVERY_KEY, serialised);
  } catch {
    dropRecoverySnapshot();
  }
};

let idCounter = 0;

export const useAthenaSession = (): AthenaSessionState => {
  const [recovered] = useState(loadRecoverySnapshot);
  const [messages, setMessages] = useState<AthenaTurnMessage[]>(() => recovered?.messages ?? []);
  const [input, setInput] = useState(() => recovered?.input ?? '');
  const [isLoading, setIsLoading] = useState(false);
  const [hasStartedConversation, setHasStartedConversation] = useState(
    () => recovered?.hasStartedConversation ?? false,
  );
  const [pendingRequest, setPendingRequest] = useState<PendingAthenaRequest | null>(
    () => recovered?.pendingRequest ?? null,
  );
  const [wasRecovered, setWasRecovered] = useState(() => Boolean(recovered && recovered.messages.length > 0));
  const generationRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);
  const activeGenerationRef = useRef<number | null>(null);
  const recordedCheckInKeysRef = useRef<Set<string>>(new Set(recovered?.recordedCheckInKeys ?? []));
  // Set by reset so the snapshot effect does not re-save the state it is clearing.
  const suppressNextSaveRef = useRef(false);

  const getGeneration = useCallback(() => generationRef.current, []);
  const isCurrentGeneration = useCallback((generation: number) => generationRef.current === generation, []);

  const abortActiveRequest = useCallback(() => {
    const controller = controllerRef.current;
    const wasActive = Boolean(controller && activeGenerationRef.current !== null);
    controllerRef.current = null;
    activeGenerationRef.current = null;
    // Increment first so any chunk the reader already holds is ignored.
    generationRef.current += 1;
    controller?.abort();
    if (wasActive) setIsLoading(false);
    return wasActive;
  }, []);

  const beginRequest = useCallback((): AthenaRequestHandle => {
    if (controllerRef.current) {
      controllerRef.current.abort();
      generationRef.current += 1;
    }
    const controller = new AbortController();
    controllerRef.current = controller;
    activeGenerationRef.current = generationRef.current;
    return { generation: generationRef.current, signal: controller.signal };
  }, []);

  const finishRequest = useCallback((generation: number) => {
    if (activeGenerationRef.current === generation) {
      activeGenerationRef.current = null;
      controllerRef.current = null;
    }
  }, []);

  const claimCheckInKey = useCallback((key: string) => {
    if (recordedCheckInKeysRef.current.has(key)) return false;
    recordedCheckInKeysRef.current.add(key);
    return true;
  }, []);

  const nextId = useCallback((prefix: string) => {
    idCounter += 1;
    return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
  }, []);

  const reset = useCallback(() => {
    // Cancel the network stream and invalidate anything still in flight, so a
    // late reply cannot repopulate a conversation the person cleared.
    abortActiveRequest();
    recordedCheckInKeysRef.current.clear();
    suppressNextSaveRef.current = true;
    clearAthenaSessionRecovery();
    setMessages([]);
    setInput('');
    setIsLoading(false);
    setHasStartedConversation(false);
    setPendingRequest(null);
    setWasRecovered(false);
  }, [abortActiveRequest]);

  useEffect(() => {
    if (suppressNextSaveRef.current) {
      suppressNextSaveRef.current = false;
      clearAthenaSessionRecovery();
      return;
    }
    saveRecoverySnapshot({
      version: RECOVERY_VERSION,
      savedAt: Date.now(),
      messages: trimForRecovery(toRecoverableMessages(messages), pendingRequest),
      input,
      pendingRequest,
      hasStartedConversation,
      recordedCheckInKeys: [...recordedCheckInKeysRef.current],
    });
  }, [messages, input, pendingRequest, hasStartedConversation]);

  // Abort any open stream if the app itself unmounts.
  useEffect(() => () => controllerRef.current?.abort(), []);

  return {
    messages,
    setMessages,
    input,
    setInput,
    isLoading,
    setIsLoading,
    hasStartedConversation,
    setHasStartedConversation,
    pendingRequest,
    setPendingRequest,
    wasRecovered,
    getGeneration,
    isCurrentGeneration,
    beginRequest,
    finishRequest,
    abortActiveRequest,
    claimCheckInKey,
    nextId,
    reset,
  };
};
