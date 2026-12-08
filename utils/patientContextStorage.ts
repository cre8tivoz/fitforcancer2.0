import { EnergyHistoryEntry, PersistedPatientContext, StoredPatientContextRecord } from '../types';

const PATIENT_CONTEXT_STORAGE_KEY = 'fit-for-cancer-patient-context';
const ENERGY_HISTORY_STORAGE_KEY = 'energy_history';
const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;
const MAX_ENERGY_HISTORY_ENTRIES = 30;

const canUseLocalStorage = () => typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

export const savePatientContext = (context: PersistedPatientContext): void => {
  if (!canUseLocalStorage()) {
    return;
  }

  const record: StoredPatientContextRecord = {
    timestamp: Date.now(),
    context,
  };

  window.localStorage.setItem(PATIENT_CONTEXT_STORAGE_KEY, JSON.stringify(record));
};

export const loadPatientContext = (): PersistedPatientContext | null => {
  if (!canUseLocalStorage()) {
    return null;
  }

  const rawRecord = window.localStorage.getItem(PATIENT_CONTEXT_STORAGE_KEY);
  if (!rawRecord) {
    return null;
  }

  try {
    const parsedRecord = JSON.parse(rawRecord) as StoredPatientContextRecord;
    if (
      !parsedRecord ||
      typeof parsedRecord.timestamp !== 'number' ||
      !parsedRecord.context ||
      typeof parsedRecord.context !== 'object'
    ) {
      clearPatientContext();
      return null;
    }

    if (Date.now() - parsedRecord.timestamp > FOURTEEN_DAYS_MS) {
      clearPatientContext();
      return null;
    }

    return parsedRecord.context;
  } catch {
    clearPatientContext();
    return null;
  }
};

export const CANCER_TYPE_PROMPT_DISMISSED_KEY = 'fit-for-cancer-cancer-type-prompt-dismissed';

export const dismissCancerTypePrompt = (timestamp: number = Date.now()): void => {
  if (!canUseLocalStorage()) {
    return;
  }

  try {
    window.localStorage.setItem(CANCER_TYPE_PROMPT_DISMISSED_KEY, String(timestamp));
  } catch {
    // Storage may be unavailable (private mode); in-memory dismissal still hides the card.
  }
};

export const clearCancerTypePromptDismissed = (): void => {
  if (!canUseLocalStorage()) {
    return;
  }

  try {
    window.localStorage.removeItem(CANCER_TYPE_PROMPT_DISMISSED_KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
};

export const isCancerTypePromptDismissed = (clearedAt: number = 0): boolean => {
  if (!canUseLocalStorage()) {
    return false;
  }

  try {
    const raw = window.localStorage.getItem(CANCER_TYPE_PROMPT_DISMISSED_KEY);
    if (!raw) return false;
    if (raw === 'true') {
      if (clearedAt > 0) {
        clearCancerTypePromptDismissed();
        return false;
      }
      return true;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      clearCancerTypePromptDismissed();
      return false;
    }
    if (clearedAt > 0 && parsed <= clearedAt) {
      clearCancerTypePromptDismissed();
      return false;
    }
    return true;
  } catch {
    return false;
  }
};

export const clearPatientContext = (): void => {
  if (!canUseLocalStorage()) {
    return;
  }

  window.localStorage.removeItem(PATIENT_CONTEXT_STORAGE_KEY);
};

export const getEnergyHistory = (): EnergyHistoryEntry[] => {
  if (!canUseLocalStorage()) {
    return [];
  }

  const rawHistory = window.localStorage.getItem(ENERGY_HISTORY_STORAGE_KEY);
  if (!rawHistory) {
    return [];
  }

  try {
    const parsedHistory = JSON.parse(rawHistory) as EnergyHistoryEntry[];
    if (!Array.isArray(parsedHistory)) {
      window.localStorage.removeItem(ENERGY_HISTORY_STORAGE_KEY);
      return [];
    }

    return parsedHistory.filter((entry) => {
      return (
        typeof entry?.id === 'number' &&
        typeof entry?.date === 'string' &&
        typeof entry?.score === 'number' &&
        typeof entry?.note === 'string'
      );
    });
  } catch {
    window.localStorage.removeItem(ENERGY_HISTORY_STORAGE_KEY);
    return [];
  }
};

export const clearEnergyHistory = (): void => {
  if (!canUseLocalStorage()) {
    return;
  }

  window.localStorage.removeItem(ENERGY_HISTORY_STORAGE_KEY);
};

export const saveDailyCheckIn = (score: number, note: string, recordedAt: number = Date.now()): void => {
  if (!canUseLocalStorage()) {
    return;
  }

  const nextEntry: EnergyHistoryEntry = {
    id: recordedAt,
    date: new Date(recordedAt).toISOString(),
    score,
    note,
  };

  const nextHistory = [...getEnergyHistory(), nextEntry].slice(-MAX_ENERGY_HISTORY_ENTRIES);
  window.localStorage.setItem(ENERGY_HISTORY_STORAGE_KEY, JSON.stringify(nextHistory));
};

// ---------------------------------------------------------------------------
// Fatigue score freshness
//
// A timestamped score is "fresh" when it was recorded within the past 12 hours
// or earlier on the same local calendar day. Anything older is "stale" and is
// shown with its age for a one-tap confirmation. A legacy score saved before
// timestamps existed is "unconfirmed": it is shown as previously recorded and
// always needs confirmation before it drives a recommendation.
// ---------------------------------------------------------------------------

export const FATIGUE_FRESH_WINDOW_MS = 12 * 60 * 60 * 1000;
// Small tolerance for device clock adjustments between tabs.
const FUTURE_CLOCK_TOLERANCE_MS = 5 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export type FatigueScoreFreshness = 'fresh' | 'stale' | 'unconfirmed';

const isSameLocalDay = (a: number, b: number): boolean => {
  const first = new Date(a);
  const second = new Date(b);
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
};

const startOfLocalDay = (time: number): number => {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
};

export const getFatigueScoreFreshness = (
  recordedAt: number | null | undefined,
  now: number = Date.now(),
): FatigueScoreFreshness => {
  if (typeof recordedAt !== 'number' || !Number.isFinite(recordedAt)) return 'unconfirmed';
  if (recordedAt - now > FUTURE_CLOCK_TOLERANCE_MS) return 'stale';
  if (now - recordedAt <= FATIGUE_FRESH_WINDOW_MS) return 'fresh';
  if (isSameLocalDay(recordedAt, now)) return 'fresh';
  return 'stale';
};

export const isFatigueScoreFresh = (recordedAt: number | null | undefined, now: number = Date.now()): boolean =>
  getFatigueScoreFreshness(recordedAt, now) === 'fresh';

/** "Last recorded yesterday · 7/10", "Last recorded 3 days ago · 7/10", "Previously recorded · 7/10". */
export const describeFatigueScoreAge = (
  score: number,
  recordedAt: number | null | undefined,
  now: number = Date.now(),
): string => {
  if (typeof recordedAt !== 'number' || !Number.isFinite(recordedAt)) {
    return `Previously recorded · ${score}/10`;
  }
  const dayDifference = Math.round((startOfLocalDay(now) - startOfLocalDay(recordedAt)) / DAY_MS);
  if (dayDifference <= 0) return `Last recorded earlier today · ${score}/10`;
  if (dayDifference === 1) return `Last recorded yesterday · ${score}/10`;
  return `Last recorded ${dayDifference} days ago · ${score}/10`;
};
