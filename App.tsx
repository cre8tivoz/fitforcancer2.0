import React, { useCallback, useEffect, useState } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation, Link, Outlet } from 'react-router-dom';
import { AppTab, Recipe } from './types';
import BrandLockup from './components/BrandLockup';
import { ErrorBoundary } from './components/ErrorBoundary';
import ExercisePage from './components/ExercisePage';
import NutritionPage from './components/NutritionPage';
import AthenaAssistantPage from './components/AthenaAssistantPage';
import {
  DAILY_CHECKIN_STORAGE_KEY,
  EMPTY_FATIGUE_STATE,
  FATIGUE_STATE_STORAGE_KEYS,
  FatigueState,
  broadcastSavedDataClear,
  isSavedDataClearEvent,
  nextPostClearTimestamp,
  useFatigueState,
} from './hooks/useFatigueState';
import { clearAthenaSessionRecovery, useAthenaSession } from './hooks/useAthenaSession';
import { usePwaUpdate } from './hooks/usePwaUpdate';
import { HOME_ENTRY, athenaPathFor } from './utils/homeEntry';
import {
  clearCancerTypePromptDismissed,
  clearEnergyHistory,
  clearPatientContext,
  saveDailyCheckIn,
} from './utils/patientContextStorage';
import { getFatigueZone } from './utils/fatigueScore';
import {
  clearAnalyticsLocalState,
  trackAthenaCheckInCompleted,
  trackPageView,
  trackRepeatAthenaCheckInIfReached,
} from './utils/analytics';
import { BarChart3, BookOpen, ChartColumnIncreasing, Dumbbell, Heart, House, Info, Menu, MessageSquare, UtensilsCrossed, X } from 'lucide-react';

const EnergyBank = React.lazy(() => import('./components/EnergyBank'));
const Resources = React.lazy(() => import('./components/Resources'));
const AboutPage = React.lazy(() => import('./components/AboutPage'));
const SupportPage = React.lazy(() => import('./components/SupportPage'));
const DataRoadmapPage = React.lazy(() => import('./components/DataRoadmapPage'));
const BaselinePage = React.lazy(() => import('./components/BaselinePage'));
// Only rendered when the home entry switch is set back to 'legacy'.
const HomePage = React.lazy(() => import('./components/HomePage'));

const ATHENA_PATH = athenaPathFor(HOME_ENTRY);

const TAB_PATHS: Record<AppTab, string> = {
  [AppTab.HOME]: '/',
  [AppTab.EXERCISE]: '/exercise',
  [AppTab.NUTRITION]: '/nutrition',
  [AppTab.ENERGY_BANK]: '/energy-bank',
  [AppTab.ASSISTANT]: ATHENA_PATH,
  [AppTab.RESOURCES]: '/resources',
};

const athenaNavItem = { to: ATHENA_PATH, label: 'ATHENA', description: 'Your treatment-day companion', icon: MessageSquare };
const legacyHomeNavItem = { to: '/', label: 'Home', description: 'Today at a glance', icon: House };

/** With Athena at `/`, the old Home tab and the ATHENA tab become one link. */
const mobileNavItems = [
  ...(HOME_ENTRY === 'legacy' ? [legacyHomeNavItem] : [athenaNavItem]),
  { to: '/exercise', label: 'Movement', description: 'Energy-aware movement', icon: Dumbbell },
  { to: '/nutrition', label: 'Nutrition', description: 'Low-effort food ideas', icon: UtensilsCrossed },
  { to: '/energy-bank', label: 'Energy Bank', description: 'See your recent check-ins', icon: ChartColumnIncreasing },
  ...(HOME_ENTRY === 'legacy' ? [athenaNavItem] : []),
  { to: '/resources', label: 'Resources', description: 'Evidence, support and privacy', icon: BookOpen },
];

const navItems = mobileNavItems.map(({ to, label }) => ({ to, label: label === 'Movement' ? 'Exercise' : label }));

const mobileSecondaryNavItems = [
  { to: '/about', label: 'About', description: 'Why Fit For Cancer exists', icon: Info },
  { to: '/data', label: 'Data & Roadmap', description: 'Usage, plans and developer notes', icon: BarChart3 },
  { to: '/support', label: 'Support Fit For Cancer', description: 'Help keep the app free', icon: Heart },
];

const CONTROL_FOCUS_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--color-brand-cream)]';

/**
 * Sends old /assistant bookmarks to Athena at `/`. The session lives above the
 * routes, so the conversation and any unsent draft come along unchanged.
 */
const RedirectToAthena: React.FC = () => {
  const location = useLocation();
  return <Navigate to={{ pathname: '/', search: location.search, hash: location.hash }} replace />;
};

const Layout: React.FC = () => {
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    setIsMobileMenuOpen(false);
    trackPageView(location.pathname);
  }, [location.pathname]);

  const renderMobileNavItem = ({ to, label, description, icon: Icon }: (typeof mobileNavItems)[number] | (typeof mobileSecondaryNavItems)[number]) => {
    const isCurrent = location.pathname === to;
    return (
      <Link
        key={to}
        to={to}
        onClick={() => setIsMobileMenuOpen(false)}
        aria-current={isCurrent ? 'page' : undefined}
        className={`flex min-h-14 items-center gap-3 rounded-xl px-3 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-lime ${isCurrent ? 'bg-brand-lime text-brand-ink' : 'text-white hover:bg-white/10'}`}
      >
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${isCurrent ? 'bg-brand-ink/10' : 'bg-white/10'}`}>
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 text-left">
          <span className="block text-sm font-bold">{label}</span>
          <span className={`block text-xs ${isCurrent ? 'text-brand-ink/70' : 'text-white/55'}`}>{description}</span>
        </span>
      </Link>
    );
  };

  return (
    <div className="min-h-screen flex flex-col max-w-4xl mx-auto px-4 sm:px-6 pb-6">
      <nav className="sticky top-0 z-50 bg-[color:var(--color-brand-ink)] backdrop-blur-md border-b border-white/10 shadow-sm">
        <div className="flex items-center justify-between px-4 sm:px-8 py-3 sm:py-4">
          <Link
            to="/"
            onClick={() => setIsMobileMenuOpen(false)}
            className={`flex items-center gap-3 ${CONTROL_FOCUS_CLASS}`}
            aria-label="Fit For Cancer home"
          >
            <BrandLockup compact variant="dark" className="h-10 w-auto max-w-[190px]" />
          </Link>

          <div className="hidden sm:flex bg-white/5 p-1 rounded-full border border-white/10">
            {navItems.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                className={`inline-flex min-h-11 items-center px-4 py-2 rounded-full text-sm font-semibold transition-all ${location.pathname === to ? 'bg-brand-lime text-brand-ink shadow-lg shadow-brand-lime/20' : 'text-white/75 hover:text-white hover:bg-white/10'} ${CONTROL_FOCUS_CLASS}`}
              >
                {label}
              </Link>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsMobileMenuOpen((open) => !open)}
            className="sm:hidden inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-lime focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--color-brand-ink)]"
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-navigation-menu"
            aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {isMobileMenuOpen && (
          <div id="mobile-navigation-menu" className="sm:hidden border-t border-white/10 px-3 pb-3 pt-2">
            <div className="grid grid-cols-1 gap-1 rounded-2xl bg-white/5 p-2">
              {mobileNavItems.map(renderMobileNavItem)}
              <div className="my-1 border-t border-white/10" aria-hidden="true" />
              {mobileSecondaryNavItems.map(renderMobileNavItem)}
            </div>
          </div>
        )}
      </nav>

      <main className="flex-1 py-4">
        <Outlet />
      </main>

      <footer className="mt-12 mb-8 p-8 bg-slate-50 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex flex-col items-center gap-6">
          <BrandLockup variant="light" className="w-64 max-w-full h-auto" />
          <div className="flex flex-wrap justify-center gap-x-5 gap-y-3 text-sm font-semibold">
            <Link to="/resources" className={CONTROL_FOCUS_CLASS}>Evidence & Resources</Link>
            <Link to="/about" className={CONTROL_FOCUS_CLASS}>About</Link>
            <Link to="/data" className={CONTROL_FOCUS_CLASS}>Data & Roadmap</Link>
            <Link to="/support" className={CONTROL_FOCUS_CLASS}>Support Fit For Cancer</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};

const App: React.FC = () => {
  const { state: fatigueState, setState: setFatigueState, hasHydrated: fatigueStateHydrated } = useFatigueState();
  // Lifted above the routes so the transcript, draft and any held request
  // survive visiting Resources, Food, Movement or Energy Bank and coming back.
  const athenaSession = useAthenaSession();
  const resetAthenaSession = athenaSession.reset;
  const location = useLocation();
  const [exerciseZoneFilter, setExerciseZoneFilter] = useState<'🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All' | null>(null);
  const [recipeZoneFilter, setRecipeZoneFilter] = useState<'🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All' | null>(null);
  const [recipeSearchQuery, setRecipeSearchQuery] = useState('');
  const [recipeCategoryFilter, setRecipeCategoryFilter] = useState<Recipe['category'] | 'All'>('All');
  const [energyHistoryRefreshKey, setEnergyHistoryRefreshKey] = useState(0);

  // `storage` events fire in other same-origin tabs, not in the tab that
  // performed the write. A clear in another tab (Clear Saved Browser Data on
  // any page) wipes this tab's chat and its tab-only recovery snapshot too.
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (!isSavedDataClearEvent(event)) return;
      resetAthenaSession();
      clearAthenaSessionRecovery();
      setEnergyHistoryRefreshKey((current) => current + 1);
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [resetAthenaSession]);

  const onExerciseZoneFilterChange = useCallback((zone: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All') => {
    setExerciseZoneFilter((prev) => prev === zone ? null : zone);
  }, []);

  /**
   * The single Energy Bank write path. Only intentional current-state
   * check-ins call this (a tap in the Energy Bank popover or chat, or a clear
   * "my fatigue is 6" turn); callers key it by turn so retries never repeat it.
   */
  const recordFatigueCheckIn = useCallback((score: number) => {
    const recordedAt = nextPostClearTimestamp();
    setFatigueState((current) => ({
      ...current,
      score,
      zone: getFatigueZone(score),
      exerciseZoneFilter: null,
      recipeZoneFilter: null,
      hasLoggedDailyCheckIn: true,
      recordedAt,
    }));
    saveDailyCheckIn(score, '', recordedAt);
    trackAthenaCheckInCompleted();
    trackRepeatAthenaCheckInIfReached();
    window.sessionStorage.setItem(DAILY_CHECKIN_STORAGE_KEY, 'true');
    window.localStorage.setItem(DAILY_CHECKIN_STORAGE_KEY, 'true');
    setEnergyHistoryRefreshKey((current) => current + 1);
  }, [setFatigueState]);

  /** Returns false when other tabs could not all be told to clear. */
  const clearSavedData = useCallback((): boolean => {
    // Cancel any streaming reply first so nothing lands after the clear.
    resetAthenaSession();
    clearAthenaSessionRecovery();
    clearPatientContext();
    clearCancerTypePromptDismissed();
    clearEnergyHistory();
    clearAnalyticsLocalState();

    FATIGUE_STATE_STORAGE_KEYS.forEach((key) => {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    });
    const reachedEveryTab = broadcastSavedDataClear();

    setFatigueState(EMPTY_FATIGUE_STATE);
    setExerciseZoneFilter(null);
    setRecipeZoneFilter(null);
    setEnergyHistoryRefreshKey((current) => current + 1);
    return reachedEveryTab;
  }, [resetAthenaSession, setFatigueState]);

  // A new app version only takes over when nothing would be lost: Athena's
  // welcome screen with no conversation and no unsent draft. Otherwise it
  // waits, and starts the next time the app is fully closed and reopened.
  usePwaUpdate(
    location.pathname === ATHENA_PATH
      && athenaSession.messages.length === 0
      && !athenaSession.input.trim(),
  );

  const athenaPage = (
    <AthenaAssistantPage
      session={athenaSession}
      fatigueState={fatigueState}
      fatigueStateHydrated={fatigueStateHydrated}
      setFatigueState={setFatigueState}
      recordFatigueCheckIn={recordFatigueCheckIn}
      onClearSavedData={clearSavedData}
    />
  );

  return (
    <ErrorBoundary>
      <Routes>
        <Route path="/baseline" element={<React.Suspense fallback={<div className="min-h-screen bg-[color:var(--color-brand-cream)] p-8">Loading…</div>}><BaselinePage /></React.Suspense>} />
        {/* Athena renders on its own, outside the older six-tab Layout, so it
            is never double-wrapped. HOME_ENTRY (utils/homeEntry.ts) decides
            whether it lives at / or, as before Stage 4, at /assistant. */}
        {HOME_ENTRY === 'athena' ? (
          <>
            <Route path="/" element={athenaPage} />
            <Route path="/assistant" element={<RedirectToAthena />} />
          </>
        ) : (
          <Route path="/assistant" element={athenaPage} />
        )}
        <Route element={<Layout />}>
          {HOME_ENTRY === 'legacy' && (
            <Route path="/" element={<HomePageContainer fatigueState={fatigueState} />} />
          )}
          <Route
            path="/exercise"
            element={
              <ExercisePageContainer
                fatigueState={fatigueState}
                exerciseZoneFilter={exerciseZoneFilter}
                onExerciseZoneFilterChange={onExerciseZoneFilterChange}
              />
            }
          />
          <Route
            path="/nutrition"
            element={
              <NutritionPageContainer
                fatigueState={fatigueState}
                recipeZoneFilter={recipeZoneFilter}
                recipeCategoryFilter={recipeCategoryFilter}
                recipeSearchQuery={recipeSearchQuery}
                onRecipeZoneFilterChange={(zone) => setRecipeZoneFilter((prev) => prev === zone ? null : zone)}
                onCategoryFilterChange={setRecipeCategoryFilter}
                onSearchChange={setRecipeSearchQuery}
              />
            }
          />
          <Route path="/energy-bank" element={<React.Suspense fallback={<div>Loading...</div>}><EnergyBank refreshKey={energyHistoryRefreshKey} currentFatigueScore={fatigueState.score} /></React.Suspense>} />
          <Route path="/resources" element={<React.Suspense fallback={<div>Loading...</div>}><Resources onClearSavedData={clearSavedData} /></React.Suspense>} />
          <Route path="/about" element={<React.Suspense fallback={<div>Loading...</div>}><AboutPage /></React.Suspense>} />
          <Route path="/data" element={<React.Suspense fallback={<div>Loading...</div>}><DataRoadmapPage /></React.Suspense>} />
          <Route path="/support" element={<React.Suspense fallback={<div>Loading...</div>}><SupportPage /></React.Suspense>} />
          <Route path="/why-free" element={<Navigate to="/about" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </ErrorBoundary>
  );
};

const HomePageContainer: React.FC<{ fatigueState: FatigueState }> = ({ fatigueState }) => {
  const navigate = useNavigate();
  return (
    <React.Suspense fallback={<div>Loading...</div>}>
      <HomePage
        fatigueZone={fatigueState.zone}
        onNavigate={(tab) => navigate(TAB_PATHS[tab])}
      />
    </React.Suspense>
  );
};

interface ExercisePageContainerProps {
  fatigueState: FatigueState;
  exerciseZoneFilter: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All' | null;
  onExerciseZoneFilterChange: (zone: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All') => void;
}

const ExercisePageContainer: React.FC<ExercisePageContainerProps> = ({ fatigueState, exerciseZoneFilter, onExerciseZoneFilterChange }) => {
  return (
    <ExercisePage
      fatigueScore={fatigueState.score}
      fatigueZone={fatigueState.zone}
      exerciseZoneFilter={exerciseZoneFilter}
      isMyelomaPatient={fatigueState.cancerType === 'blood_myeloma'}
      onExerciseZoneFilterChange={onExerciseZoneFilterChange}
    />
  );
};

interface NutritionPageContainerProps {
  fatigueState: FatigueState;
  recipeZoneFilter: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All' | null;
  recipeCategoryFilter: Recipe['category'] | 'All';
  recipeSearchQuery: string;
  onRecipeZoneFilterChange: (zone: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All') => void;
  onCategoryFilterChange: (cat: Recipe['category'] | 'All') => void;
  onSearchChange: (q: string) => void;
}

const NutritionPageContainer: React.FC<NutritionPageContainerProps> = ({
  fatigueState,
  recipeZoneFilter,
  recipeCategoryFilter,
  recipeSearchQuery,
  onRecipeZoneFilterChange,
  onCategoryFilterChange,
  onSearchChange,
}) => {
  return (
    <NutritionPage
      fatigueZone={fatigueState.zone}
      recipeZoneFilter={recipeZoneFilter}
      recipeCategoryFilter={recipeCategoryFilter}
      recipeSearchQuery={recipeSearchQuery}
      onRecipeZoneFilterChange={onRecipeZoneFilterChange}
      onCategoryFilterChange={onCategoryFilterChange}
      onSearchChange={onSearchChange}
    />
  );
};

export default App;
