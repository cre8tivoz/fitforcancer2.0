import React, { useCallback, useEffect, useState } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation, Link, Outlet } from 'react-router-dom';
import { AppTab, Recipe } from './types';
import AppHeader from './components/AppHeader';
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

/**
 * Sends old /assistant bookmarks to Athena at `/`. The session lives above the
 * routes, so the conversation and any unsent draft come along unchanged.
 */
const RedirectToAthena: React.FC = () => {
  const location = useLocation();
  return <Navigate to={{ pathname: '/', search: location.search, hash: location.hash }} replace />;
};

const FOOTER_LINK_CLASS =
  'rounded-sm underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

const Layout: React.FC = () => {
  const location = useLocation();

  useEffect(() => {
    trackPageView(location.pathname);
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex flex-col max-w-4xl mx-auto px-4 sm:px-6 pb-6">
      <AppHeader />

      <main className="flex-1 py-4">
        <Outlet />
      </main>

      <footer className="mt-12 border-t border-border py-6 text-xs text-muted-foreground">
        <nav aria-label="Footer" className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
          <Link to="/resources" className={FOOTER_LINK_CLASS}>Resources</Link>
          <span aria-hidden="true">·</span>
          <Link to="/about" className={FOOTER_LINK_CLASS}>About</Link>
          <span aria-hidden="true">·</span>
          <Link to="/data" className={FOOTER_LINK_CLASS}>Data &amp; Roadmap</Link>
          <span aria-hidden="true">·</span>
          <Link to="/support" className={FOOTER_LINK_CLASS}>Support</Link>
        </nav>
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
