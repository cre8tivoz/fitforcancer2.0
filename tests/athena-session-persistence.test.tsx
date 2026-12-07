import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useNavigate } from 'react-router-dom';

import App from '../App';
import {
  DAILY_CHECKIN_STORAGE_KEY,
  FATIGUE_RECORDED_AT_STORAGE_KEY,
  FATIGUE_STORAGE_KEY,
  FATIGUE_ZONE_STORAGE_KEY,
  SAVED_DATA_CLEAR_SIGNAL_KEY,
} from '../hooks/useFatigueState';
import { ATHENA_SESSION_RECOVERY_KEY } from '../hooks/useAthenaSession';

const BackToAssistant = () => {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate('/assistant')}>
      Back to Athena
    </button>
  );
};

const renderAssistant = () =>
  render(
    <MemoryRouter initialEntries={['/assistant']}>
      <App />
      <BackToAssistant />
    </MemoryRouter>,
  );

const checkIn = async (user: ReturnType<typeof userEvent.setup>, score: number) => {
  await user.click(screen.getByRole('button', { name: /^Energy Bank/ }));
  await user.click(screen.getByRole('button', { name: `Set fatigue score to ${score}` }));
};

const sendMessage = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
  await user.type(screen.getByRole('textbox', { name: /message athena/i }), text);
  await user.click(screen.getByRole('button', { name: /send message to ATHENA/i }));
};

describe('Athena session continuity on /assistant', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('presents the 0–10 check-in as fatigue severity and never records one just by opening', async () => {
    const user = userEvent.setup();
    renderAssistant();

    expect(window.localStorage.getItem('energy_history')).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Energy Bank/ }));
    expect(screen.getByText(/0 means no fatigue and 10 means the worst fatigue/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /set fatigue score to 0/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /set fatigue score to 10/i })).toBeInTheDocument();
    expect(window.localStorage.getItem('energy_history')).toBeNull();
  });

  it('keeps the conversation and unsent draft when visiting Movement from the logo menu and coming back', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ text: 'We can keep this very gentle today.' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAssistant();
    await checkIn(user, 8);
    await sendMessage(user, 'My body feels achy today');

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/keep this very gentle today/i)).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: /message athena/i }), 'Maybe something seated');

    await user.click(screen.getByRole('button', { name: /open fit for cancer menu/i }));
    await user.click(screen.getByRole('menuitem', { name: /browse movement/i }));
    expect(screen.getByRole('heading', { name: 'Movement' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back to Athena' }));

    expect(screen.getByText('My body feels achy today')).toBeInTheDocument();
    expect(screen.getByText(/keep this very gentle today/i)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /message athena/i })).toHaveValue('Maybe something seated');
  });

  it('does not remove saved fatigue keys while hydrating a newly opened tab', async () => {
    window.localStorage.setItem(FATIGUE_STORAGE_KEY, '8');
    window.localStorage.setItem(FATIGUE_ZONE_STORAGE_KEY, '🔴 Red');
    window.localStorage.setItem(DAILY_CHECKIN_STORAGE_KEY, 'true');
    window.localStorage.setItem(FATIGUE_RECORDED_AT_STORAGE_KEY, String(Date.now()));

    const removeItemSpy = vi.spyOn(Storage.prototype, 'removeItem');
    renderAssistant();

    await waitFor(() => {
      expect(window.sessionStorage.getItem(FATIGUE_STORAGE_KEY)).toBe('8');
      expect(window.sessionStorage.getItem(FATIGUE_ZONE_STORAGE_KEY)).toBe('🔴 Red');
    });

    const fatigueKeys = new Set([
      FATIGUE_STORAGE_KEY,
      FATIGUE_ZONE_STORAGE_KEY,
      DAILY_CHECKIN_STORAGE_KEY,
      FATIGUE_RECORDED_AT_STORAGE_KEY,
    ]);
    const removedFatigueKeys = removeItemSpy.mock.calls
      .map(([key]) => key)
      .filter((key) => fatigueKeys.has(String(key)));

    expect(removedFatigueKeys).toEqual([]);
    expect(window.localStorage.getItem(FATIGUE_STORAGE_KEY)).toBe('8');
    expect(window.localStorage.getItem(DAILY_CHECKIN_STORAGE_KEY)).toBe('true');
  });

  it('does not restore a cleared conversation when an old reply finishes late', async () => {
    const user = userEvent.setup();
    let resolveFetch!: (value: unknown) => void;
    const responseJson = vi.fn().mockResolvedValue({ text: 'This reply belongs to the cleared chat.' });
    const fetchMock = vi.fn().mockImplementation(
      () => new Promise((resolve) => {
        resolveFetch = resolve;
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderAssistant();
    await checkIn(user, 8);
    await sendMessage(user, 'This conversation should be cleared');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: /open fit for cancer menu/i }));
    await user.click(screen.getByRole('menuitem', { name: /australian resources/i }));
    await user.click(await screen.findByRole('button', { name: /Privacy & Sensitive Data Handling/i }));
    await user.click(screen.getByRole('button', { name: /Clear Saved Browser Data/i }));
    expect(screen.getByText(/Saved browser data cleared/i)).toBeInTheDocument();

    resolveFetch({ ok: true, status: 200, json: responseJson });
    await user.click(screen.getByRole('button', { name: 'Back to Athena' }));

    expect(screen.queryByText('This conversation should be cleared')).not.toBeInTheDocument();
    expect(screen.queryByText(/This reply belongs to the cleared chat/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /hello — i’m athena/i })).toBeInTheDocument();
    expect(window.sessionStorage.getItem(ATHENA_SESSION_RECOVERY_KEY)).toBeNull();
  });

  it('clears Athena and cancels a pending reply when another tab clears saved data', async () => {
    const user = userEvent.setup();
    let resolveFetch!: (value: unknown) => void;
    let requestSignal: AbortSignal | undefined;
    const responseJson = vi.fn().mockResolvedValue({ text: 'This reply belongs to the other-tab-cleared chat.' });
    const fetchMock = vi.fn().mockImplementation(
      (_url: string, init: RequestInit) => new Promise((resolve) => {
        requestSignal = init.signal ?? undefined;
        resolveFetch = resolve;
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderAssistant();
    await checkIn(user, 8);
    await sendMessage(user, 'This chat is open in another tab too');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(requestSignal?.aborted).toBe(false);

    // The other tab's Clear Saved Browser Data writes a signal key even when
    // it held no fatigue keys of its own to remove.
    window.dispatchEvent(
      new StorageEvent('storage', { key: SAVED_DATA_CLEAR_SIGNAL_KEY, oldValue: null, newValue: String(Date.now()) }),
    );

    await waitFor(() => expect(requestSignal?.aborted).toBe(true));
    resolveFetch({ ok: true, status: 200, json: responseJson });

    await waitFor(() =>
      expect(screen.queryByText('This chat is open in another tab too')).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(/other-tab-cleared chat/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/error connecting/i)).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem(ATHENA_SESSION_RECOVERY_KEY)).toBeNull();
  });

  it('restores the active conversation in the same tab after an OS reload, offering Retry for a cut-off reply', async () => {
    const user = userEvent.setup();
    let resolveFetch!: (value: unknown) => void;
    const fetchMock = vi.fn().mockImplementation(
      () => new Promise((resolve) => {
        resolveFetch = resolve;
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderAssistant();
    await checkIn(user, 3);
    await sendMessage(user, 'I am resting while the soup simmers');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await user.type(screen.getByRole('textbox', { name: /message athena/i }), 'half-typed thought');

    const snapshot = JSON.parse(window.sessionStorage.getItem(ATHENA_SESSION_RECOVERY_KEY) ?? '{}');
    expect(snapshot.input).toBe('half-typed thought');
    // Never written to localStorage.
    expect(Object.keys(window.localStorage)).not.toContain(ATHENA_SESSION_RECOVERY_KEY);

    // Simulate iOS discarding and reloading the tab mid-reply.
    cleanup();
    resolveFetch({ ok: true, status: 200, json: async () => ({ text: 'late' }) });
    renderAssistant();

    expect(screen.getByText('I am resting while the soup simmers')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /message athena/i })).toHaveValue('half-typed thought');
    expect(screen.getByText(/restored this conversation/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
  });
});
