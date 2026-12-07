import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Mic, RotateCcw } from 'lucide-react';
import { AthenaRecommendationRef } from '../../types';
import { AthenaStage1PreviewState } from '../../hooks/useAthenaStage1Preview';
import { usePdfGenerating } from '../../hooks/usePdfGenerating';
import { UseSpeech } from '../../hooks/useSpeech';
import { openCaregiverPdfInNewTab } from '../../utils/caregiverPdf';
import { exportConversationAsText } from '../../utils/chatExport';
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
  useConversation,
} from '../ai-elements/conversation';
import { Message, MessageContent, MessageResponse } from '../ai-elements/message';
import {
  PromptInput,
  PromptInputBody,
  PromptInputButton,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from '../ai-elements/prompt-input';
import AthenaHeader, { useLogoMenuHint } from '../athena/AthenaHeader';
import FatigueScoreButtons from '../athena/FatigueScoreButtons';
import AthenaDetailSheet from '../detail/AthenaDetailSheet';
import AthenaCompactCard from './AthenaCompactCard';
import { STAGE1_SCENARIOS, Stage1ScenarioId } from './athenaStage1Fixtures';

const MarkdownMessage = React.lazy(() => import('../MarkdownMessage'));

const PreviewConversationFollower: React.FC<{
  messageCount: number;
  latestRole: 'user' | 'model' | undefined;
  scenarioKey: Stage1ScenarioId;
}> = ({ messageCount, latestRole, scenarioKey }) => {
  const { scrollToBottom } = useConversation();
  const prevRef = useRef<{ count: number; scenario: Stage1ScenarioId }>({
    count: messageCount,
    scenario: scenarioKey,
  });

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = { count: messageCount, scenario: scenarioKey };

    if (prev.scenario !== scenarioKey) return;
    if (messageCount > prev.count && latestRole === 'user') {
      scrollToBottom();
    }
  }, [latestRole, messageCount, scenarioKey, scrollToBottom]);

  return null;
};

interface AthenaUnifiedPreviewPageProps {
  preview: AthenaStage1PreviewState;
  /** The app's real Clear Saved Browser Data action (also clears other tabs). */
  onClearSavedData?: () => void;
}

const AthenaUnifiedPreviewPage: React.FC<AthenaUnifiedPreviewPageProps> = ({ preview, onClearSavedData }) => {
  const {
    activeScenario,
    score,
    zone,
    isStale,
    staleLabel,
    checkInSkipped,
    hasStartedConversation,
    messages,
    draft,
    setDraft,
    appendTranscriptToDraft,
    selectScenario,
    sendMessage,
    selectScore,
    confirmStaleScore,
    skipCheckIn,
    retryInterruptedTurn,
    clearPreviewData,
  } = preview;

  const logViewportRef = useRef<HTMLDivElement>(null);
  const scenarioMenuRef = useRef<HTMLDivElement>(null);

  const { showHint, dismissHint } = useLogoMenuHint('athena-preview-menu-hint');
  const [inlinePicker, setInlinePicker] = useState(false);
  const [isScorePickerOpen, setIsScorePickerOpen] = useState(false);
  const [isScenarioMenuOpen, setIsScenarioMenuOpen] = useState(false);

  const [activeDetailRef, setActiveDetailRef] = useState<AthenaRecommendationRef | null>(null);
  const [detailInvoker, setDetailInvoker] = useState<HTMLElement | null>(null);

  const speech = UseSpeech(appendTranscriptToDraft);
  const { generating: generatingPdf, handleGenerate: handleGeneratePdf } = usePdfGenerating({
    onGenerate: () => openCaregiverPdfInNewTab(score),
  });

  const openDetail = useCallback((ref: AthenaRecommendationRef, invoker: HTMLElement) => {
    setDetailInvoker(invoker);
    setActiveDetailRef(ref);
  }, []);

  const closeDetail = useCallback(() => {
    setActiveDetailRef(null);
  }, []);

  useEffect(() => {
    if (!isScenarioMenuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (scenarioMenuRef.current && !scenarioMenuRef.current.contains(event.target as Node)) {
        setIsScenarioMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsScenarioMenuOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isScenarioMenuOpen]);

  const handleChooseScore = (nextScore: number) => {
    setInlinePicker(false);
    selectScore(nextScore);
    setIsScorePickerOpen(false);
  };

  const handleConfirmClearData = () => {
    setInlinePicker(false);
    speech.stopListening();
    setActiveDetailRef(null);
    setIsScorePickerOpen(false);
    clearPreviewData();
    // Clear Saved Browser Data is real: it also clears the app's saved data and
    // tells every other open tab (including another preview) to clear.
    onClearSavedData?.();
  };

  const handleChooseScenario = (scenarioId: Stage1ScenarioId) => {
    setInlinePicker(false);
    speech.stopListening();
    setActiveDetailRef(null);
    setIsScorePickerOpen(false);
    setIsScenarioMenuOpen(false);
    selectScenario(scenarioId);
  };

  const latestMessage = messages[messages.length - 1];

  const renderScoreButtons = (compact = false) => (
    <FatigueScoreButtons score={score} isStale={isStale} onChoose={handleChooseScore} compact={compact} />
  );

  return (
    <div className="mx-auto flex h-[100dvh] max-w-2xl flex-col bg-[color:var(--color-bg)] text-[color:var(--color-text)]">
      <AthenaHeader
        score={score}
        zone={zone}
        isStale={isStale}
        staleLabel={staleLabel}
        onChooseScore={handleChooseScore}
        onConfirmStaleScore={confirmStaleScore}
        onSkipCheckIn={skipCheckIn}
        isScorePickerOpen={isScorePickerOpen}
        onScorePickerOpenChange={setIsScorePickerOpen}
        onHeaderInteraction={() => setInlinePicker(false)}
        canDownloadTranscript={messages.length > 0}
        onDownloadTranscript={() => exportConversationAsText(messages, { practice: true })}
        onCarerPdf={handleGeneratePdf}
        generatingPdf={generatingPdf}
        onClearSavedData={handleConfirmClearData}
        clearDataDescription="This clears this chat, any unsent draft, your current check-in score and other saved Fit for Cancer data in this browser."
        showHint={showHint}
        onDismissHint={dismissHint}
      />

      <main className="flex min-h-0 flex-1 flex-col">
        <Conversation key={activeScenario} bottomThreshold={200} viewportRef={logViewportRef} className="bg-transparent">
          <div className="grid min-h-full">
            {!hasStartedConversation && messages.length === 0 ? (
              <div className="flex min-h-full flex-col justify-center px-5 py-8 sm:px-8 sm:py-12">
                <div className="mx-auto w-full max-w-lg space-y-7">
                  <div className="space-y-3">
                    <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                      Hello — I’m Athena.
                    </h2>
                    <p className="text-base leading-relaxed text-slate-600">
                      Share how today feels, ask for low-effort food or movement ideas, or go straight to what you need.
                    </p>
                  </div>

                  {!isScorePickerOpen && isStale && staleLabel && score !== null && !checkInSkipped && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                      <p className="text-sm font-medium text-slate-800">{staleLabel}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Confirm this for today, pick a new score, or skip and browse.
                      </p>
                      {inlinePicker ? renderScoreButtons() : (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={confirmStaleScore}
                          className="inline-flex min-h-11 items-center rounded-xl bg-[color:var(--color-nav)] px-4 text-xs font-semibold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)] focus-visible:ring-offset-2"
                        >
                          Confirm {score}/10
                        </button>
                        <button
                          type="button"
                          onClick={() => setInlinePicker(true)}
                          className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)] focus-visible:ring-offset-2"
                        >
                          Choose new score
                        </button>
                        <button
                          type="button"
                          onClick={skipCheckIn}
                          className="inline-flex min-h-11 items-center rounded-xl px-3 text-xs font-medium text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)] focus-visible:ring-offset-2"
                        >
                          Skip &amp; browse
                        </button>
                      </div>)}
                    </div>
                  )}

                  <nav aria-label="Direct destinations" className="flex flex-wrap items-center gap-2 pt-1">
                    <Link
                      to="/nutrition"
                      className="inline-flex min-h-11 items-center rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)] focus-visible:ring-offset-2"
                    >
                      Food
                    </Link>
                    <Link
                      to="/exercise"
                      className="inline-flex min-h-11 items-center rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)] focus-visible:ring-offset-2"
                    >
                      Movement
                    </Link>
                    <Link
                      to="/resources"
                      className="inline-flex min-h-11 items-center rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)] focus-visible:ring-offset-2"
                    >
                      Australian Resources
                    </Link>
                    {!isStale && (
                      <button
                        type="button"
                        onClick={() => setInlinePicker(!inlinePicker)}
                        className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-200/60 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)] focus-visible:ring-offset-2"
                      >
                        {score === null ? 'Check in (0–10)' : `Fatigue ${score}/10`}
                      </button>
                    )}
                  </nav>
                  {!isStale && inlinePicker && renderScoreButtons()}
                </div>
              </div>
            ) : (
              <>
                <PreviewConversationFollower
                  messageCount={messages.length}
                  latestRole={latestMessage?.role}
                  scenarioKey={activeScenario}
                />
                <ConversationContent className="mx-auto w-full max-w-2xl gap-5 px-4 py-5">
                  {messages.map((msg) => {
                    const from = msg.role === 'user' ? 'user' : 'assistant';

                    return (
                      <Message from={from} key={msg.id}>
                        {from === 'assistant' && (
                          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                            <span>Athena</span>
                            {msg.turnFatigueScore != null &&
                              score !== null &&
                              msg.turnFatigueScore !== score && (
                                <span className="font-normal normal-case tracking-normal text-slate-400">
                                  · suggested at {msg.turnFatigueScore}/10
                                </span>
                              )}
                          </div>
                        )}

                        <MessageContent from={from}>
                          {msg.role === 'model' ? (
                            <MessageResponse className="space-y-3">
                              <React.Suspense
                                fallback={<p className="text-sm text-slate-600">{msg.content}</p>}
                              >
                                <MarkdownMessage content={msg.content} />
                              </React.Suspense>

                              {msg.requiresFatiguePrompt && !isScorePickerOpen && (
                                <div className="space-y-3 border-t border-slate-200/80 pt-3">
                                  {isStale && score !== null && (
                                    <button
                                      type="button"
                                      onClick={confirmStaleScore}
                                      className="inline-flex min-h-11 items-center rounded-xl bg-[color:var(--color-nav)] px-4 text-xs font-semibold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)] focus-visible:ring-offset-2"
                                    >
                                      Confirm {score}/10
                                    </button>
                                  )}
                                  {renderScoreButtons(true)}
                                  <div className="flex flex-wrap items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={skipCheckIn}
                                      className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)]"
                                    >
                                      Skip &amp; browse
                                    </button>
                                    <Link
                                      to="/nutrition"
                                      className="inline-flex min-h-11 items-center rounded-xl px-2.5 text-xs font-medium text-slate-600 underline underline-offset-4 hover:text-slate-900"
                                    >
                                      Food
                                    </Link>
                                    <Link
                                      to="/exercise"
                                      className="inline-flex min-h-11 items-center rounded-xl px-2.5 text-xs font-medium text-slate-600 underline underline-offset-4 hover:text-slate-900"
                                    >
                                      Movement
                                    </Link>
                                  </div>
                                </div>
                              )}

                              {msg.isInterrupted && (
                                <div className="pt-1">
                                  <button
                                    type="button"
                                    onClick={() => retryInterruptedTurn(msg.id)}
                                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[color:var(--color-nav)] px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)] focus-visible:ring-offset-2"
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Retry</span>
                                  </button>
                                </div>
                              )}

                              {msg.recommendations && msg.recommendations.length > 0 && (
                                <div
                                  className="space-y-2.5 border-t border-slate-200/70 pt-3"
                                  aria-label="Athena suggestions from Fit for Cancer"
                                >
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
                </ConversationContent>
                <ConversationScrollButton />
              </>
            )}
          </div>
        </Conversation>

        <div className="shrink-0 border-t border-slate-200/60 bg-[color:var(--color-bg)] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5">
          <PromptInput
            aria-label="Message Athena"
            onSubmit={({ text }) => sendMessage(text)}
            className="border-slate-200 bg-white shadow-xs"
          >
            <PromptInputBody>
              <PromptInputTextarea
                id="preview-athena-message"
                value={draft}
                onChange={(event) => { if (showHint) dismissHint(); setDraft(event.target.value); }}
                aria-label="Message Athena"
                placeholder="Ask for food or movement, or just talk…"
              />
            </PromptInputBody>
            <PromptInputFooter>
              <PromptInputTools>
                {speech.isSupported && (
                  <PromptInputButton
                    onClick={speech.toggleListening}
                    aria-label={speech.isListening ? 'Stop voice dictation' : 'Start voice dictation'}
                    aria-pressed={speech.isListening}
                    className={
                      speech.isListening
                        ? 'border-rose-500 bg-rose-500 text-white hover:bg-rose-500 hover:text-white'
                        : ''
                    }
                  >
                    <Mic className="h-5 w-5" aria-hidden="true" />
                  </PromptInputButton>
                )}
              </PromptInputTools>
              <PromptInputSubmit
                status="ready"
                disabled={!draft.trim()}
              />
            </PromptInputFooter>
          </PromptInput>

          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="hidden text-[11px] text-slate-400 sm:inline">
              Enter to send · Shift+Enter for a new line
            </span>

            <div className="relative ml-auto" ref={scenarioMenuRef}>
              <button
                type="button"
                onClick={() => setIsScenarioMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={isScenarioMenuOpen}
                aria-label="Preview scenarios"
                className="inline-flex min-h-11 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium text-slate-400 transition-colors hover:bg-slate-200/50 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)]"
              >
                <span>Preview</span>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              {isScenarioMenuOpen && (
                <div
                  role="menu"
                  aria-label="Stage 1 preview scenarios"
                  className="absolute bottom-full right-0 z-40 mb-1.5 w-72 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl"
                >
                  {STAGE1_SCENARIOS.map((scenario) => {
                    const isCurrent = activeScenario === scenario.id;
                    return (
                      <button
                        key={scenario.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isCurrent}
                        onClick={() => handleChooseScenario(scenario.id)}
                        className={`flex min-h-11 w-full flex-col justify-center rounded-xl px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)] ${
                          isCurrent
                            ? 'bg-slate-100 text-slate-900'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="text-xs font-semibold">{scenario.label}</span>
                        <span className="text-[11px] text-slate-500">{scenario.summary}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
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

export default AthenaUnifiedPreviewPage;
