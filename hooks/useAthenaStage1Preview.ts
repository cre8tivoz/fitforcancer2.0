import { useCallback, useRef, useState } from 'react';
import { EnergyHistoryEntry } from '../types';
import { FatigueZone, getFatigueZone } from '../utils/fatigueScore';
import {
  buildDeterministicPreviewReply,
  extractIntentionalCurrentFatigueScore,
  getStage1ScenarioPreset,
  isTopicPivotToPlainChat,
  parseStage1RequestIntent,
  PendingStage1Request,
  PreviewTurnMessage,
  Stage1ScenarioId,
} from '../components/preview/athenaStage1Fixtures';

export interface AthenaStage1PreviewState {
  activeScenario: Stage1ScenarioId;
  score: number | null;
  zone: FatigueZone | null;
  isStale: boolean;
  staleLabel: string | null;
  /** The person chose "Skip" — hide the stale-score card, but the score stays stale. */
  checkInSkipped: boolean;
  hasStartedConversation: boolean;
  messages: PreviewTurnMessage[];
  draft: string;
  pendingRequest: PendingStage1Request | null;
  energyHistory: EnergyHistoryEntry[];
  setDraft: (value: string) => void;
  appendTranscriptToDraft: (transcript: string) => void;
  selectScenario: (scenarioId: Stage1ScenarioId) => void;
  sendMessage: (overrideText?: string) => void;
  selectScore: (nextScore: number) => void;
  confirmStaleScore: () => void;
  skipCheckIn: () => void;
  retryInterruptedTurn: (turnId: string) => void;
  clearPreviewData: () => void;
}

export const useAthenaStage1Preview = (): AthenaStage1PreviewState => {
  const initialPreset = getStage1ScenarioPreset('first-visit');

  const [activeScenario, setActiveScenario] = useState<Stage1ScenarioId>('first-visit');
  const [score, setScore] = useState<number | null>(initialPreset.score);
  const [zone, setZone] = useState<FatigueZone | null>(initialPreset.zone);
  const [isStale, setIsStale] = useState<boolean>(initialPreset.isStale);
  const [staleLabel, setStaleLabel] = useState<string | null>(initialPreset.staleLabel);
  const [checkInSkipped, setCheckInSkipped] = useState(false);
  const [hasStartedConversation, setHasStartedConversation] = useState<boolean>(
    initialPreset.hasStartedConversation,
  );
  const [messages, setMessages] = useState<PreviewTurnMessage[]>(initialPreset.messages);
  const [draft, setDraft] = useState<string>(initialPreset.draft);
  const [pendingRequest, setPendingRequest] = useState<PendingStage1Request | null>(
    initialPreset.pendingRequest,
  );
  const [energyHistory, setEnergyHistory] = useState<EnergyHistoryEntry[]>(
    initialPreset.energyHistory,
  );

  const turnCounterRef = useRef(0);
  const recordedCheckInTurnIdsRef = useRef<Set<string>>(new Set());

  const nextId = (prefix: string) => {
    turnCounterRef.current += 1;
    return `${prefix}-${turnCounterRef.current}`;
  };

  const recordEnergyCheckInOnce = useCallback((turnKey: string, nextScore: number) => {
    if (recordedCheckInTurnIdsRef.current.has(turnKey)) return;
    recordedCheckInTurnIdsRef.current.add(turnKey);
    setEnergyHistory((prev) => [
      ...prev.slice(-29),
      {
        id: Date.now() + turnCounterRef.current,
        date: new Date().toISOString(),
        score: nextScore,
        note: '',
      },
    ]);
  }, []);

  const selectScenario = useCallback((scenarioId: Stage1ScenarioId) => {
    const preset = getStage1ScenarioPreset(scenarioId);
    recordedCheckInTurnIdsRef.current.clear();
    setActiveScenario(scenarioId);
    setScore(preset.score);
    setZone(preset.zone);
    setIsStale(preset.isStale);
    setStaleLabel(preset.staleLabel);
    setCheckInSkipped(false);
    setHasStartedConversation(preset.hasStartedConversation);
    setMessages(preset.messages);
    setDraft(preset.draft);
    setPendingRequest(preset.pendingRequest);
    setEnergyHistory(preset.energyHistory);
  }, []);

  const appendTranscriptToDraft = useCallback((transcript: string) => {
    setDraft((current) => [current, transcript].filter(Boolean).join(' '));
  }, []);

  const completePendingWithScore = useCallback(
    (
      resolvedScore: number,
      pending: PendingStage1Request,
      currentMessages: PreviewTurnMessage[],
      userFollowUpText?: string,
    ) => {
      const resolvedZone = getFatigueZone(resolvedScore);
      const reply = buildDeterministicPreviewReply({
        prompt: userFollowUpText ?? pending.originalPrompt,
        score: resolvedScore,
        history: currentMessages,
        overrideIntent: {
          wantsMovement: pending.wantsMovement,
          wantsRecipe: pending.wantsRecipe,
          movementCount: pending.movementCount,
          recipeCount: pending.recipeCount,
        },
      });

      const assistantMsg: PreviewTurnMessage = {
        id: nextId('model'),
        role: 'model',
        turnFatigueScore: resolvedScore,
        turnFatigueZone: resolvedZone,
        content: reply.content,
        ...(reply.recommendations.length > 0 ? { recommendations: reply.recommendations } : {}),
      };

      setMessages([...currentMessages, assistantMsg]);
      setPendingRequest(null);
    },
    [],
  );

  const selectScore = useCallback(
    (nextScore: number) => {
      const nextZone = getFatigueZone(nextScore);
      const hadFreshScore = score !== null && !isStale;
      const isSameScoreConfirm = isStale && score === nextScore;
      const checkInKey = pendingRequest
        ? `pending:${pendingRequest.turnId}`
        : `tap:${messages.length}:${nextScore}`;

      setScore(nextScore);
      setZone(nextZone);
      setIsStale(false);
      setStaleLabel(null);
      setCheckInSkipped(false);
      recordEnergyCheckInOnce(checkInKey, nextScore);

      if (pendingRequest) {
        setHasStartedConversation(true);
        const clearedMessages = messages.map((msg) =>
          msg.requiresFatiguePrompt ? { ...msg, requiresFatiguePrompt: false } : msg,
        );
        completePendingWithScore(nextScore, pendingRequest, clearedMessages);
        return;
      }

      if (hasStartedConversation && !isSameScoreConfirm) {
        const zoneWord = nextZone.split(' ')[1] ?? '';
        const ackMessage: PreviewTurnMessage = {
          id: nextId('model'),
          role: 'model',
          content: hadFreshScore
            ? `Got it — I have updated your fatigue to ${nextScore}/10 (${zoneWord}) for what comes next. Earlier cards keep their original score.`
            : `Thanks — I have noted your fatigue at ${nextScore}/10 (${zoneWord}) for today.`,
        };
        setMessages((prev) => [...prev, ackMessage]);
      }
    },
    [
      completePendingWithScore,
      hasStartedConversation,
      isStale,
      messages,
      pendingRequest,
      recordEnergyCheckInOnce,
      score,
    ],
  );

  const confirmStaleScore = useCallback(() => {
    if (score === null) return;
    selectScore(score);
  }, [score, selectScore]);

  const skipCheckIn = useCallback(() => {
    // Skipping must never promote yesterday's score to today's: the score
    // stays stale (and keeps its age label); only the prompt is dismissed.
    setCheckInSkipped(true);
    setPendingRequest(null);

    if (hasStartedConversation) {
      setMessages((prev) => [
        ...prev.map((m) => (m.requiresFatiguePrompt ? { ...m, requiresFatiguePrompt: false } : m)),
        {
          id: nextId('model'),
          role: 'model',
          content:
            'No problem at all. You can browse Food or Movement directly whenever you like, or keep chatting here without a score.',
        },
      ]);
    }
  }, [hasStartedConversation]);

  const sendMessage = useCallback(
    (overrideText?: string) => {
      const textToSend = (overrideText ?? draft).trim();
      if (!textToSend) return;

      const userTurnId = nextId('user');
      const userMsg: PreviewTurnMessage = {
        id: userTurnId,
        role: 'user',
        content: textToSend,
      };

      const nextHistory = [
        ...messages.map((m) => (m.requiresFatiguePrompt ? { ...m, requiresFatiguePrompt: false } : m)),
        userMsg,
      ];

      setHasStartedConversation(true);
      setDraft('');

      if (pendingRequest) {
        if (isTopicPivotToPlainChat(textToSend)) {
          const reply = buildDeterministicPreviewReply({
            prompt: textToSend,
            score,
            history: nextHistory,
          });
          setPendingRequest(null);
          setMessages([
            ...nextHistory,
            {
              id: nextId('model'),
              role: 'model',
              content: reply.content,
            },
          ]);
          return;
        }

        const spokenScore = extractIntentionalCurrentFatigueScore(textToSend, true);
        if (spokenScore !== null) {
          const resolvedZone = getFatigueZone(spokenScore);
          setScore(spokenScore);
          setZone(resolvedZone);
          setIsStale(false);
          setStaleLabel(null);
          recordEnergyCheckInOnce(`turn:${userTurnId}`, spokenScore);
          completePendingWithScore(spokenScore, pendingRequest, nextHistory, textToSend);
          return;
        }
      }

      const explicitScore = extractIntentionalCurrentFatigueScore(textToSend, false);
      let effectiveScore = score;
      let effectiveIsStale = isStale;

      if (explicitScore !== null) {
        effectiveScore = explicitScore;
        effectiveIsStale = false;
        setScore(explicitScore);
        setZone(getFatigueZone(explicitScore));
        setIsStale(false);
        setStaleLabel(null);
        recordEnergyCheckInOnce(`turn:${userTurnId}`, explicitScore);
      }

      const intent = parseStage1RequestIntent(textToSend);

      if ((intent.wantsMovement || intent.wantsRecipe) && (effectiveScore === null || effectiveIsStale)) {
        const held: PendingStage1Request = {
          turnId: userTurnId,
          originalPrompt: textToSend,
          wantsMovement: intent.wantsMovement,
          wantsRecipe: intent.wantsRecipe,
          movementCount: intent.movementCount,
          recipeCount: intent.recipeCount,
        };
        setPendingRequest(held);

        const promptText =
          effectiveIsStale && effectiveScore !== null
            ? `Your last check-in was ${staleLabel ?? `earlier at ${effectiveScore}/10`}. Would you like to keep ${effectiveScore}/10, pick a new 0–10 score, or skip to browse?`
            : 'Before I pull options from the catalogue, how is your fatigue today on a 0–10 scale (0 = no fatigue, 10 = worst fatigue)? Tap a number, reply in your message, or skip to browse.';

        setMessages([
          ...nextHistory,
          {
            id: nextId('model'),
            role: 'model',
            requiresFatiguePrompt: true,
            content: promptText,
          },
        ]);
        return;
      }

      const reply = buildDeterministicPreviewReply({
        prompt: textToSend,
        score: effectiveScore,
        history: nextHistory,
      });

      const resolvedZone = effectiveScore !== null ? getFatigueZone(effectiveScore) : null;
      setMessages([
        ...nextHistory,
        {
          id: nextId('model'),
          role: 'model',
          ...(reply.recommendations.length > 0
            ? {
                turnFatigueScore: effectiveScore,
                turnFatigueZone: resolvedZone,
                recommendations: reply.recommendations,
              }
            : {}),
          content: reply.content,
        },
      ]);
    },
    [
      completePendingWithScore,
      draft,
      isStale,
      messages,
      pendingRequest,
      recordEnergyCheckInOnce,
      score,
      staleLabel,
    ],
  );

  const retryInterruptedTurn = useCallback(
    (turnId: string) => {
      const targetIndex = messages.findIndex((msg) => msg.id === turnId && msg.isInterrupted);
      if (targetIndex < 0) return;

      const target = messages[targetIndex];
      const prompt = target.interruptedUserPrompt ?? 'Something to eat and one movement please.';
      const priorMessages = messages.slice(0, targetIndex);
      const effectiveScore = target.turnFatigueScore ?? score ?? 7;
      const effectiveZone = getFatigueZone(effectiveScore);

      const reply = buildDeterministicPreviewReply({
        prompt,
        score: effectiveScore,
        history: priorMessages,
        // Restrictions typed after the interruption still apply on retry.
        constraintHistory: messages,
      });

      const updated = [...messages];
      updated[targetIndex] = {
        id: target.id,
        role: 'model',
        turnFatigueScore: effectiveScore,
        turnFatigueZone: effectiveZone,
        content: reply.content,
        ...(reply.recommendations.length > 0 ? { recommendations: reply.recommendations } : {}),
      };
      setMessages(updated);
    },
    [messages, score],
  );

  const clearPreviewData = useCallback(() => {
    recordedCheckInTurnIdsRef.current.clear();
    setScore(null);
    setZone(null);
    setIsStale(false);
    setStaleLabel(null);
    setCheckInSkipped(false);
    setHasStartedConversation(false);
    setMessages([]);
    setDraft('');
    setPendingRequest(null);
    setEnergyHistory([]);
  }, []);

  return {
    activeScenario,
    score,
    zone,
    isStale,
    staleLabel,
    checkInSkipped,
    hasStartedConversation,
    messages,
    draft,
    pendingRequest,
    energyHistory,
    setDraft,
    appendTranscriptToDraft,
    selectScenario,
    sendMessage,
    selectScore,
    confirmStaleScore,
    skipCheckIn,
    retryInterruptedTurn,
    clearPreviewData,
  };
};
