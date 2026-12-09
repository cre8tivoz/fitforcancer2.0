import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Mic, RotateCcw, WifiOff } from 'lucide-react';
import type { AthenaRecommendationRef, CancerTypeOption } from '../types';
import type { AthenaSessionState } from '../hooks/useAthenaSession';
import {
  getSavedDataClearedAt,
  isSavedDataClearEvent,
  nextPostClearTimestamp,
  type FatigueState,
} from '../hooks/useFatigueState';
import { useAthenaAssistant } from '../hooks/useAthenaAssistant';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { ATHENA_MAX_MESSAGE_CHARS } from '../utils/athenaLimits';
import { usePdfGenerating } from '../hooks/usePdfGenerating';
import { UseSpeech, VOICE_INPUT_ENABLED } from '../hooks/useSpeech';
import { openCaregiverPdfInNewTab } from '../utils/caregiverPdf';
import { exportConversationAsText } from '../utils/chatExport';
import { trackCancerTypeSelected, trackPageView } from '../utils/analytics';
import { CANCER_TYPE_OPTIONS } from '../utils/cancerType';
import {
  clearCancerTypePromptDismissed,
  dismissCancerTypePrompt,
  isCancerTypePromptDismissed,
} from '../utils/patientContextStorage';
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
  useConversation,
} from './ai-elements/conversation';
import { Message, MessageContent, MessageResponse } from './ai-elements/message';
import {
  PromptInput,
  PromptInputBody,
  PromptInputButton,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from './ai-elements/prompt-input';
import AthenaHeader, { useLogoMenuHint } from './athena/AthenaHeader';
import FatigueScoreButtons from './athena/FatigueScoreButtons';
import AthenaDetailSheet from './detail/AthenaDetailSheet';
import AthenaCompactCard from './athena/AthenaCompactCard';

const MarkdownMessage = React.lazy(() => import('./MarkdownMessage'));

const PILL_LINK_CLASS =
  'inline-flex min-h-11 items-center rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)] focus-visible:ring-offset-2';
const PRIMARY_BUTTON_CLASS =
  'inline-flex min-h-11 items-center rounded-xl bg-[color:var(--color-brand-ink)] px-4 text-xs font-semibold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)] focus-visible:ring-offset-2 disabled:opacity-50';
const SECONDARY_BUTTON_CLASS =
  'inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)]';

/**
 * Scrolls to the latest turn only when the reader sends a message. The sent
 * turn and its empty reply placeholder arrive together, so this follows the
 * newest user-turn ID rather than the last message's role. Other updates
 * (cards, local notes, streaming text) never move a reader who scrolled up.
 */
const ConversationFollower: React.FC<{ latestUserTurnId: string | undefined }> = ({ latestUserTurnId }) => {
  const { scrollToBottom } = useConversation();
  const previousIdRef = useRef(latestUserTurnId);

  useEffect(() => {
    const previous = previousIdRef.current;
    previousIdRef.current = latestUserTurnId;
    if (latestUserTurnId && latestUserTurnId !== previous) scrollToBottom();
  }, [latestUserTurnId, scrollToBottom]);

  return null;
};

export interface AthenaAssistantPageProps {
  session: AthenaSessionState;
  fatigueState: FatigueState;
  fatigueStateHydrated?: boolean;
  setFatigueState: React.Dispatch<React.SetStateAction<FatigueState>>;
  recordFatigueCheckIn: (score: number) => void;
  /** Returns false when other tabs could not all be told to clear. */
  onClearSavedData: () => boolean | void;
}

const AthenaAssistantPage: React.FC<AthenaAssistantPageProps> = ({
  session,
  fatigueState,
  fatigueStateHydrated = true,
  setFatigueState,
  recordFatigueCheckIn,
  onClearSavedData,
}) => {
  const location = useLocation();
  const { messages, input, setInput, isLoading, hasStartedConversation, pendingRequest, reset } = session;
  const controller = useAthenaAssistant({ session, fatigueState, setFatigueState, recordFatigueCheckIn });
  const {
    isScoreFresh,
    staleLabel,
    sendMessage,
    startJustAChat,
    selectScore,
    confirmStaleScore,
    skipCheckIn,
    retryTurn,
    canRetry,
  } = controller;

  const score = fatigueState.score;
  const isStale = score !== null && !isScoreFresh;

  const isOnline = useOnlineStatus();
  const isDraftTooLong = input.trim().length > ATHENA_MAX_MESSAGE_CHARS;
  const logViewportRef = useRef<HTMLDivElement>(null);
  const { showHint, dismissHint } = useLogoMenuHint('athena-menu-hint');
  const [isScorePickerOpen, setIsScorePickerOpen] = useState(false);
  const [inlinePicker, setInlinePicker] = useState(false);
  const [welcomeCheckInSkipped, setWelcomeCheckInSkipped] = useState(false);
  const [cancerTypePromptDismissed, setCancerTypePromptDismissed] = useState(() =>
    isCancerTypePromptDismissed(getSavedDataClearedAt()),
  );
  const [activeDetailRef, setActiveDetailRef] = useState<AthenaRecommendationRef | null>(null);
  const [clearIncomplete, setClearIncomplete] = useState(false);
  const [detailInvoker, setDetailInvoker] = useState<HTMLElement | null>(null);

  // This route renders outside the old Layout, so it reports its own page view.
  useEffect(() => {
    trackPageView(location.pathname);
  }, [location.pathname]);

  const speech = UseSpeech((transcript) => {
    setInput((current) => [current, transcript].filter(Boolean).join(' '));
  });
  const { cancelListening } = speech;

  // If another tab clears saved data, reset the local prompt/skip flags too,
  // and drop any dictation in progress so it cannot refill the cleared draft.
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (!isSavedDataClearEvent(event)) return;
      cancelListening();
      clearCancerTypePromptDismissed();
      setCancerTypePromptDismissed(false);
      setWelcomeCheckInSkipped(false);
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [cancelListening]);


  // The carer PDF opens in a new tab so iOS Safari never unloads this chat.
  const { generating: generatingPdf, handleGenerate: handleGeneratePdf } = usePdfGenerating({
    onGenerate: () => openCaregiverPdfInNewTab(score),
  });

  const openDetail = useCallback((ref: AthenaRecommendationRef, invoker: HTMLElement) => {
    setDetailInvoker(invoker);
    setActiveDetailRef(ref);
  }, []);
  const closeDetail = useCallback(() => setActiveDetailRef(null), []);

  // Any reset (Clear Saved Browser Data here or in another tab) closes details.
  useEffect(() => {
    if (messages.length === 0) setActiveDetailRef(null);
  }, [messages.length]);

  // A fatigue change closes an open detail: its card was chosen for the old score.
  const previousScoreRef = useRef(score);
  useEffect(() => {
    if (previousScoreRef.current !== score) setActiveDetailRef(null);
    previousScoreRef.current = score;
  }, [score]);

  // Offline, a score is saved but a held food or movement request waits:
  // nothing is sent until the connection is back.
  const handleChooseScore = (value: number) => {
    setInlinePicker(false);
    setIsScorePickerOpen(false);
    selectScore(value, { holdPendingRequest: !isOnline });
  };

  const handleConfirmStaleScore = () => confirmStaleScore({ holdPendingRequest: !isOnline });

  const handleSelectCancerType = (nextCancerType: CancerTypeOption | undefined) => {
    if (nextCancerType === fatigueState.cancerType) return;
    setFatigueState((current) => ({ ...current, cancerType: nextCancerType }));
    if (nextCancerType) {
      trackCancerTypeSelected(nextCancerType);
      dismissCancerTypePrompt(nextPostClearTimestamp());
      setCancerTypePromptDismissed(true);
    }
  };

  const handleDismissCancerTypePrompt = () => {
    dismissCancerTypePrompt(nextPostClearTimestamp());
    setCancerTypePromptDismissed(true);
  };

  const handleSkip = () => {
    setInlinePicker(false);
    setWelcomeCheckInSkipped(true);
    skipCheckIn();
  };

  const handleJustAChat = () => {
    if (showHint) dismissHint();
    setInlinePicker(false);
    setIsScorePickerOpen(false);
    startJustAChat();
    window.requestAnimationFrame(() => {
      document.getElementById('athena-message')?.focus();
    });
  };

  const handleSend = (text?: string) => {
    // With no signal, or a message over the limit, the draft stays in the box.
    if (!isOnline || isDraftTooLong) return;
    // Drop half-heard words so they cannot land in the next message.
    speech.cancelListening();
    if (showHint) dismissHint();
    sendMessage(text);
  };

  const handleClearSavedData = () => {
    speech.cancelListening();
    setActiveDetailRef(null);
    setInlinePicker(false);
    setWelcomeCheckInSkipped(false);
    setCancerTypePromptDismissed(false);
    setClearIncomplete(onClearSavedData() === false);
  };

  const handleStartNewConversation = () => {
    speech.cancelListening();
    setActiveDetailRef(null);
    reset();
  };

  const exportableMessages = messages.filter((message) => !message.isStreaming && message.content.trim());
  const latestMessage = messages[messages.length - 1];
  const latestUserTurnId = [...messages].reverse().find((message) => message.role === 'user')?.id;
  const showThinking = isLoading && latestMessage?.isStreaming && !latestMessage.content;
  const showWelcome = !hasStartedConversation && messages.length === 0;
  const showCancerTypeWelcomePrompt =
    fatigueStateHydrated && !isScorePickerOpen && !fatigueState.cancerType && !cancerTypePromptDismissed;

  return (
    <div className="mx-auto flex h-[100dvh] max-w-2xl flex-col bg-[color:var(--color-brand-cream)] text-[color:var(--color-brand-text)]">
      <AthenaHeader
        score={score}
        zone={fatigueState.zone}
        isStale={isStale}
        staleLabel={staleLabel}
        onChooseScore={handleChooseScore}
        onConfirmStaleScore={handleConfirmStaleScore}
        onSkipCheckIn={handleSkip}
        isScorePickerOpen={isScorePickerOpen}
        onScorePickerOpenChange={setIsScorePickerOpen}
        cancerType={fatigueState.cancerType}
        onSelectCancerType={handleSelectCancerType}
        onHeaderInteraction={() => setInlinePicker(false)}
        canDownloadTranscript={exportableMessages.length > 0}
        onDownloadTranscript={() => exportConversationAsText(exportableMessages)}
        onCarerPdf={handleGeneratePdf}
        generatingPdf={generatingPdf}
        onClearSavedData={handleClearSavedData}
        clearDataDescription="This clears this chat, any unsent draft, your fatigue check-ins, Energy Bank history and cancer type saved in this browser."
        onStartNewConversation={handleStartNewConversation}
        canStartNewConversation={messages.length > 0 || Boolean(input)}
        showHint={showHint}
        onDismissHint={dismissHint}
      />

      <main className="flex min-h-0 flex-1 flex-col">
        {!isOnline && (
          <div className="mx-4 mt-3 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-700" role="status">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            <p>
              <span className="font-semibold text-slate-800">You’re offline.</span>{' '}
              Athena needs a connection to reply, so anything you type will wait here until you’re back online.
              {' '}<Link to="/nutrition" className="underline underline-offset-2">Food</Link>,{' '}
              <Link to="/exercise" className="underline underline-offset-2">Movement</Link> and{' '}
              <Link to="/resources" className="underline underline-offset-2">Resources</Link> still work offline once you’ve opened the app online.
            </p>
          </div>
        )}
        {clearIncomplete && (
          <p className="mx-4 mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900" role="status">
            Cleared in this tab. Your browser blocked part of the clear, so close any other open Fit for Cancer tabs to finish clearing them.
          </p>
        )}
        <Conversation bottomThreshold={200} viewportRef={logViewportRef} className="bg-transparent">
          <div className="grid min-h-full">
            {showWelcome ? (
              <div className="flex min-h-full flex-col justify-center px-5 py-8 sm:px-8 sm:py-12">
                <div className="mx-auto w-full max-w-lg space-y-7">
                  <div className="space-y-3">
                    <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Hello — I’m Athena.</h2>
                    <p className="text-base leading-relaxed text-slate-600">
                      Share how today feels, ask for low-effort food or movement ideas, or go straight to what you need.
                    </p>
                  </div>

                  {showCancerTypeWelcomePrompt && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                      <p className="text-sm font-medium text-slate-800">
                        Before we get started, can you select your cancer type so I can tailor my responses to you?
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {CANCER_TYPE_OPTIONS.map((option) => (
                          <button
                            key={option.value}
                            type="button"
                            onClick={() => handleSelectCancerType(option.value)}
                            className={SECONDARY_BUTTON_CLASS}
                          >
                            {option.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={handleDismissCancerTypePrompt}
                          className="inline-flex min-h-11 items-center rounded-xl px-3 text-xs font-medium text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)] focus-visible:ring-offset-2"
                        >
                          Skip for now
                        </button>
                      </div>
                    </div>
                  )}

                  {!isScorePickerOpen && isStale && staleLabel && score !== null && !welcomeCheckInSkipped && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                      <p className="text-sm font-medium text-slate-800">{staleLabel}</p>
                      <p className="mt-1 text-xs text-slate-500">Confirm this for today, pick a new score, or skip and browse.</p>
                      {inlinePicker ? (
                        <div className="mt-3">
                          <FatigueScoreButtons score={score} isStale={isStale} onChoose={handleChooseScore} />
                        </div>
                      ) : (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button type="button" onClick={handleConfirmStaleScore} className={PRIMARY_BUTTON_CLASS}>
                            Confirm {score}/10
                          </button>
                          <button type="button" onClick={() => setInlinePicker(true)} className={SECONDARY_BUTTON_CLASS}>
                            Choose new score
                          </button>
                          <button
                            type="button"
                            onClick={handleSkip}
                            className="inline-flex min-h-11 items-center rounded-xl px-3 text-xs font-medium text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)] focus-visible:ring-offset-2"
                          >
                            Skip &amp; browse
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <nav aria-label="Direct destinations" className="flex flex-wrap items-center gap-2 pt-1">
                    <Link to="/nutrition" className={PILL_LINK_CLASS}>Food</Link>
                    <Link to="/exercise" className={PILL_LINK_CLASS}>Movement</Link>
                    <Link to="/resources" className={PILL_LINK_CLASS}>Australian Resources</Link>
                    <button type="button" onClick={handleJustAChat} className={PILL_LINK_CLASS}>
                      Just a chat
                    </button>
                    {!isStale && (
                      <button
                        type="button"
                        onClick={() => setInlinePicker((open) => !open)}
                        aria-expanded={inlinePicker}
                        className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-200/60 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)] focus-visible:ring-offset-2"
                      >
                        {score === null ? 'Check in (0–10)' : `Fatigue ${score}/10`}
                      </button>
                    )}
                  </nav>
                  {!isStale && inlinePicker && !isScorePickerOpen && (
                    <FatigueScoreButtons score={score} isStale={false} onChoose={handleChooseScore} />
                  )}
                </div>
              </div>
            ) : (
              <>
                <ConversationFollower latestUserTurnId={latestUserTurnId} />
                <ConversationContent className="mx-auto w-full max-w-2xl gap-5 px-4 py-5">
                  {session.wasRecovered && (
                    <p className="rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-600" role="status">
                      Restored this conversation after the page reloaded. It stays in this tab only.
                    </p>
                  )}
                  {messages.map((msg) => {
                    if (msg.isStreaming && !msg.content) return null;
                    const from = msg.role === 'user' ? 'user' : 'assistant';
                    const showPrompt = msg.requiresFatiguePrompt && pendingRequest && !isScorePickerOpen;

                    return (
                      <Message from={from} key={msg.id}>
                        {from === 'assistant' && (
                          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                            <span>Athena</span>
                            {msg.recommendations?.length && msg.turnFatigueScore != null && msg.turnFatigueScore !== score ? (
                              <span className="font-normal normal-case tracking-normal text-slate-400">
                                · suggested at {msg.turnFatigueScore}/10
                              </span>
                            ) : null}
                          </div>
                        )}
                        <MessageContent from={from}>
                          {msg.role === 'model' ? (
                            <MessageResponse className="space-y-3">
                              <React.Suspense fallback={<p className="text-sm text-slate-600">{msg.content}</p>}>
                                <MarkdownMessage content={msg.content} />
                              </React.Suspense>

                              {showPrompt && (
                                <div className="space-y-3 border-t border-slate-200/80 pt-3">
                                  {!isOnline && (
                                    <p className="text-xs text-slate-600">
                                      No signal right now, so I’ll hold this request. Your score is saved; tap it again once you’re back online.
                                    </p>
                                  )}
                                  {isStale && score !== null && (
                                    <button type="button" onClick={handleConfirmStaleScore} className={PRIMARY_BUTTON_CLASS}>
                                      Confirm {score}/10
                                    </button>
                                  )}
                                  <FatigueScoreButtons score={score} isStale={isStale} onChoose={handleChooseScore} compact />
                                  <div className="flex flex-wrap items-center gap-2">
                                    <button type="button" onClick={handleSkip} className={SECONDARY_BUTTON_CLASS}>
                                      Skip &amp; browse
                                    </button>
                                    <Link to="/nutrition" className="inline-flex min-h-11 items-center rounded-xl px-2.5 text-xs font-medium text-slate-600 underline underline-offset-4 hover:text-slate-900">
                                      Food
                                    </Link>
                                    <Link to="/exercise" className="inline-flex min-h-11 items-center rounded-xl px-2.5 text-xs font-medium text-slate-600 underline underline-offset-4 hover:text-slate-900">
                                      Movement
                                    </Link>
                                  </div>
                                </div>
                              )}

                              {msg.isInterrupted && canRetry(msg.id) && (
                                <div className="pt-1">
                                  <button
                                    type="button"
                                    onClick={() => retryTurn(msg.id)}
                                    disabled={!isOnline}
                                    className={`${PRIMARY_BUTTON_CLASS} gap-2`}
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Retry</span>
                                  </button>
                                </div>
                              )}

                              {msg.recommendations && msg.recommendations.length > 0 && !msg.isStreaming && (
                                <div className="space-y-2.5 border-t border-slate-200/70 pt-3" aria-label="Athena suggestions from Fit for Cancer">
                                  {msg.recommendations.map((recommendation) => (
                                    <AthenaCompactCard
                                      key={`${msg.id}:${recommendation.kind}:${recommendation.id}`}
                                      recommendation={recommendation}
                                      onOpenDetail={openDetail}
                                    />
                                  ))}
                                </div>
                              )}
                            </MessageResponse>
                          ) : (
                            <p className="whitespace-pre-wrap">{msg.content}</p>
                          )}
                        </MessageContent>
                      </Message>
                    );
                  })}

                  {showThinking && (
                    <Message from="assistant" aria-label="Athena is thinking">
                      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Athena</div>
                      <MessageContent from="assistant">
                        <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-500">
                          <span className="h-2 w-2 animate-pulse rounded-full bg-brand-lime" aria-hidden="true" />
                          Thinking…
                        </div>
                      </MessageContent>
                    </Message>
                  )}
                </ConversationContent>
                <ConversationScrollButton />
              </>
            )}
          </div>
        </Conversation>

        <div className="shrink-0 border-t border-slate-200/60 bg-[color:var(--color-brand-cream)] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5">
          <PromptInput aria-label="Message Athena" onSubmit={({ text }) => handleSend(text)} className="border-slate-200 bg-white shadow-xs">
            <PromptInputBody>
              <PromptInputTextarea
                id="athena-message"
                value={input}
                onChange={(event) => {
                  if (showHint) dismissHint();
                  setInput(event.target.value);
                }}
                aria-label="Message Athena"
                aria-describedby={isDraftTooLong ? 'athena-message-length' : undefined}
                placeholder="Ask for food or movement, or just talk…"
              />
            </PromptInputBody>
            <PromptInputFooter>
              <PromptInputTools>
                {VOICE_INPUT_ENABLED && speech.isSupported && (
                  <PromptInputButton
                    onClick={speech.toggleListening}
                    aria-label={speech.isListening ? 'Stop voice dictation' : 'Start voice dictation for Athena message'}
                    aria-pressed={speech.isListening}
                    className={speech.isListening ? 'border-rose-500 bg-rose-500 text-white hover:bg-rose-500 hover:text-white' : ''}
                  >
                    <Mic className="h-5 w-5" aria-hidden="true" />
                  </PromptInputButton>
                )}
                <span className="hidden text-[11px] text-slate-400 sm:inline">Enter to send · Shift+Enter for a new line</span>
              </PromptInputTools>
              <PromptInputSubmit
                status={isLoading ? 'submitted' : 'ready'}
                disabled={isLoading || !input.trim() || !isOnline || isDraftTooLong}
              />
            </PromptInputFooter>
          </PromptInput>
          {isDraftTooLong && (
            <p id="athena-message-length" role="status" className="mt-2 text-xs text-slate-600">
              That’s a bit long for one message. Could you shorten it, or send it in two parts? (
              {input.trim().length.toLocaleString('en-AU')} of {ATHENA_MAX_MESSAGE_CHARS.toLocaleString('en-AU')} characters)
            </p>
          )}
          {speech.isListening && (
            <p className="mt-2 text-xs text-slate-600" aria-live="polite">
              {speech.interimTranscript ? `Hearing: “${speech.interimTranscript}”` : 'Listening… speak now. Tap the microphone to stop.'}
            </p>
          )}
          {speech.error && (
            <p role="status" className="mt-2 text-xs text-slate-600">
              {speech.error}
            </p>
          )}
        </div>
      </main>

      <AthenaDetailSheet
        activeRef={activeDetailRef}
        invokerElement={detailInvoker}
        scrollViewportRef={logViewportRef}
        onClose={closeDetail}
      />
    </div>
  );
};

export default AthenaAssistantPage;
