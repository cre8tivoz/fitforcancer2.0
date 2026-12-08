import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  Download,
  FileText,
  MessageSquarePlus,
  Trash2,
} from 'lucide-react';
import BrandLockup from '../BrandLockup';
import { LOGO_MENU_ITEM_CLASS, LogoMenuBrowseGroup, LogoMenuProjectGroup } from '../LogoMenu';
import FatigueScoreButtons from './FatigueScoreButtons';
import { AlertDialog } from '@base-ui/react/alert-dialog';
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from '@/components/ui/menu';
import { ZoneDot, zoneFromLegacy } from '@/components/ui/zone-dot';
import type { CancerTypeOption } from '../../types';
import { CANCER_TYPE_LABELS, CANCER_TYPE_OPTIONS } from '../../utils/cancerType';
import type { FatigueZone } from '../../utils/fatigueScore';

/** How long the bright logo-menu hint stays before fading on its own. */
const LOGO_HINT_DURATION_MS = 10_000;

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
  const bankRef = useRef<HTMLDivElement>(null);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [confirmingClearData, setConfirmingClearData] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const cancelClearRef = useRef<HTMLButtonElement>(null);

  // The logo menu is a Base UI Menu (outside click, Escape and focus return are built in).
  // The Energy Bank check-in is a plain disclosure, so it keeps its own dismissal handling.
  useEffect(() => {
    if (!isScorePickerOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!bankRef.current?.contains(event.target as Node)) onScorePickerOpenChange(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      bankRef.current?.querySelector('button')?.focus();
      onScorePickerOpenChange(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isScorePickerOpen, onScorePickerOpenChange]);

  const closeMenu = () => {
    setIsMoreMenuOpen(false);
  };

  const handleMenuOpenChange = (open: boolean) => {
    setIsMoreMenuOpen(open);
    if (open) {
      dismissHint();
      onHeaderInteraction?.();
      onScorePickerOpenChange(false);
    }
  };

  const scoreZone = zone ? zoneFromLegacy(zone) : null;

  return (
    <header className="sticky top-0 z-30 shrink-0 border-b border-slate-200/80 bg-[color:var(--color-brand-cream)]/95 px-4 py-2.5 backdrop-blur-xs">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1">
        <div className="relative">
          <Menu open={isMoreMenuOpen} onOpenChange={handleMenuOpenChange}>
            <MenuTrigger
              ref={menuTriggerRef}
              aria-label="Open Fit for Cancer menu"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-200/60 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <BrandLockup compact markOnly variant="light" className="size-8" />
              <ChevronDown size={14} aria-hidden="true" />
            </MenuTrigger>
            <MenuPopup
              align="start"
              sideOffset={6}
              aria-label="Conversation options"
              className="w-72 max-w-[calc(100vw-2rem)] rounded-2xl bg-white"
            >
              <LogoMenuBrowseGroup />
              <MenuSeparator />
              <MenuGroup>
                <MenuGroupLabel>Conversation &amp; Data</MenuGroupLabel>
                <MenuItem
                  disabled={!canDownloadTranscript}
                  onClick={onDownloadTranscript}
                  className={LOGO_MENU_ITEM_CLASS}
                >
                  <Download className="size-4 text-muted-foreground" aria-hidden />
                  <span>Download chat transcript (.txt)</span>
                </MenuItem>
                <MenuItem disabled={generatingPdf} onClick={onCarerPdf} className={LOGO_MENU_ITEM_CLASS}>
                  <FileText className="size-4 text-muted-foreground" aria-hidden />
                  <span>{generatingPdf ? 'Generating PDF…' : 'Carer summary PDF'}</span>
                </MenuItem>
                {onStartNewConversation && (
                  <MenuItem
                    disabled={!canStartNewConversation}
                    onClick={onStartNewConversation}
                    className={LOGO_MENU_ITEM_CLASS}
                  >
                    <MessageSquarePlus className="size-4 text-muted-foreground" aria-hidden />
                    <span>Start a new conversation</span>
                  </MenuItem>
                )}
              </MenuGroup>
              <MenuSeparator />
              <LogoMenuProjectGroup />
              <MenuSeparator />
              <MenuGroup>
                <MenuGroupLabel>Privacy</MenuGroupLabel>
                <MenuItem
                  onClick={() => setConfirmingClearData(true)}
                  className={`${LOGO_MENU_ITEM_CLASS} text-rose-700 data-highlighted:text-rose-700`}
                >
                  <Trash2 className="size-4" aria-hidden />
                  <span>Clear Saved Browser Data</span>
                </MenuItem>
              </MenuGroup>
            </MenuPopup>
          </Menu>

          {/* A separate alert dialog, outside the menu's keyboard scope, so Tab and
              Shift+Tab move between Cancel and Clear data. Cancel gets focus first. */}
          <AlertDialog.Root open={confirmingClearData} onOpenChange={setConfirmingClearData}>
            <AlertDialog.Portal>
              <AlertDialog.Backdrop className="fixed inset-0 z-[120] bg-black/20" />
              <AlertDialog.Popup
                initialFocus={cancelClearRef}
                finalFocus={menuTriggerRef}
                className="fixed left-1/2 top-1/2 z-[121] w-[min(22rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-popover p-5 text-popover-foreground shadow-xl"
              >
                <AlertDialog.Title className="text-base font-semibold text-foreground">
                  Clear saved browser data?
                </AlertDialog.Title>
                <AlertDialog.Description className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {clearDataDescription}
                </AlertDialog.Description>
                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmingClearData(false);
                      onScorePickerOpenChange(false);
                      onClearSavedData();
                    }}
                    className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-rose-700 px-3 text-sm font-semibold text-white hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    Clear data
                  </button>
                  <AlertDialog.Close
                    ref={cancelClearRef}
                    className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Cancel
                  </AlertDialog.Close>
                </div>
              </AlertDialog.Popup>
            </AlertDialog.Portal>
          </AlertDialog.Root>

          {showHint && (
            <div
              role="status"
              data-testid="logo-menu-hint"
              className="athena-logo-hint absolute left-0 top-full z-40 mt-2 w-64"
            >
              <span
                aria-hidden="true"
                className="absolute -top-1 left-[19px] block size-3 rotate-45 rounded-[2px] bg-brand-lime"
              />
              <div className="relative flex items-center gap-1 rounded-xl bg-brand-lime pl-3 text-xs font-semibold leading-snug text-brand-ink shadow-lg ring-1 ring-brand-ink/15">
                <span className="py-2">Tap the logo anytime for Resources, Food, Movement &amp; exports.</span>
                <button
                  type="button"
                  aria-label="Dismiss menu hint"
                  className="min-h-11 min-w-11 shrink-0 rounded-xl text-base font-bold text-brand-ink hover:bg-brand-ink/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={dismissHint}
                >
                  ×
                </button>
              </div>
            </div>
          )}
        </div>
        <h1 className="text-lg font-bold text-slate-900">Athena</h1>
        <div ref={bankRef} className="relative justify-self-end">
          <button className="flex min-h-11 items-center gap-1.5 rounded-xl px-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-expanded={isScorePickerOpen}
            aria-label={score === null ? 'Energy Bank' : `Energy Bank, ${isStale ? 'previously' : 'currently'} ${score} out of 10`}
            onClick={() => {
              dismissHint();
              closeMenu();
              onHeaderInteraction?.();
              onScorePickerOpenChange(!isScorePickerOpen);
            }}>
            Energy Bank
            {score !== null && (
              <>
                {isStale || !scoreZone ? (
                  <span aria-hidden="true" className="size-2.5 rounded-full bg-slate-400" />
                ) : (
                  <ZoneDot zone={scoreZone} showLabel={false} className="gap-0" />
                )}
                <span>{isStale ? 'Old' : score}</span>
              </>
            )}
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
                      className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-xs font-medium text-slate-500 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      Done
                    </button>
                  </div>
                  <select
                    id="energy-bank-cancer-type"
                    aria-label="Cancer type"
                    value={cancerType ?? ''}
                    onChange={(event) => onSelectCancerType((event.target.value as CancerTypeOption | '') || undefined)}
                    className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base sm:text-xs font-medium text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                    className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-xs font-medium text-slate-500 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                    className="inline-flex min-h-11 items-center rounded-xl bg-[color:var(--color-brand-ink)] px-3.5 text-xs font-semibold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Confirm {score}/10
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSkipCheckIn();
                      onScorePickerOpenChange(false);
                    }}
                    className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
