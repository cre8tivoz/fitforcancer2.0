import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  ChefHat,
  ChevronDown,
  Download,
  FileText,
  Footprints,
  Heart,
  Info,
  MessageSquarePlus,
  Trash2,
} from 'lucide-react';
import BrandLockup from '../BrandLockup';
import FatigueScoreButtons from './FatigueScoreButtons';
import type { CancerTypeOption } from '../../types';
import { CANCER_TYPE_LABELS, CANCER_TYPE_OPTIONS } from '../../utils/cancerType';
import type { FatigueZone } from '../../utils/fatigueScore';

/** How long the bright logo-menu hint stays before fading on its own. */
const LOGO_HINT_DURATION_MS = 10_000;

const BAND_DOT_CLASS: Record<string, string> = {
  '🟢 Green': 'bg-emerald-500',
  '🟡 Yellow': 'bg-amber-500',
  '🔴 Red': 'bg-rose-500',
};

export interface AthenaHeaderProps {
  score: number | null;
  zone: FatigueZone | null;
  isStale: boolean;
  staleLabel: string | null;
  onChooseScore: (score: number) => void;
  onConfirmStaleScore: () => void;
  onSkipCheckIn: () => void;
  isScorePickerOpen: boolean;
  onScorePickerOpenChange: (open: boolean) => void;
  /** Optional cancer type state for the Energy Bank check-in popover. */
  cancerType?: CancerTypeOption;
  onSelectCancerType?: (cancerType: CancerTypeOption | undefined) => void;
  /** Called whenever the logo menu or Energy Bank opens (to collapse inline pickers). */
  onHeaderInteraction?: () => void;
  canDownloadTranscript: boolean;
  onDownloadTranscript: () => void;
  onCarerPdf: () => void;
  generatingPdf: boolean;
  /** Runs after the person confirms "Clear data". */
  onClearSavedData: () => void;
  clearDataDescription: string;
  /** Optional "Start a new conversation" item. */
  onStartNewConversation?: () => void;
  canStartNewConversation?: boolean;
  /** From useLogoMenuHint: the once-per-tab lime hint pointing at the logo. */
  showHint: boolean;
  onDismissHint: () => void;
}

/**
 * Once-per-tab hint for the logo menu. It fades after ten seconds, or closes
 * on ×, a menu tap or typing. The dismissal is remembered for this tab only.
 */
export const useLogoMenuHint = (storageKey: string) => {
  const [showHint, setShowHint] = useState(() => {
    try { return !sessionStorage.getItem(storageKey); }
    catch { return true; }
  });

  const dismissHint = useCallback(() => {
    setShowHint(false);
    try { sessionStorage.setItem(storageKey, '1'); }
    catch { /* The hint still dismisses when storage is unavailable. */ }
  }, [storageKey]);

  useEffect(() => {
    if (!showHint) return;
    const timer = window.setTimeout(dismissHint, LOGO_HINT_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [showHint, dismissHint]);

  return { showHint, dismissHint };
};

const MENU_ITEM_CLASS =
  'flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)]';

/**
 * The three-element Athena header: Fit for Cancer logomark menu · Athena ·
 * Energy Bank popover. Used by the Athena home screen (/ and /assistant).
 */
const AthenaHeader: React.FC<AthenaHeaderProps> = ({
  score,
  zone,
  isStale,
  staleLabel,
  onChooseScore,
  onConfirmStaleScore,
  onSkipCheckIn,
  isScorePickerOpen,
  onScorePickerOpenChange,
  cancerType,
  onSelectCancerType,
  onHeaderInteraction,
  canDownloadTranscript,
  onDownloadTranscript,
  onCarerPdf,
  generatingPdf,
  onClearSavedData,
  clearDataDescription,
  onStartNewConversation,
  canStartNewConversation = false,
  showHint,
  onDismissHint: dismissHint,
}) => {
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const bankRef = useRef<HTMLDivElement>(null);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [confirmingClearData, setConfirmingClearData] = useState(false);

  useEffect(() => {
    if (!isMoreMenuOpen && !isScorePickerOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (isScorePickerOpen && !bankRef.current?.contains(target)) onScorePickerOpenChange(false);
      if (isMoreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setIsMoreMenuOpen(false);
        setConfirmingClearData(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (isScorePickerOpen) {
        bankRef.current?.querySelector('button')?.focus();
        onScorePickerOpenChange(false);
      }
      if (isMoreMenuOpen) {
        setIsMoreMenuOpen(false);
        setConfirmingClearData(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMoreMenuOpen, isScorePickerOpen, onScorePickerOpenChange]);

  const closeMenu = () => {
    setIsMoreMenuOpen(false);
    setConfirmingClearData(false);
  };

  const scoreDotClass = zone ? BAND_DOT_CLASS[zone] ?? 'bg-slate-400' : 'bg-slate-400';

  return (
    <header className="sticky top-0 z-30 shrink-0 border-b border-slate-200/80 bg-[color:var(--color-brand-cream)]/95 px-4 py-2.5 backdrop-blur-xs">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1">
        <div className="relative" ref={moreMenuRef}>
          <button
            type="button"
            onClick={() => {
              dismissHint();
              onHeaderInteraction?.();
              onScorePickerOpenChange(false);
              setIsMoreMenuOpen((open) => !open);
              setConfirmingClearData(false);
            }}
            aria-label="Open Fit for Cancer menu"
            aria-haspopup="menu"
            aria-expanded={isMoreMenuOpen}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-200/60 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)] focus-visible:ring-offset-2"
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
                className="absolute -top-[13px] left-[13px] block text-base leading-none text-brand-lime drop-shadow-[0_-1px_0_rgba(26,40,33,0.15)]"
              >
                ▲
              </span>
              <div className="flex items-center gap-1 rounded-xl bg-brand-lime pl-3 text-xs font-semibold leading-snug text-brand-ink shadow-lg ring-1 ring-brand-ink/15">
                <span className="py-2">Tap the logo anytime for Resources, Food, Movement &amp; exports.</span>
                <button
                  type="button"
                  aria-label="Dismiss menu hint"
                  className="min-h-11 min-w-11 shrink-0 rounded-xl text-base font-bold text-brand-ink hover:bg-brand-ink/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ink"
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
                <Link key={to} to={to} role="menuitem" onClick={closeMenu} className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm hover:bg-slate-100">
                  <Icon size={16} aria-hidden="true" />{label}
                </Link>
              ))}
              <p className="px-3 py-1 text-xs text-slate-500">Conversation &amp; Data</p>
              <button
                type="button"
                role="menuitem"
                disabled={!canDownloadTranscript}
                onClick={() => {
                  onDownloadTranscript();
                  closeMenu();
                }}
                className={MENU_ITEM_CLASS}
              >
                <Download className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <span>Download chat transcript (.txt)</span>
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={generatingPdf}
                onClick={() => {
                  onCarerPdf();
                  closeMenu();
                }}
                className={MENU_ITEM_CLASS}
              >
                <FileText className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <span>{generatingPdf ? 'Generating PDF…' : 'Carer summary PDF'}</span>
              </button>

              {onStartNewConversation && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={!canStartNewConversation}
                  onClick={() => {
                    onStartNewConversation();
                    closeMenu();
                  }}
                  className={MENU_ITEM_CLASS}
                >
                  <MessageSquarePlus className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>Start a new conversation</span>
                </button>
              )}

              <div className="my-1.5 border-t border-slate-100" aria-hidden="true" />

              <p className="px-3 py-1 text-xs text-slate-500">Project</p>
              <Link
                to="/about"
                role="menuitem"
                onClick={closeMenu}
                className="flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)]"
              >
                <Info size={16} className="mr-2.5" />About Fit for Cancer
              </Link>

              <Link
                to="/support"
                role="menuitem"
                onClick={closeMenu}
                className="grid grid-cols-[16px_1fr] items-center gap-x-2.5 rounded-xl px-3 py-2 text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)]"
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
                  <p className="text-xs leading-relaxed text-slate-700">{clearDataDescription}</p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        closeMenu();
                        onScorePickerOpenChange(false);
                        onClearSavedData();
                      }}
                      className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-rose-700 px-3 text-xs font-semibold text-white hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
                    >
                      Clear data
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingClearData(false)}
                      className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)]"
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
              closeMenu();
              onHeaderInteraction?.();
              onScorePickerOpenChange(!isScorePickerOpen);
            }}>
            Energy Bank
            {score !== null && <><span className={`size-2 rounded-full ${isStale ? 'bg-slate-400' : scoreDotClass}`} />{isStale ? 'Old' : score}</>}
          </button>
          {isScorePickerOpen && (
            <div role="region" aria-label="Energy Bank check-in" className="absolute right-0 top-full z-40 w-72 max-h-[75dvh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl">
              {onSelectCancerType && (
                <div className="mb-3 border-b border-slate-100 pb-3">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label htmlFor="energy-bank-cancer-type" className="text-xs font-semibold text-slate-700">
                      {cancerType ? `Cancer type · ${CANCER_TYPE_LABELS[cancerType]}` : 'Cancer type'}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        onScorePickerOpenChange(false);
                        bankRef.current?.querySelector('button')?.focus();
                      }}
                      className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-xs font-medium text-slate-500 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)]"
                    >
                      Done
                    </button>
                  </div>
                  <select
                    id="energy-bank-cancer-type"
                    aria-label="Cancer type"
                    value={cancerType ?? ''}
                    onChange={(event) => onSelectCancerType((event.target.value as CancerTypeOption | '') || undefined)}
                    className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base sm:text-xs font-medium text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)]"
                  >
                    <option value="">Select a cancer type</option>
                    {CANCER_TYPE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-700">
                  {isStale && staleLabel ? staleLabel : score === null ? 'How is your fatigue today?' : `Current fatigue · ${score}/10`}
                </p>
                {!onSelectCancerType && (
                  <button
                    type="button"
                    onClick={() => {
                      onScorePickerOpenChange(false);
                      bankRef.current?.querySelector('button')?.focus();
                    }}
                    className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-xs font-medium text-slate-500 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)]"
                  >
                    Done
                  </button>
                )}
              </div>
              <FatigueScoreButtons
                score={score}
                isStale={isStale}
                onChoose={(value) => {
                  onChooseScore(value);
                  onScorePickerOpenChange(false);
                }}
              />
              {isStale && score !== null && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onConfirmStaleScore();
                      onScorePickerOpenChange(false);
                    }}
                    className="inline-flex min-h-11 items-center rounded-xl bg-[color:var(--color-brand-ink)] px-3.5 text-xs font-semibold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)]"
                  >
                    Confirm {score}/10
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSkipCheckIn();
                      onScorePickerOpenChange(false);
                    }}
                    className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)]"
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
  );
};

export default AthenaHeader;
