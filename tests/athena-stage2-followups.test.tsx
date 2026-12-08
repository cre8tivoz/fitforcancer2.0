import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import App from '../App';
import {
  broadcastSavedDataClear,
  DAILY_CHECKIN_STORAGE_KEY,
  FATIGUE_RECORDED_AT_STORAGE_KEY,
  FATIGUE_STORAGE_KEY,
  FATIGUE_ZONE_STORAGE_KEY,
  SAVED_DATA_CLEARED_AT_STORAGE_KEY,
  SAVED_DATA_CLEAR_SIGNAL_KEY,
} from '../hooks/useFatigueState';
import {
  CANCER_TYPE_PROMPT_DISMISSED_KEY,
  loadPatientContext,
} from '../utils/patientContextStorage';

type User = ReturnType<typeof userEvent.setup>;

const renderAssistant = () => {
  window.history.replaceState({}, '', '/');
  return render(
    <MemoryRouter initialEntries={['/']}>
      <App />
    </MemoryRouter>,
  );
};

const jsonReply = (text: string, recommendations: Array<{ kind: 'movement' | 'recipe'; id: string }> = []) => ({
  ok: true,
  status: 200,
  json: async () => ({ text, recommendations }),
});

const send = async (user: User, text: string) => {
  await user.type(screen.getByRole('textbox', { name: /message athena/i }), text);
  await user.click(screen.getByRole('button', { name: /send message to ATHENA/i }));
};

const energyHistory = () => JSON.parse(window.localStorage.getItem('energy_history') || '[]');
const requestBody = (fetchMock: ReturnType<typeof vi.fn>, call = 0) => JSON.parse(fetchMock.mock.calls[call][1].body);

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.body.style.overflow = '';
  delete window.goatcounter;
  window.history.replaceState({}, '', '/');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Athena Stage 2 follow-ups (A1–A4) and CodeRabbit fixes (B1–B4)', () => {
  it('A1: shows and saves cancer type inside the Energy Bank panel above 0–10 buttons', async () => {
    const user = userEvent.setup();
    const countMock = vi.fn();
    window.goatcounter = { count: countMock };
    const fetchMock = vi.fn().mockResolvedValue(jsonReply('Tailored answer.'));
    vi.stubGlobal('fetch', fetchMock);

    renderAssistant();

    await user.click(screen.getByRole('button', { name: /^Energy Bank/ }));
    const panel = screen.getByRole('region', { name: 'Energy Bank check-in' });
    const select = within(panel).getByLabelText('Cancer type') as HTMLSelectElement;
    const scoreButton = within(panel).getByRole('button', { name: 'Set fatigue score to 0' });

    // Cancer type appears above the 0–10 fatigue buttons.
    expect(select.compareDocumentPosition(scoreButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const optionLabels = Array.from(select.options).map((option) => option.text);
    expect(optionLabels).toEqual([
      'Select a cancer type',
      'Bowel',
      'Melanoma',
      'Breast',
      'Prostate',
      'Lung',
      'Blood/Myeloma',
      'Other / Prefer not to say',
    ]);

    await user.selectOptions(select, 'other');
    expect(within(panel).getByText(/Cancer type · Other \/ Prefer not to say/)).toBeInTheDocument();
    expect(loadPatientContext()).toEqual({ cancerType: 'other' });

    await user.selectOptions(select, 'bowel');
    expect(within(panel).getByText(/Cancer type · Bowel/)).toBeInTheDocument();
    expect(loadPatientContext()).toEqual({ cancerType: 'bowel' });
    expect(countMock).toHaveBeenCalledWith(expect.objectContaining({ path: 'cancer-type-bowel', event: true }));

    await user.click(within(panel).getByRole('button', { name: 'Set fatigue score to 6' }));
    await send(user, 'Any simple breakfast ideas?');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(requestBody(fetchMock, 0).context.cancerType).toBe('bowel');
    expect(requestBody(fetchMock, 0).context.isMyelomaPatient).toBe(false);

    // User can change cancer type at any time in the panel.
    await user.click(screen.getByRole('button', { name: /^Energy Bank/ }));
    const updatedPanel = screen.getByRole('region', { name: 'Energy Bank check-in' });
    await user.selectOptions(within(updatedPanel).getByLabelText('Cancer type'), 'blood_myeloma');
    expect(within(updatedPanel).getByText(/Cancer type · Blood\/Myeloma/)).toBeInTheDocument();
    expect(loadPatientContext()).toEqual({ cancerType: 'blood_myeloma' });

    await send(user, 'What should I keep in mind?');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(requestBody(fetchMock, 1).context.cancerType).toBe('blood_myeloma');
    expect(requestBody(fetchMock, 1).context.isMyelomaPatient).toBe(true);
  });

  it('A2: shows the first-visit cancer type prompt once on the welcome screen, remembers picks & skips, and resets on clear', async () => {
    const user = userEvent.setup();
    const countMock = vi.fn();
    window.goatcounter = { count: countMock };
    const fetchMock = vi.fn().mockResolvedValue(jsonReply('Noted.'));
    vi.stubGlobal('fetch', fetchMock);

    renderAssistant();

    expect(
      await screen.findByText('Before we get started, can you select your cancer type so I can tailor my responses to you?'),
    ).toBeInTheDocument();
    const promptRegion = screen
      .getByText('Before we get started, can you select your cancer type so I can tailor my responses to you?')
      .closest('div')!;
    expect(within(promptRegion).getByRole('button', { name: 'Other / Prefer not to say' })).toBeInTheDocument();

    // Tapping a type hides the card, saves to shared patient context, and persists across reloads.
    await user.click(within(promptRegion).getByRole('button', { name: 'Breast' }));
    expect(
      screen.queryByText('Before we get started, can you select your cancer type so I can tailor my responses to you?'),
    ).not.toBeInTheDocument();
    expect(loadPatientContext()).toEqual({ cancerType: 'breast' });
    expect(countMock).toHaveBeenCalledWith(expect.objectContaining({ path: 'cancer-type-breast', event: true }));

    await user.click(screen.getByRole('button', { name: /^Energy Bank/ }));
    expect(screen.getByLabelText('Cancer type')).toHaveValue('breast');

    cleanup();
    renderAssistant();
    expect(
      screen.queryByText('Before we get started, can you select your cancer type so I can tailor my responses to you?'),
    ).not.toBeInTheDocument();

    // Fresh visit where the user chooses "Skip for now": remembered until Clear Saved Browser Data.
    cleanup();
    window.localStorage.clear();
    window.sessionStorage.clear();
    renderAssistant();
    const skipCard = (
      await screen.findByText('Before we get started, can you select your cancer type so I can tailor my responses to you?')
    ).closest('div')!;
    await user.click(within(skipCard).getByRole('button', { name: 'Skip for now' }));
    expect(
      screen.queryByText('Before we get started, can you select your cancer type so I can tailor my responses to you?'),
    ).not.toBeInTheDocument();
    expect(window.localStorage.getItem(CANCER_TYPE_PROMPT_DISMISSED_KEY)).toBeTruthy();

    cleanup();
    renderAssistant();
    expect(
      screen.queryByText('Before we get started, can you select your cancer type so I can tailor my responses to you?'),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /open fit for cancer menu/i }));
    await user.click(screen.getByRole('menuitem', { name: /clear saved browser data/i }));
    await user.click(screen.getByRole('button', { name: /^clear data$/i }));

    expect(
      await screen.findByText('Before we get started, can you select your cancer type so I can tailor my responses to you?'),
    ).toBeInTheDocument();
  });

  it('A3: picks up cancer type from chat text only when unset and never emits cancer-category telemetry', async () => {
    const user = userEvent.setup();
    const countMock = vi.fn();
    window.goatcounter = { count: countMock };
    const fetchMock = vi.fn().mockResolvedValue(jsonReply('Thank you for sharing.'));
    vi.stubGlobal('fetch', fetchMock);

    renderAssistant();
    countMock.mockClear();
    await send(user, 'I have bowel cancer and feel flat today');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    expect(requestBody(fetchMock, 0).context.cancerType).toBe('bowel');
    expect(loadPatientContext()).toEqual({ cancerType: 'bowel' });
    expect(countMock).not.toHaveBeenCalledWith(expect.objectContaining({ path: 'cancer-type-bowel' }));

    await user.click(screen.getByRole('button', { name: /^Energy Bank/ }));
    expect(screen.getByLabelText('Cancer type')).toHaveValue('bowel');

    // Already set ('bowel'): mentioning another cancer type later must not overwrite it.
    countMock.mockClear();
    await send(user, 'My sister also had melanoma years ago');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(requestBody(fetchMock, 1).context.cancerType).toBe('bowel');
    expect(loadPatientContext()).toEqual({ cancerType: 'bowel' });
    expect(countMock).not.toHaveBeenCalledWith(expect.objectContaining({ path: 'cancer-type-melanoma' }));
  });

  it('A4: Just a chat opens an instant local Athena reply with zero server calls or fatigue prompt', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(jsonReply('I am listening.'));
    vi.stubGlobal('fetch', fetchMock);

    renderAssistant();

    const nav = screen.getByRole('navigation', { name: 'Direct destinations' });
    const justAChatButton = within(nav).getByRole('button', { name: 'Just a chat' });
    await user.click(justAChatButton);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(energyHistory()).toHaveLength(0);
    expect(await screen.findByText(
      "Tell me what's going on. Do you want to chat about your treatment, or just have a vent about something?",
    )).toBeInTheDocument();

    // User's next message goes straight to Athena as normal without requiring a fatigue score.
    await send(user, 'Clinic waiting rooms wore me out');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(requestBody(fetchMock, 0).history[0]).toEqual({
      role: 'user',
      content: 'Clinic waiting rooms wore me out',
    });
    expect(await screen.findByText('I am listening.')).toBeInTheDocument();
  });

  it('B1: removing a fatigue key in another tab does not wipe the active conversation', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonReply('Stay gentle today.')));

    renderAssistant();
    await user.click(screen.getByRole('button', { name: /^Energy Bank/ }));
    await user.click(screen.getByRole('button', { name: 'Set fatigue score to 6' }));
    await send(user, 'Checking in for the morning');
    expect(await screen.findByText('Stay gentle today.')).toBeInTheDocument();

    // Non-clear removals of fatigue keys (e.g. another tab hydrating/cleaning timestamps) must not wipe this tab.
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: FATIGUE_RECORDED_AT_STORAGE_KEY, oldValue: '1234', newValue: null }),
      );
      window.dispatchEvent(
        new StorageEvent('storage', { key: FATIGUE_STORAGE_KEY, oldValue: '6', newValue: null }),
      );
    });

    expect(screen.getByText('Checking in for the morning')).toBeInTheDocument();
    expect(screen.getByText('Stay gentle today.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Energy Bank, currently 6 out of 10' })).toBeInTheDocument();

    // An intentional clear marker still wipes the tab cleanly.
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: SAVED_DATA_CLEARED_AT_STORAGE_KEY, oldValue: null, newValue: String(Date.now()) }),
      );
    });

    await waitFor(() => expect(screen.queryByText('Checking in for the morning')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Energy Bank' })).toBeInTheDocument();
  });

  it('B2: retrying an interrupted held request lets a new fatigue score save instead of swallowing it', async () => {
    const dayOne = new Date();
    dayOne.setDate(dayOne.getDate() - 1);
    dayOne.setHours(11, 0, 0, 0);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(dayOne);

    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('network drop'))
      .mockResolvedValueOnce(jsonReply('Fresh ideas at 5/10.', [{ kind: 'recipe', id: '10' }]));
    vi.stubGlobal('fetch', fetchMock);

    renderAssistant();
    await send(user, 'Something to eat please');
    await user.click(screen.getByRole('button', { name: 'Set fatigue score to 7' }));
    expect(await screen.findByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(energyHistory().map((entry: { score: number }) => entry.score)).toEqual([7]);

    // Move to the next day so yesterday's 7/10 is now stale and Retry must ask again.
    const dayTwo = new Date(dayOne);
    dayTwo.setDate(dayTwo.getDate() + 1);
    vi.setSystemTime(dayTwo);

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(/before i try again, how is your fatigue right now/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Set fatigue score to 5' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(requestBody(fetchMock, 1).context.fatigueScore).toBe(5);
    expect(energyHistory().map((entry: { score: number }) => entry.score)).toEqual([7, 5]);
    expect(screen.getByRole('button', { name: 'Energy Bank, currently 5 out of 10' })).toBeInTheDocument();
  });

  it('B3: old tab sessionStorage never restores or re-saves a pre-clear fatigue score after a clear', async () => {
    const clearBase = Date.now() - 1_000;
    window.sessionStorage.setItem(FATIGUE_STORAGE_KEY, '8');
    window.sessionStorage.setItem(FATIGUE_ZONE_STORAGE_KEY, '🔴 Red');
    window.sessionStorage.setItem(FATIGUE_RECORDED_AT_STORAGE_KEY, String(clearBase));
    window.sessionStorage.setItem(DAILY_CHECKIN_STORAGE_KEY, 'true');

    broadcastSavedDataClear();
    renderAssistant();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Energy Bank' })).toBeInTheDocument();
    });
    expect(screen.queryByText(/previously recorded/i)).not.toBeInTheDocument();
    expect(window.localStorage.getItem(FATIGUE_STORAGE_KEY)).toBeNull();
    expect(window.sessionStorage.getItem(FATIGUE_STORAGE_KEY)).toBeNull();

    // Untimestamped legacy score in sessionStorage after a clear is also discarded.
    cleanup();
    window.sessionStorage.setItem(FATIGUE_STORAGE_KEY, '4');
    window.sessionStorage.setItem(FATIGUE_ZONE_STORAGE_KEY, '🟡 Yellow');
    renderAssistant();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Energy Bank' })).toBeInTheDocument();
    });
    expect(window.localStorage.getItem(FATIGUE_STORAGE_KEY)).toBeNull();
  });

  it('B4: reports a partial clear when the clear signal write fails', async () => {
    const user = userEvent.setup();
    const realSetItem = window.localStorage.setItem.bind(window.localStorage);
    const setItemSpy = vi.spyOn(window.localStorage, 'setItem').mockImplementation((key: string, value: string) => {
      if (key === SAVED_DATA_CLEAR_SIGNAL_KEY) throw new Error('blocked');
      realSetItem(key, value);
    });
    expect(broadcastSavedDataClear()).toBe(false);
    setItemSpy.mockRestore();

    window.localStorage.setItem(FATIGUE_STORAGE_KEY, '4');
    renderAssistant();

    const realSetItemInPage = window.localStorage.setItem.bind(window.localStorage);
    vi.spyOn(window.localStorage, 'setItem').mockImplementation((key: string, value: string) => {
      if (key === SAVED_DATA_CLEAR_SIGNAL_KEY) throw new Error('blocked');
      realSetItemInPage(key, value);
    });

    await user.click(screen.getByRole('button', { name: 'Open Fit for Cancer menu' }));
    await user.click(screen.getByRole('menuitem', { name: /clear saved browser data/i }));
    await user.click(screen.getByRole('button', { name: /^clear data$/i }));
    expect(await screen.findByText(/close any other open fit for cancer tabs/i)).toBeInTheDocument();
  });
});
