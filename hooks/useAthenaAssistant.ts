import { useCallback } from 'react';
import type React from 'react';
import type { CancerTypeOption, ChatContext, ChatMessage } from '../types';
import { nextPostClearTimestamp, type FatigueState } from './useFatigueState';
import type { AthenaRetryRequest, AthenaSessionState, AthenaTurnMessage, PendingAthenaRequest } from './useAthenaSession';
import { getGeminiStreamingResponsePayload, isAthenaStreamAbort } from '../services/geminiService';
import { getFatigueZone } from '../utils/fatigueScore';
import { describeFatigueScoreAge, dismissCancerTypePrompt, isFatigueScoreFresh } from '../utils/patientContextStorage';
import { trackAthenaMessageSent } from '../utils/analytics';
import { detectCancerTypeFromText } from '../utils/cancerType';
import {
  extractCurrentFatigueScore,
  getSwapExclusions,
  isCatalogueRequest,
  isSafetyConcern,
  isTopicPivotToPlainChat,
  isUnusableScoreAnswer,
} from '../utils/athenaTurnIntent';
import { ATHENA_MAX_HISTORY_MESSAGES, ATHENA_MAX_MESSAGE_CHARS, ATHENA_MAX_TOTAL_CHARS } from '../utils/athenaLimits';
import { deriveRecipeConstraints } from '../utils/athenaRecommendations';


export const INTERRUPTED_REPLY_TEXT =
  'The reply was interrupted before Athena finished. Your message is safe — tap Retry when you are ready.';

export const JUST_A_CHAT_GREETING =
  "Tell me what's going on. Do you want to chat about your treatment, or just have a vent about something?";

const bandWord = (score: number) => getFatigueZone(score).split(' ')[1] ?? '';

/**
 * Builds the bounded server request from the visible transcript: app-only
 * notes and interrupted placeholders are dropped, and neighbouring same-role
 * turns are merged so the provider always sees alternating roles.
 */
/**
 * A held request carries every user message sent while it waited ("No
 * dairy, I am allergic to milk"), so those restrictions reach the server
 * when it finally resolves. History for the server stops before the held
 * turn, so they would otherwise be lost.
 */
export const heldRequestContent = (
  held: PendingAthenaRequest,
  transcript: readonly AthenaTurnMessage[],
  finalReply?: string,
): string => {
  const heldIndex = transcript.findIndex((message) => message.id === held.turnId);
  const intervening =
    heldIndex < 0
      ? []
      : transcript
          .slice(heldIndex + 1)
          .filter((message) => message.role === 'user' && !message.localOnly && message.content.trim())
          .map((message) => message.content);
  return [held.originalPrompt, ...intervening, ...(finalReply ? [finalReply] : [])].join('\n\n');
};

const SHORTENED_REPLY_TEXT = '(Earlier reply shortened to save space.)';
const CLIPPED_GAP = '\n\n(…)\n\n';
const RESTRICTION_REMINDER_RESERVE = 400;

/** Keeps the start (often the original ask) and the end of an over-long turn. */
const clipKeepingEnds = (content: string, max: number): string => {
  if (content.length <= max) return content;
  const head = Math.floor((max - CLIPPED_GAP.length) / 2);
  return `${content.slice(0, head)}${CLIPPED_GAP}${content.slice(-(max - CLIPPED_GAP.length - head))}`;
};

// Words the server's restriction reader recognises for each allergen.
const ALLERGEN_WORDS: Record<string, string> = {
  peanut: 'peanuts',
  tree_nut: 'tree nuts',
  milk: 'milk',
  egg: 'eggs',
  fish: 'fish',
  shellfish: 'shellfish',
  wheat: 'gluten',
  sesame: 'sesame',
  soy: 'soy',
};

/** Restates restrictions found in all of the person's messages but missing from the trimmed request. */
const restrictionReminder = (
  allUserTurns: readonly ChatMessage[],
  bounded: readonly ChatMessage[],
): string | null => {
  const full = deriveRecipeConstraints(allUserTurns);
  const kept = deriveRecipeConstraints(bounded);
  const keptAllergens = new Set(kept.excludedAllergens ?? []);
  const sentences = (full.excludedAllergens ?? [])
    .filter((allergen) => !keptAllergens.has(allergen) && ALLERGEN_WORDS[allergen])
    .map((allergen) => `I am allergic to ${ALLERGEN_WORDS[allergen]}.`);
  if (full.vegan && !kept.vegan) sentences.push('I am vegan.');
  if (full.vegetarian && !kept.vegetarian) sentences.push('I am vegetarian.');
  return sentences.length ? `(Reminder from earlier in this chat: ${sentences.join(' ')})` : null;
};

export const buildRequestHistory = (
  messages: readonly AthenaTurnMessage[],
  finalUserContent: string,
): ChatMessage[] => {
  const turns: ChatMessage[] = [];
  const push = (message: ChatMessage) => {
    const previous = turns[turns.length - 1];
    if (previous && previous.role === message.role) {
      turns[turns.length - 1] = {
        role: previous.role,
        content: `${previous.content}\n\n${message.content}`,
        ...(previous.recommendations || message.recommendations
          ? { recommendations: [...(previous.recommendations ?? []), ...(message.recommendations ?? [])] }
          : {}),
      };
      return;
    }
    turns.push(message);
  };

  for (const message of messages) {
    if (message.localOnly || message.isInterrupted || message.isStreaming || !message.content.trim()) continue;
    push({
      role: message.role,
      content: message.content,
      ...(message.recommendations?.length ? { recommendations: message.recommendations } : {}),
    });
  }
  push({ role: 'user', content: finalUserContent });

  // Stay inside the server's limits: the newest 32 turns, no single message
  // over the per-message cap (merged turns can grow past it), Athena's oldest
  // replies shortened first, then the oldest turns dropped until it fits.
  // Room is kept for a food-restriction reminder (see below).
  const budget = ATHENA_MAX_TOTAL_CHARS - RESTRICTION_REMINDER_RESERVE;
  const bounded = (turns.length > ATHENA_MAX_HISTORY_MESSAGES ? turns.slice(-ATHENA_MAX_HISTORY_MESSAGES) : turns).map(
    (turn) => ({ ...turn, content: clipKeepingEnds(turn.content, ATHENA_MAX_MESSAGE_CHARS) }),
  );
  let totalChars = bounded.reduce((sum, turn) => sum + turn.content.length, 0);
  for (let index = 0; index < bounded.length - 1 && totalChars > budget; index += 1) {
    const turn = bounded[index];
    if (turn.role !== 'model' || turn.content.length <= SHORTENED_REPLY_TEXT.length) continue;
    totalChars -= turn.content.length - SHORTENED_REPLY_TEXT.length;
    bounded[index] = { ...turn, content: SHORTENED_REPLY_TEXT };
  }
  while (bounded.length > 1 && totalChars > budget) {
    totalChars -= bounded.shift()!.content.length;
  }
  // The provider expects the conversation to open with the person.
  while (bounded.length > 1 && bounded[0].role !== 'user') bounded.shift();

  // The server reads food restrictions ("no dairy") only from the person's
  // words it receives. If trimming cut any out, restate them at the start so
  // the recipe filter still applies them.
  const reminder = restrictionReminder([...turns.filter((turn) => turn.role === 'user')], bounded);
  if (reminder) {
    const first = bounded[0];
    bounded[0] = {
      ...first,
      content: `${reminder}\n\n${clipKeepingEnds(first.content, ATHENA_MAX_MESSAGE_CHARS - reminder.length - 2)}`,
    };
  }
  return bounded;
};

const clearFatiguePrompts = (messages: AthenaTurnMessage[]) =>
  messages.map((message) => (message.requiresFatiguePrompt ? { ...message, requiresFatiguePrompt: false } : message));

export interface SelectScoreOptions {
  /** Record the score but leave a held catalogue request unsent (used offline). */
  holdPendingRequest?: boolean;
}

export interface UseAthenaAssistantOptions {
  session: AthenaSessionState;
  fatigueState: FatigueState;
  setFatigueState: React.Dispatch<React.SetStateAction<FatigueState>>;
  /** The single Energy Bank write path (useFatigueState + saveDailyCheckIn). */
  recordFatigueCheckIn: (score: number) => void;
}

export interface AthenaAssistantController {
  isScoreFresh: boolean;
  staleLabel: string | null;
  sendMessage: (overrideText?: string) => void;
  startJustAChat: () => void;
  selectScore: (score: number, options?: SelectScoreOptions) => void;
  confirmStaleScore: (options?: SelectScoreOptions) => void;
  skipCheckIn: () => void;
  retryTurn: (messageId: string) => void;
  canRetry: (messageId: string) => boolean;
}

export const useAthenaAssistant = ({
  session,
  fatigueState,
  setFatigueState,
  recordFatigueCheckIn,
}: UseAthenaAssistantOptions): AthenaAssistantController => {
  const {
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
    isCurrentGeneration,
    beginRequest,
    finishRequest,
    abortActiveRequest,
    claimCheckInKey,
    nextId,
  } = session;

  const isScoreFresh = fatigueState.score !== null && isFatigueScoreFresh(fatigueState.recordedAt);
  /**
   * Freshness re-checked at the moment of an action, not at the last render:
   * a draft started at 23:50 and sent at 00:10 must not carry yesterday's score.
   */
  const freshScoreNow = (): number | null =>
    fatigueState.score !== null && isFatigueScoreFresh(fatigueState.recordedAt) ? fatigueState.score : null;
  const staleLabel =
    fatigueState.score !== null && !isScoreFresh
      ? describeFatigueScoreAge(fatigueState.score, fatigueState.recordedAt)
      : null;

  /** Writes at most once per key, so retries and stream recoveries never double-record. */
  const recordCheckInOnce = useCallback(
    (key: string, score: number) => {
      if (!claimCheckInKey(key)) return;
      recordFatigueCheckIn(score);
    },
    [claimCheckInKey, recordFatigueCheckIn],
  );

  const streamReply = useCallback(
    async ({
      baseMessages,
      appendUserMessage,
      retryRequest,
      turnScore,
      cancerType,
      insertAt,
    }: {
      baseMessages: AthenaTurnMessage[];
      appendUserMessage?: AthenaTurnMessage;
      /** Where the reply goes in the transcript; a retry keeps the original position. Default: the end. */
      insertAt?: number;
      retryRequest: AthenaRetryRequest;
      turnScore: number | null;
      cancerType: CancerTypeOption | undefined;
    }) => {
      const { generation, signal } = beginRequest();
      const placeholderId = nextId('model');
      const turnZone = turnScore === null ? null : getFatigueZone(turnScore);
      const transcriptBefore = appendUserMessage ? [...baseMessages, appendUserMessage] : baseMessages;
      // History for the server stops before the user turn being answered.
      const answeredIndex = transcriptBefore.findIndex((message) => message.id === retryRequest.userTurnId);
      const historyBase = answeredIndex >= 0 ? transcriptBefore.slice(0, answeredIndex) : transcriptBefore;
      const history = buildRequestHistory(historyBase, retryRequest.requestContent);
      const exclusions = retryRequest.suppressRecommendations
        ? { excludedMovementIds: [], excludedRecipeIds: [] }
        : getSwapExclusions(retryRequest.intentText, historyBase);

      const placeholder: AthenaTurnMessage = {
        id: placeholderId,
        role: 'model',
        content: '',
        isStreaming: true,
        turnFatigueScore: turnScore,
        turnFatigueZone: turnZone,
        retryRequest,
      };
      const position = insertAt === undefined ? transcriptBefore.length : Math.min(insertAt, transcriptBefore.length);
      setMessages([...transcriptBefore.slice(0, position), placeholder, ...transcriptBefore.slice(position)]);
      setIsLoading(true);
      trackAthenaMessageSent();

      const context: ChatContext = {
        fatigueScore: turnScore,
        fatigueZone: turnZone,
        isMyelomaPatient: cancerType === 'blood_myeloma',
        cancerType,
        ...(exclusions.excludedMovementIds.length ? { excludedMovementIds: exclusions.excludedMovementIds } : {}),
        ...(exclusions.excludedRecipeIds.length ? { excludedRecipeIds: exclusions.excludedRecipeIds } : {}),
      };

      const updatePlaceholder = (update: (message: AthenaTurnMessage) => AthenaTurnMessage) => {
        if (!isCurrentGeneration(generation)) return;
        setMessages((current) =>
          current.map((message) => (message.id === placeholderId ? update(message) : message)),
        );
      };

      try {
        const result = await getGeminiStreamingResponsePayload(
          history,
          context,
          (text) => updatePlaceholder((message) => ({ ...message, content: text })),
          signal,
        );
        if (signal.aborted || !isCurrentGeneration(generation)) return;
        updatePlaceholder((message) => ({
          ...message,
          content: result.text,
          isStreaming: false,
          // Cards attach only after a valid terminal `done`, and never to a
          // turn where the person asked to stop getting suggestions.
          ...(result.recommendations.length > 0 && !retryRequest.suppressRecommendations
            ? { recommendations: result.recommendations }
            : { recommendations: undefined }),
        }));
      } catch (error) {
        // An intentional abort (score change, reset, clear) is not a failure:
        // whoever aborted has already updated the transcript.
        if (isAthenaStreamAbort(error, signal) || !isCurrentGeneration(generation)) return;
        console.error('ATHENA chat error:', error);
        updatePlaceholder((message) => ({
          ...message,
          content: INTERRUPTED_REPLY_TEXT,
          isStreaming: false,
          isInterrupted: true,
          recommendations: undefined,
        }));
      } finally {
        if (isCurrentGeneration(generation)) setIsLoading(false);
        finishRequest(generation);
      }
    },
    [beginRequest, finishRequest, isCurrentGeneration, nextId, setIsLoading, setMessages],
  );

  const resolveCancerType = useCallback(
    (text: string) => {
      if (fatigueState.cancerType) return fatigueState.cancerType;
      const detected = detectCancerTypeFromText(text);
      if (detected) {
        setFatigueState((current) => (current.cancerType ? current : { ...current, cancerType: detected }));
        dismissCancerTypePrompt(nextPostClearTimestamp());
        return detected;
      }
      return undefined;
    },
    [fatigueState.cancerType, setFatigueState],
  );

  const startJustAChat = useCallback(() => {
    if (isLoading) return;
    setPendingRequest(null);
    setHasStartedConversation(true);
    setMessages((current) => [
      ...clearFatiguePrompts(current),
      {
        id: nextId('model'),
        role: 'model',
        localOnly: true,
        content: JUST_A_CHAT_GREETING,
      },
    ]);
  }, [isLoading, nextId, setHasStartedConversation, setMessages, setPendingRequest]);

  const sendMessage = useCallback(
    (overrideText?: string) => {
      const text = (overrideText ?? input).trim();
      // Over the server's per-message limit: keep the draft so it can be shortened.
      if (!text || isLoading || text.length > ATHENA_MAX_MESSAGE_CHARS) return;

      const userTurnId = nextId('user');
      const userMessage: AthenaTurnMessage = { id: userTurnId, role: 'user', content: text };
      const completed = messages.filter((message) => !message.isStreaming);
      const cancerType = resolveCancerType(text);
      const freshScore = freshScoreNow();

      setHasStartedConversation(true);
      setInput('');

      // A possible safety concern ("chest pain and trouble breathing") always
      // goes straight to Athena as ordinary chat: it is never held behind a
      // check-in, never parsed as a score and never answered with cards.
      if (isSafetyConcern(text)) {
        void streamReply({
          baseMessages: completed,
          appendUserMessage: userMessage,
          retryRequest: { userTurnId, requestContent: text, intentText: text, suppressRecommendations: true },
          turnScore: freshScore,
          cancerType,
        });
        return;
      }

      // --- A catalogue request is waiting for a fatigue score -------------
      if (pendingRequest) {
        if (isTopicPivotToPlainChat(text)) {
          // "Forget food, I just want to talk": drop the held request and chat.
          // An explicit score in the same message ("My fatigue is 7. Forget
          // food…") is still an intentional check-in.
          setPendingRequest(null);
          const pivotScore = extractCurrentFatigueScore(text, { awaitingScore: false });
          if (pivotScore !== null) recordCheckInOnce(`turn:${userTurnId}`, pivotScore);
          void streamReply({
            baseMessages: clearFatiguePrompts(completed),
            appendUserMessage: userMessage,
            retryRequest: { userTurnId, requestContent: text, intentText: text, suppressRecommendations: true },
            turnScore: pivotScore ?? freshScore,
            cancerType,
          });
          return;
        }

        const spokenScore = extractCurrentFatigueScore(text, { awaitingScore: true });
        if (spokenScore !== null) {
          // "About a 7, and no dairy": record 7/10 once for this turn, keep the
          // added restriction, and complete the original request.
          recordCheckInOnce(`turn:${userTurnId}`, spokenScore);
          setPendingRequest(null);
          void streamReply({
            baseMessages: clearFatiguePrompts(completed),
            appendUserMessage: userMessage,
            retryRequest: {
              userTurnId: pendingRequest.turnId,
              requestContent: heldRequestContent(pendingRequest, completed, text),
              intentText: pendingRequest.originalPrompt,
            },
            turnScore: spokenScore,
            cancerType,
          });
          return;
        }

        if (isUnusableScoreAnswer(text)) {
          // "7.5" or "11/10": ask for a whole number and keep holding the request.
          setMessages([
            ...clearFatiguePrompts(completed),
            userMessage,
            {
              id: nextId('model'),
              role: 'model',
              localOnly: true,
              requiresFatiguePrompt: true,
              content: 'Please choose a whole number from 0 to 10 (0 = no fatigue, 10 = worst fatigue). Tap a number, type it, or skip and browse.',
            },
          ]);
          return;
        }

        // Neither a score nor a pivot: answer as ordinary chat and keep holding
        // the request so a later tap can still complete it.
        void streamReply({
          baseMessages: completed,
          appendUserMessage: userMessage,
          retryRequest: { userTurnId, requestContent: text, intentText: text, suppressRecommendations: true },
          turnScore: freshScore,
          cancerType,
        });
        return;
      }

      // --- Ordinary turn ---------------------------------------------------
      let turnScore = freshScore;
      const statedScore = extractCurrentFatigueScore(text, { awaitingScore: false });
      if (statedScore !== null) {
        recordCheckInOnce(`turn:${userTurnId}`, statedScore);
        turnScore = statedScore;
      }

      if (turnScore === null && isCatalogueRequest(text, completed)) {
        // Hold the request and ask once. No network call until it resolves.
        setPendingRequest({
          turnId: userTurnId,
          originalPrompt: text,
          checkInKey: `pending:${nextId('checkin')}`,
        });
        const prompt =
          fatigueState.score !== null
            ? `${describeFatigueScoreAge(fatigueState.score, fatigueState.recordedAt)}. Would you like to keep ${fatigueState.score}/10 for today, pick a new 0–10 score, or skip and browse?`
            : 'Before I pull options from the catalogue, how is your fatigue today on a 0–10 scale (0 = no fatigue, 10 = worst fatigue)? Tap a number, reply in your message, or skip and browse.';
        setMessages([
          ...clearFatiguePrompts(completed),
          userMessage,
          { id: nextId('model'), role: 'model', localOnly: true, requiresFatiguePrompt: true, content: prompt },
        ]);
        return;
      }

      void streamReply({
        baseMessages: completed,
        appendUserMessage: userMessage,
        retryRequest: { userTurnId, requestContent: text, intentText: text },
        turnScore,
        cancerType,
      });
    },
    [
      fatigueState.recordedAt,
      fatigueState.score,
      input,
      isLoading,
      messages,
      nextId,
      pendingRequest,
      recordCheckInOnce,
      resolveCancerType,
      setHasStartedConversation,
      setInput,
      setMessages,
      setPendingRequest,
      streamReply,
    ],
  );

  const selectScore = useCallback(
    (score: number, options: SelectScoreOptions = {}) => {
      const previousScore = fatigueState.score;
      const changed = previousScore !== score || freshScoreNow() === null;
      // Re-tapping today's current score is not a new check-in.
      if (!changed && !pendingRequest) return;


      // A reply generated for the old score must not land after the change.
      const streamingMessage = messages.find((message) => message.isStreaming);
      const wasStreaming = abortActiveRequest();
      let baseMessages = messages;
      if (wasStreaming && streamingMessage) {
        baseMessages = messages.map((message) =>
          message.id === streamingMessage.id
            ? {
                ...message,
                content: `I stopped that reply because your fatigue changed to ${score}/10. Tap Retry to ask again with the new score, or send your next message.`,
                isStreaming: false,
                isInterrupted: true,
                recommendations: undefined,
              }
            : message,
        );
      }

      // Offline: save the score but keep the held request (and its prompt)
      // waiting. Tapping the score again once back online sends it. Each
      // change is its own check-in, so a correction (5, then 6) is saved too;
      // the held request's own key stays free for when it is finally sent.
      const holdRequest = Boolean(options.holdPendingRequest && pendingRequest);

      if (changed) {
        recordCheckInOnce(
          pendingRequest && !holdRequest
            ? (pendingRequest.checkInKey ?? `pending:${pendingRequest.turnId}`)
            : `tap:${nextId('checkin')}`,
          score,
        );
      }

      if (holdRequest) {
        // Any reply still streaming for the old score was stopped above.
        if (wasStreaming) setMessages(baseMessages);
        return;
      }

      if (pendingRequest) {
        const held = pendingRequest;
        setPendingRequest(null);
        setHasStartedConversation(true);
        void streamReply({
          baseMessages: clearFatiguePrompts(baseMessages),
          retryRequest: {
            userTurnId: held.turnId,
            requestContent: heldRequestContent(held, baseMessages),
            intentText: held.originalPrompt,
          },
          turnScore: score,
          cancerType: fatigueState.cancerType,
        });
        return;
      }

      if (wasStreaming) {
        // The interrupted message already explains the change and keeps Retry
        // available as the last message, so no separate acknowledgement.
        setMessages(baseMessages);
      } else if (hasStartedConversation && changed) {
        const acknowledgement =
          previousScore !== null && freshScoreNow() !== null
            ? `Got it — your fatigue is now ${score}/10 (${bandWord(score)}). New suggestions will use this; earlier cards keep their original score.`
            : `Thanks — I've noted your fatigue at ${score}/10 (${bandWord(score)}) for today.`;
        setMessages([
          ...baseMessages,
          { id: nextId('model'), role: 'model', localOnly: true, content: acknowledgement },
        ]);
      }
    },
    [
      abortActiveRequest,
      fatigueState.cancerType,
      fatigueState.recordedAt,
      fatigueState.score,
      hasStartedConversation,
      messages,
      nextId,
      pendingRequest,
      recordCheckInOnce,
      setHasStartedConversation,
      setMessages,
      setPendingRequest,
      streamReply,
    ],
  );

  const confirmStaleScore = useCallback(
    (options?: SelectScoreOptions) => {
      if (fatigueState.score === null) return;
      selectScore(fatigueState.score, options);
    },
    [fatigueState.score, selectScore],
  );

  const skipCheckIn = useCallback(() => {
    // Skipping never turns an old score into today's score: it stays stale
    // and will be offered for confirmation again next time it matters.
    const hadPending = Boolean(pendingRequest);
    setPendingRequest(null);
    if (!hadPending && !hasStartedConversation) return;
    setMessages((current) => [
      ...clearFatiguePrompts(current),
      {
        id: nextId('model'),
        role: 'model',
        localOnly: true,
        content:
          'No problem at all. You can browse Food or Movement directly from the menu whenever you like, or keep chatting here without a score.',
      },
    ]);
  }, [hasStartedConversation, nextId, pendingRequest, setMessages, setPendingRequest]);

  /**
   * Only the latest real turn can be retried. Local notes after it (a score
   * acknowledgement) do not hide its Retry.
   */
  const latestRetryable = useCallback((): AthenaTurnMessage | null => {
    const latest = [...messages].reverse().find((message) => !message.localOnly);
    return latest?.isInterrupted && latest.retryRequest ? latest : null;
  }, [messages]);

  const canRetry = useCallback(
    (messageId: string) => !isLoading && latestRetryable()?.id === messageId,
    [isLoading, latestRetryable],
  );

  const retryTurn = useCallback(
    (messageId: string) => {
      if (!canRetry(messageId)) return;
      const target = latestRetryable()!;
      const retryRequest = target.retryRequest!;
      const withoutTarget = messages.filter((message) => message.id !== target.id);
      const needsScore =
        !retryRequest.suppressRecommendations && isCatalogueRequest(retryRequest.intentText, withoutTarget);
      const freshScore = freshScoreNow();

      if (needsScore && freshScore === null) {
        setPendingRequest({
          turnId: retryRequest.userTurnId,
          originalPrompt: retryRequest.requestContent,
          checkInKey: `pending:${nextId('checkin')}`,
        });
        setMessages([
          ...withoutTarget,
          {
            id: nextId('model'),
            role: 'model',
            localOnly: true,
            requiresFatiguePrompt: true,
            content: 'Before I try again, how is your fatigue right now on a 0–10 scale? Tap a number, reply in your message, or skip and browse.',
          },
        ]);
        return;
      }

      void streamReply({
        baseMessages: withoutTarget,
        retryRequest,
        // The same turn keeps the score it was asked with unless the person has
        // since changed it.
        turnScore: freshScore ?? target.turnFatigueScore ?? null,
        cancerType: fatigueState.cancerType,
        // The new reply takes the interrupted reply's place, before any local
        // note (a score acknowledgement) that followed it.
        insertAt: messages.findIndex((message) => message.id === target.id),
      });
    },
    [
      canRetry,
      fatigueState.cancerType,
      fatigueState.recordedAt,
      fatigueState.score,
      messages,
      nextId,
      setMessages,
      setPendingRequest,
      streamReply,
    ],
  );

  return {
    isScoreFresh,
    staleLabel,
    sendMessage,
    startJustAChat,
    selectScore,
    confirmStaleScore,
    skipCheckIn,
    retryTurn,
    canRetry,
  };
};
