import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  Download,
  FileText,
  Mic,
  BookOpen,
  ChefHat,
  Footprints,
  Info,
  Heart,
  RotateCcw,
  Trash2,
} from 'lucide-react';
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
import BrandLockup from '../BrandLockup';
import AthenaDetailSheet from '../detail/AthenaDetailSheet';
import AthenaCompactCard from './AthenaCompactCard';
import { STAGE1_SCENARIOS, Stage1ScenarioId } from './athenaStage1Fixtures';

const MarkdownMessage = React.lazy(() => import('../MarkdownMessage'));

/** How long the bright logo-menu hint stays before fading on its own. */
const LOGO_HINT_DURATION_MS = 10_000;

const BAND_DOT_CLASS: Record<string, string> = {
  '🟢 Green': 'bg-emerald-500',
  '🟡 Yellow': 'bg-amber-500',
  '🔴 Red': 'bg-rose-500',
};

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
}

const AthenaUnifiedPreviewPage: React.FC<AthenaUnifiedPreviewPageProps> = ({ preview }) => {
  const {
    activeScenario,
    score,
    zone,
    isStale,
    staleLabel,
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
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const scenarioMenuRef = useRef<HTMLDivElement>(null);

  const bankRef = useRef<HTMLDivElement>(null);
  const [inlinePicker, setInlinePicker] = useState(false);
  const [showHint, setShowHint] = useState(() => {
    try { return !sessionStorage.getItem('athena-preview-menu-hint'); }
    catch { return true; }
  });
  const dismissHint = useCallback(() => {
    setShowHint(false);
    try { sessionStorage.setItem('athena-preview-menu-hint', '1'); }
    catch { /* The hint still dismisses when storage is unavailable. */ }
  }, []);
  useEffect(() => {
    if (!showHint) return;
    const timer = window.setTimeout(dismissHint, LOGO_HINT_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [showHint, dismissHint]);
  const [isScorePickerOpen, setIsScorePickerOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [confirmingClearData, setConfirmingClearData] = useState(false);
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
    if (!isMoreMenuOpen && !isScenarioMenuOpen && !isScorePickerOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!bankRef.current?.contains(target)) setIsScorePickerOpen(false);
      if (isMoreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setIsMoreMenuOpen(false);
        setConfirmingClearData(false);
      }
      if (isScenarioMenuOpen && scenarioMenuRef.current && !scenarioMenuRef.current.contains(target)) {
        setIsScenarioMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (isScorePickerOpen) bankRef.current?.querySelector('button')?.focus();
      setIsScorePickerOpen(false);
      if (isMoreMenuOpen) {
        setIsMoreMenuOpen(false);
        setConfirmingClearData(false);
      }
      if (isScenarioMenuOpen) {
        setIsScenarioMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMoreMenuOpen, isScenarioMenuOpen, isScorePickerOpen]);

  const handleChooseScore = (nextScore: number) => {
    setInlinePicker(false);
    selectScore(nextScore);
    setIsScorePickerOpen(false);
  };

  const handleConfirmClearData = () => {
    setInlinePicker(false);
    speech.stopListening();
    setActiveDetailRef(null);
    setIsMoreMenuOpen(false);
    setConfirmingClearData(false);
    setIsScorePickerOpen(false);
    clearPreviewData();
  };

  const handleChooseScenario = (scenarioId: Stage1ScenarioId) => {
    setInlinePicker(false);
    speech.stopListening();
    setActiveDetailRef(null);
    setIsMoreMenuOpen(false);
    setConfirmingClearData(false);
    setIsScorePickerOpen(false);
    setIsScenarioMenuOpen(false);
    selectScenario(scenarioId);
  };

  const latestMessage = messages[messages.length - 1];
  const scoreDotClass = zone ? BAND_DOT_CLASS[zone] ?? 'bg-slate-400' : 'bg-slate-400';

  const renderScoreButtons = (compact = false) => (
    <div className="space-y-2">
      <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-11">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((value) => {
          const isSelected = score === value && !isStale;
          const toneClass =
            value >= 7
              ? 'border-rose-200/80 bg-rose-50/80 text-rose-800 hover:bg-rose-100'
              : value >= 4
                ? 'border-amber-200/80 bg-amber-50/80 text-amber-800 hover:bg-amber-100'
                : 'border-emerald-200/80 bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100';
          return (
            <button
              key={value}
              type="button"
              onClick={() => handleChooseScore(value)}
              aria-label={`Set fatigue score to ${value}`}
              aria-pressed={isSelected}
              className={`min-h-11 rounded-xl border text-xs font-bold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)] focus-visible:ring-offset-2 ${toneClass} ${isSelected ? 'ring-2 ring-slate-900/35' : ''}`}
            >
              {value}
            </button>
          );
        })}
      </div>
      {!compact && (
        <p className="text-xs text-slate-500">
          0 means no fatigue and 10 means the worst fatigue.
        </p>
      )}
    </div>
  );

  return (
    <div className="mx-auto flex h-[100dvh] max-w-2xl flex-col bg-[color:var(--color-bg)] text-[color:var(--color-text)]">
      <header className="sticky top-0 z-30 shrink-0 border-b border-slate-200/80 bg-[color:var(--color-bg)]/95 px-4 py-2.5 backdrop-blur-xs">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1">
          <div className="relative" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => {
                dismissHint();
                setIsScorePickerOpen(false);
                setIsMoreMenuOpen((open) => !open);
                setConfirmingClearData(false);
              }}
              aria-label="Open Fit for Cancer menu"
              aria-haspopup="menu"
              aria-expanded={isMoreMenuOpen}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-200/60 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)] focus-visible:ring-offset-2"
            >
              <BrandLockup compact markOnly variant="light" className="size-8" />
              <ChevronDown size={14} aria-hidden="true" />
            </button>

            {showHint && (
              <div
                role="status"
                data-testid="logo-menu-hint"
                className="athena-logo-hint absolute left-0 top-full z-40 mt-2 w-64"
              >
                <span
                  aria-hidden="true"
                  className="absolute -top-[13px] left-[13px] block text-base leading-none text-neon-blue drop-shadow-[0_-1px_0_rgba(26,40,33,0.15)]"
                >
                  ▲
                </span>
                <div className="flex items-center gap-1 rounded-xl bg-neon-blue pl-3 text-xs font-semibold leading-snug text-neon-dark shadow-lg ring-1 ring-neon-dark/15">
                  <span className="py-2">Tap the logo anytime for Resources, Food, Movement &amp; exports.</span>
                  <button
                    type="button"
                    aria-label="Dismiss menu hint"
                    className="min-h-11 min-w-11 shrink-0 rounded-xl text-base font-bold text-neon-dark hover:bg-neon-dark/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon-dark"
                    onClick={dismissHint}
                  >
                    ×
                  </button>
                </div>
              </div>
            )}
            {isMoreMenuOpen && (
              <div
                role="menu"
                aria-label="Conversation options"
                className="absolute left-0 top-full z-40 mt-1.5 max-h-[75dvh] w-72 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"
              >
                <p className="px-3 py-1 text-xs text-slate-500">Browse &amp; Support</p>
                {([
                  ['/resources', 'Australian Resources', BookOpen],
                  ['/nutrition', 'Browse Food', ChefHat],
                  ['/exercise', 'Browse Movement', Footprints],
                ] as const).map(([to, label, Icon]) => (
                  <Link key={to} to={to} role="menuitem" onClick={() => setIsMoreMenuOpen(false)} className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm hover:bg-slate-100">
                    <Icon size={16} aria-hidden="true" />{label}
                  </Link>
                ))}
                <p className="px-3 py-1 text-xs text-slate-500">Conversation &amp; Data</p>
                <button
                  type="button"
                  role="menuitem"
                  disabled={messages.length === 0}
                  onClick={() => {
                    exportConversationAsText(messages);
                    setIsMoreMenuOpen(false);
                  }}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)]"
                >
                  <Download className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>Download chat transcript (.txt)</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={generatingPdf}
                  onClick={() => {
                    handleGeneratePdf();
                    setIsMoreMenuOpen(false);
                  }}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)]"
                >
                  <FileText className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>{generatingPdf ? 'Generating PDF…' : 'Carer summary PDF'}</span>
                </button>

                <div className="my-1.5 border-t border-slate-100" aria-hidden="true" />

                <p className="px-3 py-1 text-xs text-slate-500">Project</p>
                <Link
                  to="/about"
                  role="menuitem"
                  onClick={() => setIsMoreMenuOpen(false)}
                  className="flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)]"
                >
                  <Info size={16} className="mr-2.5" />About Fit for Cancer
                </Link>

                <Link
                  to="/support"
                  role="menuitem"
                  onClick={() => setIsMoreMenuOpen(false)}
                  className="grid grid-cols-[16px_1fr] items-center gap-x-2.5 rounded-xl px-3 py-2 text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)]"
                >
                  <Heart size={16} /><span className="block text-sm font-medium">Support Fit for Cancer</span>
                  <span className="col-start-2 block text-xs text-slate-500">
                    Helps keep the app free · not treatment support
                  </span>
                </Link>

                <div className="my-1.5 border-t border-slate-100" aria-hidden="true" />

                <p className="px-3 py-1 text-xs text-slate-500">Privacy</p>
                {!confirmingClearData ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setConfirmingClearData(true)}
                    className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium text-rose-700 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>Clear Saved Browser Data</span>
                  </button>
                ) : (
                  <div className="rounded-xl bg-rose-50/70 p-3">
                    <p className="text-xs leading-relaxed text-slate-700">
                      This clears this chat, any unsent draft, and your current check-in score.
                    </p>
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleConfirmClearData}
                        className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-rose-700 px-3 text-xs font-semibold text-white hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
                      >
                        Clear data
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingClearData(false)}
                        className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          <h1 className="text-lg font-bold text-slate-900">Athena</h1>
          <div ref={bankRef} className="relative justify-self-end">
            <button className="flex min-h-11 items-center gap-1 rounded-xl px-1 text-xs font-semibold" aria-expanded={isScorePickerOpen}
              aria-label={score === null ? 'Energy Bank' : `Energy Bank, ${isStale ? 'previously' : 'currently'} ${score} out of 10`}
              onClick={() => {
                dismissHint();
                setIsMoreMenuOpen(false);
                setConfirmingClearData(false);
                setInlinePicker(false);
                setIsScorePickerOpen(!isScorePickerOpen);
              }}>
              Energy Bank
              {score !== null && <><span className={`size-2 rounded-full ${isStale ? 'bg-slate-400' : scoreDotClass}`} />{isStale ? 'Old' : score}</>}
            </button>
            {isScorePickerOpen && (
              <div role="region" aria-label="Energy Bank check-in" className="absolute right-0 top-full z-40 w-72 max-h-[75dvh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-700">
                    {isStale && staleLabel ? staleLabel : score === null ? 'How is your fatigue today?' : `Current fatigue · ${score}/10`}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setIsScorePickerOpen(false);
                      bankRef.current?.querySelector('button')?.focus();
                    }}
                    className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-xs font-medium text-slate-500 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)]"
                  >
                    Done
                  </button>
                </div>
                {renderScoreButtons()}
                {isStale && score !== null && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        confirmStaleScore();
                        setIsScorePickerOpen(false);
                      }}
                      className="inline-flex min-h-11 items-center rounded-xl bg-[color:var(--color-nav)] px-3.5 text-xs font-semibold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)]"
                    >
                      Confirm {score}/10
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        skipCheckIn();
                        setIsScorePickerOpen(false);
                      }}
                      className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-nav)]"
                    >
                      Skip for now
                    </button>
                  </div>
                )}
                <Link to="/energy-bank" className="mt-3 block border-t pt-3 text-sm underline">View Energy Bank history</Link>
              </div>
            )}
          </div>
        </div>
      </header>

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

                  {!isScorePickerOpen && isStale && staleLabel && score !== null && (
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
