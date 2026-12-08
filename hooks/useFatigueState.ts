import { useState, useEffect } from 'react';
import { CancerTypeOption } from '../types';
import { loadPatientContext, savePatientContext, clearPatientContext } from '../utils/patientContextStorage';
import { getFatigueZone } from '../utils/fatigueScore';

export interface FatigueState {
  score: number | null;
  zone: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | null;
  cancerType: CancerTypeOption | undefined;
  exerciseZoneFilter: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All' | null;
  recipeZoneFilter: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All' | null;
  hasLoggedDailyCheckIn: boolean;
  /** When the current score was intentionally recorded (ms since epoch); null for legacy scores. */
  recordedAt: number | null;
}

export const FATIGUE_STORAGE_KEY = 'fit-for-cancer-fatigue-score';
export const FATIGUE_ZONE_STORAGE_KEY = 'fit-for-cancer-fatigue-zone';
export const DAILY_CHECKIN_STORAGE_KEY = 'fit-for-cancer-daily-checkin-logged';
export const FATIGUE_RECORDED_AT_STORAGE_KEY = 'fit-for-cancer-fatigue-recorded-at';

/** Every browser key that holds the current fatigue check-in. */
export const FATIGUE_STATE_STORAGE_KEYS = [
  FATIGUE_STORAGE_KEY,
  FATIGUE_ZONE_STORAGE_KEY,
  DAILY_CHECKIN_STORAGE_KEY,
  FATIGUE_RECORDED_AT_STORAGE_KEY,
] as const;

export const EMPTY_FATIGUE_STATE: FatigueState = {
  score: null,
  zone: null,
  cancerType: undefined,
  exerciseZoneFilter: null,
  recipeZoneFilter: null,
  hasLoggedDailyCheckIn: false,
  recordedAt: null,
};

const parseRecordedAt = (value: string | null): number | null => {
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

/**
 * Written (then removed) by "Clear Saved Browser Data" so every other open tab
 * hears the clear, even when it held no fatigue keys to remove. Removing a key
 * that does not exist fires no `storage` event, so this marker is required.
 */
export const SAVED_DATA_CLEAR_SIGNAL_KEY = 'fit-for-cancer-clear-signal';

/**
 * When saved data was last cleared (a timestamp only, no health data). It
 * survives so a tab the browser discarded before the clear cannot later
 * restore an older tab-scoped recovery snapshot.
 */
export const SAVED_DATA_CLEARED_AT_STORAGE_KEY = 'fit-for-cancer-saved-data-cleared-at';

export const getSavedDataClearedAt = (): number => {
  try {
    const value = Number(window.localStorage.getItem(SAVED_DATA_CLEARED_AT_STORAGE_KEY));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
};

/** Ensures timestamps written after a clear sit strictly after the clear marker. */
export const nextPostClearTimestamp = (): number => Math.max(Date.now(), getSavedDataClearedAt() + 1);

/**
 * Tells other tabs that saved data was cleared. Returns false when the
 * persistent clear marker or live signal could not be written, so the caller
 * can tell the person to close other tabs.
 */
export const broadcastSavedDataClear = (): boolean => {
  // Each step is attempted on its own: a failed marker write must not stop
  // live tabs from hearing the clear signal, and vice versa.
  let markerSaved = true;
  let signalSaved = true;
  try {
    const clearedAt = String(Date.now());
    window.localStorage.setItem(SAVED_DATA_CLEARED_AT_STORAGE_KEY, clearedAt);
    markerSaved = window.localStorage.getItem(SAVED_DATA_CLEARED_AT_STORAGE_KEY) === clearedAt;
  } catch {
    // Storage may be unavailable (private mode); this tab still clears itself.
    markerSaved = false;
  }
  try {
    const signal = String(Date.now());
    window.localStorage.setItem(SAVED_DATA_CLEAR_SIGNAL_KEY, signal);
    signalSaved = window.localStorage.getItem(SAVED_DATA_CLEAR_SIGNAL_KEY) === signal;
  } catch {
    signalSaved = false;
  }
  try {
    window.localStorage.removeItem(SAVED_DATA_CLEAR_SIGNAL_KEY);
  } catch {
    // Signal delivery failed or key was never written.
  }
  return markerSaved && signalSaved;
};

/**
 * True for a cross-tab `storage` event meaning "saved data was cleared".
 * Relies solely on intentional clear markers and `localStorage.clear()`, so
 * normal key removals (for instance dropping a timestamp during hydration)
 * never wipe another tab's active conversation.
 */
export const isSavedDataClearEvent = (event: StorageEvent): boolean => {
  if (event.key === SAVED_DATA_CLEAR_SIGNAL_KEY) return event.newValue !== null;
  if (event.key === SAVED_DATA_CLEARED_AT_STORAGE_KEY) return event.newValue !== null;
  // `localStorage.clear()` in another tab reports a null key.
  if (event.key === null) return true;
  return false;
};

export function useFatigueState() {
  const [state, setState] = useState<FatigueState>(EMPTY_FATIGUE_STATE);
  const [hasHydrated, setHasHydrated] = useState(false);

  // Hydrate from storage before allowing persistence effects to write back.
  // Without this guard, a newly opened tab renders the initial null state and
  // can briefly remove another tab's saved fatigue keys before hydration wins.
  useEffect(() => {
    const clearedAt = getSavedDataClearedAt();
    const sessionHasFatigueData = FATIGUE_STATE_STORAGE_KEYS.some(
      (key) => window.sessionStorage.getItem(key) !== null,
    );
    const sessionRecordedAt = parseRecordedAt(window.sessionStorage.getItem(FATIGUE_RECORDED_AT_STORAGE_KEY));
    const sessionInvalidated =
      clearedAt > 0 && sessionHasFatigueData && (sessionRecordedAt === null || sessionRecordedAt <= clearedAt);
    if (sessionInvalidated) {
      FATIGUE_STATE_STORAGE_KEYS.forEach((key) => window.sessionStorage.removeItem(key));
    }

    // Score, zone and timestamp come from the same store: an old untimestamped
    // score in this tab must never borrow another tab's newer timestamp.
    const scoreStore = !sessionInvalidated && window.sessionStorage.getItem(FATIGUE_STORAGE_KEY)
      ? window.sessionStorage
      : window.localStorage;
    const rawStoredScore = scoreStore.getItem(FATIGUE_STORAGE_KEY);
    const rawStoredZone = scoreStore.getItem(FATIGUE_ZONE_STORAGE_KEY);
    const rawStoredRecordedAt = parseRecordedAt(scoreStore.getItem(FATIGUE_RECORDED_AT_STORAGE_KEY));
    const storeInvalidated = clearedAt > 0 && (rawStoredRecordedAt === null || rawStoredRecordedAt <= clearedAt);

    const storedScore = storeInvalidated ? null : rawStoredScore;
    const storedZone = storeInvalidated ? null : rawStoredZone;
    const storedRecordedAt = storeInvalidated ? null : rawStoredRecordedAt;
    const hasLoggedCheckIn =
      !storeInvalidated &&
      (window.sessionStorage.getItem(DAILY_CHECKIN_STORAGE_KEY) === 'true' ||
        window.localStorage.getItem(DAILY_CHECKIN_STORAGE_KEY) === 'true');
    const storedContext = loadPatientContext();

    const hydratedScore = storedScore != null && !Number.isNaN(Number(storedScore)) ? Number(storedScore) : null;
    setState((prev) => ({
      ...prev,
      score: hydratedScore,
      // A legacy score saved before timestamps existed stays "unconfirmed".
      recordedAt: hydratedScore === null ? null : storedRecordedAt,
      zone: storedZone === '🟢 Green' || storedZone === '🟡 Yellow' || storedZone === '🔴 Red' ? storedZone : null,
      cancerType: storedContext?.cancerType,
      hasLoggedDailyCheckIn: hasLoggedCheckIn,
    }));
    setHasHydrated(true);
  }, []);

  // If saved fatigue data is cleared in another tab, discard this tab's
  // session copies as well so a later refresh cannot restore stale values.
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (!isSavedDataClearEvent(event)) return;

      FATIGUE_STATE_STORAGE_KEYS.forEach((key) => window.sessionStorage.removeItem(key));
      setState(EMPTY_FATIGUE_STATE);
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Persist fatigue score only after the initial storage snapshot is loaded.
  useEffect(() => {
    if (!hasHydrated) return;

    if (state.score === null) {
      window.sessionStorage.removeItem(FATIGUE_STORAGE_KEY);
      window.localStorage.removeItem(FATIGUE_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(FATIGUE_STORAGE_KEY, String(state.score));
      window.localStorage.setItem(FATIGUE_STORAGE_KEY, String(state.score));
    }
  }, [hasHydrated, state.score]);

  // Persist the check-in timestamp alongside the score so freshness survives reloads.
  useEffect(() => {
    if (!hasHydrated) return;

    if (state.score === null || state.recordedAt === null) {
      window.sessionStorage.removeItem(FATIGUE_RECORDED_AT_STORAGE_KEY);
      window.localStorage.removeItem(FATIGUE_RECORDED_AT_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(FATIGUE_RECORDED_AT_STORAGE_KEY, String(state.recordedAt));
      window.localStorage.setItem(FATIGUE_RECORDED_AT_STORAGE_KEY, String(state.recordedAt));
    }
  }, [hasHydrated, state.score, state.recordedAt]);

  // Persist fatigue zone only after the initial storage snapshot is loaded.
  useEffect(() => {
    if (!hasHydrated) return;

    if (!state.zone) {
      window.sessionStorage.removeItem(FATIGUE_ZONE_STORAGE_KEY);
      window.localStorage.removeItem(FATIGUE_ZONE_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(FATIGUE_ZONE_STORAGE_KEY, state.zone);
      window.localStorage.setItem(FATIGUE_ZONE_STORAGE_KEY, state.zone);
    }
  }, [hasHydrated, state.zone]);

  // Persist cancer type only after hydration so opening a new tab cannot clear
  // an existing saved patient context before loadPatientContext has run.
  useEffect(() => {
    if (!hasHydrated) return;

    if (!state.cancerType) clearPatientContext();
    else savePatientContext({ cancerType: state.cancerType });
  }, [hasHydrated, state.cancerType]);

  return { state, setState, hasHydrated };
}

export function setFatigueScore(score: number, state: FatigueState, setState: React.Dispatch<React.SetStateAction<FatigueState>>) {
  const zone = getFatigueZone(score);
  setState({
    ...state,
    score,
    zone,
    recordedAt: nextPostClearTimestamp(),
    exerciseZoneFilter: null,
    recipeZoneFilter: null,
  });
}

export function toggleExerciseZone(zone: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All', state: FatigueState, setState: React.Dispatch<React.SetStateAction<FatigueState>>) {
  setState({ ...state, exerciseZoneFilter: state.exerciseZoneFilter === zone ? null : zone });
}

export function toggleRecipeZone(zone: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All', state: FatigueState, setState: React.Dispatch<React.SetStateAction<FatigueState>>) {
  setState({ ...state, recipeZoneFilter: state.recipeZoneFilter === zone ? null : zone });
}
