import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import App from '../App';
import {
  broadcastSavedDataClear,
  FATIGUE_RECORDED_AT_STORAGE_KEY,
  FATIGUE_STORAGE_KEY,
  FATIGUE_ZONE_STORAGE_KEY,
  SAVED_DATA_CLEAR_SIGNAL_KEY,
  SAVED_DATA_CLEARED_AT_STORAGE_KEY,
} from '../hooks/useFatigueState';
import { ATHENA_SESSION_RECOVERY_KEY, saveRecoverySnapshot, trimForRecovery } from '../hooks/useAthenaSession';

type User = ReturnType<typeof userEvent.setup>;

const renderAssistant = () => {
  window.history.replaceState({}, '', '/assistant');
  return render(
    <MemoryRouter initialEntries={['/assistant']}>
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

const checkInFromBank = async (user: User, score: number) => {
  await user.click(screen.getByRole('button', { name: /^Energy Bank/ }));
  await user.click(screen.getByRole('button', { name: `Set fatigue score to ${score}` }));
};

const energyHistory = () => JSON.parse(window.localStorage.getItem('energy_history') || '[]');
const requestBody = (fetchMock: ReturnType<typeof vi.fn>, call = 0) => JSON.parse(fetchMock.mock.calls[call][1].body);

/** 11:00 yesterday (local time): always stale and always labelled "yesterday", whatever the hour now. */
const yesterdayMorning = () => {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  date.setHours(11, 0, 0, 0);
  return date.getTime();
};

const seedStaleScore = (score: number) => {
  window.localStorage.setItem(FATIGUE_STORAGE_KEY, String(score));
  window.localStorage.setItem(FATIGUE_ZONE_STORAGE_KEY, score >= 7 ? '🔴 Red' : score >= 4 ? '🟡 Yellow' : '🟢 Green');
  window.localStorage.setItem(FATIGUE_RECORDED_AT_STORAGE_KEY, String(yesterdayMorning()));
};

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.body.style.overflow = '';
  window.history.replaceState({}, '', '/');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Stage 2 /assistant working slice', () => {
  it('holds a food request without a fresh score and completes it from a free-text score plus a dairy restriction', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(
      jsonReply('At 7/10, here is something easy.', [{ kind: 'recipe', id: '12' }, { kind: 'movement', id: '16' }]),
    );
    vi.stubGlobal('fetch', fetchMock);
    renderAssistant();

    await send(user, 'Something to eat and one movement please');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText(/how is your fatigue today on a 0–10 scale/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /skip & browse/i })).toBeInTheDocument();

    await send(user, 'About a 7, and no dairy');

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = requestBody(fetchMock);
    expect(body.context.fatigueScore).toBe(7);
    // The original request and the added restriction arrive together, once.
    const lastTurn = body.history[body.history.length - 1];
    expect(lastTurn).toEqual({
      role: 'user',
      content: 'Something to eat and one movement please\n\nAbout a 7, and no dairy',
    });
    // Athena's local check-in prompt is never sent to the server.
    expect(JSON.stringify(body.history)).not.toMatch(/how is your fatigue today/i);

    expect(await screen.findByText(/here is something easy/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /view recipe/i })).toBeInTheDocument();
    expect(energyHistory()).toHaveLength(1);
    expect(energyHistory()[0]).toMatchObject({ score: 7 });
    expect(screen.getByRole('button', { name: 'Energy Bank, currently 7 out of 10' })).toBeInTheDocument();
  });

  it('asks for a whole number when the check-in answer is a decimal, then completes on a whole score', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(jsonReply('At 7/10, here is something easy.', [{ kind: 'recipe', id: '12' }]));
    vi.stubGlobal('fetch', fetchMock);
    renderAssistant();

    await send(user, 'Something to eat please');
    await send(user, '7.5');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText(/whole number from 0 to 10/i)).toBeInTheDocument();
    expect(energyHistory()).toHaveLength(0);

    await send(user, '7');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(requestBody(fetchMock).context.fatigueScore).toBe(7);
    expect(energyHistory()).toHaveLength(1);
  });

  it('drops the held request on a topic pivot and shows zero cards even if the server returns some', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(jsonReply('Of course. What is on your mind?', [{ kind: 'recipe', id: '12' }]));
    vi.stubGlobal('fetch', fetchMock);
    renderAssistant();

    await send(user, 'Can you suggest something to eat?');
    expect(fetchMock).not.toHaveBeenCalled();

    await send(user, 'Forget food, I just want to talk');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/what is on your mind/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /view recipe/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /set fatigue score to 7/i })).not.toBeInTheDocument();
    expect(energyHistory()).toHaveLength(0);
  });

  it('resolves the held request from a chip tap and records exactly one check-in', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(jsonReply('Here is a gentle option.', [{ kind: 'movement', id: '9' }]));
    vi.stubGlobal('fetch', fetchMock);
    renderAssistant();

    await send(user, 'One gentle movement please');
    const prompt = screen.getByText(/how is your fatigue today/i).closest('article, div') as HTMLElement;
    expect(prompt).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Set fatigue score to 5' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = requestBody(fetchMock);
    expect(body.context.fatigueScore).toBe(5);
    expect(body.history[body.history.length - 1].content).toBe('One gentle movement please');
    expect(await screen.findByText(/gentle option/i)).toBeInTheDocument();
    expect(energyHistory()).toHaveLength(1);
  });

  it('keeps a restriction sent while a request is held when a score chip later resolves it', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonReply('Noted — no dairy.'))
      .mockResolvedValueOnce(jsonReply('A dairy-free idea.', [{ kind: 'recipe', id: '12' }]));
    vi.stubGlobal('fetch', fetchMock);
    renderAssistant();

    await send(user, 'Something to eat please');
    expect(fetchMock).not.toHaveBeenCalled();
    await send(user, 'No dairy, I am allergic to milk');
    await screen.findByText('Noted — no dairy.');
    await user.click(screen.getAllByRole('button', { name: 'Set fatigue score to 6' })[0]);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const body = requestBody(fetchMock, 1);
    expect(body.context.fatigueScore).toBe(6);
    expect(body.history[body.history.length - 1]).toEqual({
      role: 'user',
      content: 'Something to eat please\n\nNo dairy, I am allergic to milk',
    });
  });

  it('restores a working Retry after a reload mid-reply to a chip-resolved request', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => new Promise(() => undefined)));
    const view = renderAssistant();

    await send(user, 'One gentle movement please');
    await user.click(screen.getByRole('button', { name: 'Set fatigue score to 5' }));
    await screen.findByText(/thinking/i);

    // Simulate iOS discarding the tab, then reloading it.
    view.unmount();
    const fetchMock = vi.fn().mockResolvedValue(jsonReply('Here is a gentle option.', [{ kind: 'movement', id: '9' }]));
    vi.stubGlobal('fetch', fetchMock);
    renderAssistant();

    expect(await screen.findByText(/interrupted when this page reloaded/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /retry/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = requestBody(fetchMock);
    expect(body.context.fatigueScore).toBe(5);
    expect(body.history[body.history.length - 1].content).toBe('One gentle movement please');
    expect(await screen.findByText('Here is a gentle option.')).toBeInTheDocument();
    expect(energyHistory()).toHaveLength(1);
  });

  it('sends a safety question straight to Athena, never behind the fatigue check-in', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(FATIGUE_STORAGE_KEY, '4');
    const fetchMock = vi.fn().mockResolvedValue(jsonReply('Please contact your treating team now.', [{ kind: 'movement', id: '16' }]));
    vi.stubGlobal('fetch', fetchMock);
    renderAssistant();

    await send(user, 'I have chest pain and trouble breathing. What should I do?');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/contact your treating team/i)).toBeInTheDocument();
    expect(screen.queryByText(/how is your fatigue today/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /view movement/i })).not.toBeInTheDocument();
  });

  it('sends a breathing safety question straight to Athena even with no score yet', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(jsonReply('Please call 000 or your treating team now.'));
    vi.stubGlobal('fetch', fetchMock);
    renderAssistant();

    await send(user, 'I am gasping for breath. What should I do about my breathing?');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/call 000 or your treating team/i)).toBeInTheDocument();
    expect(screen.queryByText(/how is your fatigue today/i)).not.toBeInTheDocument();
  });

  it('records an explicit score said alongside a topic pivot', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(jsonReply('Of course, let us talk.'));
    vi.stubGlobal('fetch', fetchMock);
    renderAssistant();

    await send(user, 'Something to eat please');
    await send(user, 'My fatigue is 7. Forget food, I just want to talk');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(requestBody(fetchMock).context.fatigueScore).toBe(7);
    expect(energyHistory()).toHaveLength(1);
    expect(await screen.findByText('Of course, let us talk.')).toBeInTheDocument();
  });

  it('keeps Retry available after a score acknowledgement follows a failed reply', async () => {
    const user = userEvent.setup();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce(jsonReply('Back again — here is a gentle idea.'));
    vi.stubGlobal('fetch', fetchMock);
    renderAssistant();
    await checkInFromBank(user, 6);

    await send(user, 'Tell me about pacing');
    expect(await screen.findByRole('button', { name: /retry/i })).toBeInTheDocument();
    await checkInFromBank(user, 3);
    expect(screen.getByText(/your fatigue is now 3\/10/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /retry/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(requestBody(fetchMock, 1).context.fatigueScore).toBe(3);
    const reply = await screen.findByText(/here is a gentle idea/i);
    const acknowledgement = screen.getByText(/your fatigue is now 3\/10/i);
    // The new reply takes the interrupted reply's place, before the note.
    expect(reply.compareDocumentPosition(acknowledgement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('does not restore a recovery snapshot saved before a clear in another tab', () => {
    window.sessionStorage.setItem(
      ATHENA_SESSION_RECOVERY_KEY,
      JSON.stringify({
        version: 1,
        savedAt: Date.now() - 60_000,
        messages: [{ id: 'u1', role: 'user', content: 'A private message from before the clear' }],
        input: '',
        pendingRequest: null,
        hasStartedConversation: true,
        recordedCheckInKeys: [],
      }),
    );
    broadcastSavedDataClear();
    renderAssistant();
    expect(screen.queryByText('A private message from before the clear')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /hello — i’m athena/i })).toBeInTheDocument();
    expect(window.sessionStorage.getItem(ATHENA_SESSION_RECOVERY_KEY)).toBeNull();
  });

  it('never pairs an old untimestamped score with another tab’s newer timestamp', async () => {
    window.sessionStorage.setItem(FATIGUE_STORAGE_KEY, '8');
    window.localStorage.setItem(FATIGUE_STORAGE_KEY, '3');
    window.localStorage.setItem(FATIGUE_RECORDED_AT_STORAGE_KEY, String(Date.now()));
    renderAssistant();
    expect(await screen.findByText('Previously recorded · 8/10')).toBeInTheDocument();
  });

  it('closes an open detail sheet when the fatigue score changes', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonReply('An idea.', [{ kind: 'recipe', id: '12' }])));
    renderAssistant();
    await checkInFromBank(user, 3);
    await send(user, 'Something to eat please');
    await user.click(await screen.findByRole('button', { name: /view recipe/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    // Change the score while the sheet is open (the header sits behind the modal).
    fireEvent.click(screen.getByRole('button', { name: /^Energy Bank/, hidden: true }));
    fireEvent.click(await screen.findByRole('button', { name: 'Set fatigue score to 7', hidden: true }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // The conversation is still there; only the sheet closed.
    expect(screen.getByText('An idea.')).toBeInTheDocument();
  });

  it('never trims a held request or its later restrictions out of the recovery snapshot', () => {
    const held = { id: 'held', role: 'user' as const, content: 'A recipe please' };
    const chat = Array.from({ length: 90 }, (_, index) => ({
      id: `m${index}`,
      role: (index % 2 ? 'model' : 'user') as 'user' | 'model',
      content: index === 1 ? 'No dairy, I am allergic to milk' : `message ${index}`,
    }));
    const trimmed = trimForRecovery([held, ...chat], { turnId: 'held', originalPrompt: 'A recipe please' });
    expect(trimmed[0]).toBe(held);
    expect(trimmed.map((message) => message.content)).toContain('No dairy, I am allergic to milk');
    // Without a held request the normal cap applies.
    expect(trimForRecovery([held, ...chat], null)).toHaveLength(80);
  });

  it('removes the previous recovery snapshot when a new one is too large to save', () => {
    const snapshot = (content: string) => ({
      version: 1,
      savedAt: Date.now(),
      messages: [{ id: 'held', role: 'user' as const, content }],
      input: '',
      pendingRequest: { turnId: 'held', originalPrompt: 'A recipe please' },
      hasStartedConversation: true,
      recordedCheckInKeys: [],
    });
    saveRecoverySnapshot(snapshot('A recipe please'));
    expect(window.sessionStorage.getItem(ATHENA_SESSION_RECOVERY_KEY)).not.toBeNull();

    // Too big to save: the older snapshot (without the later allergy) must go.
    saveRecoverySnapshot(snapshot(`No dairy. ${'x'.repeat(300_000)}`));
    expect(window.sessionStorage.getItem(ATHENA_SESSION_RECOVERY_KEY)).toBeNull();
  });

  it('still sends the cross-tab clear signal when the clear marker cannot be written', () => {
    const realSetItem = window.localStorage.setItem.bind(window.localStorage);
    const setItem = vi.spyOn(window.localStorage, 'setItem').mockImplementation((key: string, value: string) => {
      if (key === SAVED_DATA_CLEARED_AT_STORAGE_KEY) throw new Error('quota');
      realSetItem(key, value);
    });
    broadcastSavedDataClear();
    expect(setItem.mock.calls.some(([key]) => key === SAVED_DATA_CLEAR_SIGNAL_KEY)).toBe(true);
    setItem.mockRestore();
  });

  it('reports a partial clear when the browser blocks the clear marker', () => {
    const realSetItem = window.localStorage.setItem.bind(window.localStorage);
    const setItem = vi.spyOn(window.localStorage, 'setItem').mockImplementation((key: string, value: string) => {
      if (key === SAVED_DATA_CLEARED_AT_STORAGE_KEY) throw new Error('blocked');
      realSetItem(key, value);
    });
    expect(broadcastSavedDataClear()).toBe(false);
    setItem.mockRestore();
    expect(broadcastSavedDataClear()).toBe(true);
  });

  it('tells the person to close other tabs when a clear could not reach them', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(FATIGUE_STORAGE_KEY, '4');
    renderAssistant();
    const realSetItem = window.localStorage.setItem.bind(window.localStorage);
    vi.spyOn(window.localStorage, 'setItem').mockImplementation((key: string, value: string) => {
      if (key === SAVED_DATA_CLEARED_AT_STORAGE_KEY) throw new Error('blocked');
      realSetItem(key, value);
    });
    await user.click(screen.getByRole('button', { name: 'Open Fit for Cancer menu' }));
    await user.click(screen.getByRole('menuitem', { name: /clear saved browser data/i }));
    await user.click(screen.getByRole('button', { name: /^clear data$/i }));
    expect(await screen.findByText(/close any other open fit for cancer tabs/i)).toBeInTheDocument();
  });

  it('offers a one-tap confirmation for a stale score and keeps it stale when the person skips', async () => {
    const user = userEvent.setup();
    seedStaleScore(7);
    const fetchMock = vi.fn().mockResolvedValue(jsonReply('Here you go.', [{ kind: 'recipe', id: '10' }]));
    vi.stubGlobal('fetch', fetchMock);
    renderAssistant();

    expect(await screen.findByText('Last recorded yesterday · 7/10')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Energy Bank, previously 7 out of 10' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /skip & browse/i }));
    expect(screen.queryByText('Last recorded yesterday · 7/10')).not.toBeInTheDocument();
    // Skipping never turns yesterday's score into today's.
    expect(screen.getByRole('button', { name: 'Energy Bank, previously 7 out of 10' })).toBeInTheDocument();
    expect(energyHistory()).toHaveLength(0);

    await send(user, 'Something to eat please');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText(/Last recorded yesterday · 7\/10\. Would you like to keep 7\/10/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Confirm 7/10' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(requestBody(fetchMock).context.fatigueScore).toBe(7);
    expect(energyHistory()).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Energy Bank, currently 7 out of 10' })).toBeInTheDocument();
  });

  it('treats a legacy untimestamped score as needing confirmation', async () => {
    window.localStorage.setItem(FATIGUE_STORAGE_KEY, '4');
    window.localStorage.setItem(FATIGUE_ZONE_STORAGE_KEY, '🟡 Yellow');
    renderAssistant();
    expect(await screen.findByText('Previously recorded · 4/10')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm 4/10' })).toBeInTheDocument();
  });

  it('never saves historical, hypothetical or quantity numbers from chat as a fatigue score', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonReply('Thanks for telling me.')));
    renderAssistant();

    await send(user, 'I was 8/10 yesterday and if I hit 9/10 tomorrow I will rest');
    await screen.findByText('Thanks for telling me.');
    await send(user, 'I have 3 appointments this week');
    await waitFor(() => expect(screen.getAllByText('Thanks for telling me.')).toHaveLength(2));

    expect(energyHistory()).toHaveLength(0);
    expect(window.localStorage.getItem(FATIGUE_STORAGE_KEY)).toBeNull();
  });

  it('sends deterministic swap exclusions only for the requested domain', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonReply('One of each.', [{ kind: 'movement', id: '16' }, { kind: 'recipe', id: '10' }]))
      .mockResolvedValueOnce(jsonReply('Another movement.', [{ kind: 'movement', id: '17' }]))
      .mockResolvedValueOnce(jsonReply('And another.', [{ kind: 'movement', id: '18' }]));
    vi.stubGlobal('fetch', fetchMock);
    renderAssistant();
    await checkInFromBank(user, 7);

    await send(user, 'Something to eat and one movement please');
    await screen.findByText('One of each.');
    expect(requestBody(fetchMock, 0).context.excludedMovementIds).toBeUndefined();

    await send(user, 'Another movement please');
    await screen.findByText('Another movement.');
    expect(requestBody(fetchMock, 1).context.excludedMovementIds).toEqual(['16']);
    expect(requestBody(fetchMock, 1).context.excludedRecipeIds).toBeUndefined();

    await send(user, 'A different movement');
    await screen.findByText('And another.');
    expect(requestBody(fetchMock, 2).context.excludedMovementIds).toEqual(['16', '17']);
  });

  it('aborts a streaming reply when fatigue changes, shows no false error, and retries with the new score without a duplicate check-in', async () => {
    const user = userEvent.setup();
    const encoder = new TextEncoder();
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    let firstSignal: AbortSignal | undefined;
    const fetchMock = vi
      .fn()
      .mockImplementationOnce((_url: string, init: RequestInit) => {
        firstSignal = init.signal ?? undefined;
        const stream = new ReadableStream<Uint8Array>({ start(next) { controller = next; } });
        return Promise.resolve(new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } }));
      })
      .mockResolvedValueOnce(jsonReply('A yellow-band option.', [{ kind: 'movement', id: '9' }]));
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderAssistant();

    await checkInFromBank(user, 7);
    await send(user, 'One movement please');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    controller.enqueue(encoder.encode('event: delta\ndata: {"text":"For a red day, try"}\n\n'));
    expect(await screen.findByText('For a red day, try')).toBeInTheDocument();

    // Energy Bank stays usable while Athena is streaming.
    await checkInFromBank(user, 4);
    expect(firstSignal?.aborted).toBe(true);

    // Late chunks and cards from the old score never land.
    try {
      controller.enqueue(encoder.encode('event: delta\ndata: {"text":" Diaphragmatic Breathing"}\n\n'));
      controller.enqueue(encoder.encode('event: done\ndata: {"recommendations":[{"kind":"movement","id":"16"}]}\n\n'));
      controller.close();
    } catch {
      // Already cancelled.
    }
    await act(async () => { await Promise.resolve(); });

    expect(screen.queryByText(/Diaphragmatic Breathing/)).not.toBeInTheDocument();
    expect(screen.queryByText(/error connecting/i)).not.toBeInTheDocument();
    expect(screen.getByText(/stopped that reply because your fatigue changed to 4\/10/i)).toBeInTheDocument();
    expect(energyHistory().map((entry: { score: number }) => entry.score)).toEqual([7, 4]);

    await user.click(screen.getByRole('button', { name: /retry/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(requestBody(fetchMock, 1).context.fatigueScore).toBe(4);
    expect(await screen.findByText('A yellow-band option.')).toBeInTheDocument();
    expect(energyHistory()).toHaveLength(2);
  });

  it('cancels a streaming reply when Clear Saved Browser Data runs from the logo menu', async () => {
    const user = userEvent.setup();
    let signal: AbortSignal | undefined;
    const fetchMock = vi.fn().mockImplementation((_url: string, init: RequestInit) => {
      signal = init.signal ?? undefined;
      return new Promise(() => undefined);
    });
    vi.stubGlobal('fetch', fetchMock);
    renderAssistant();

    await send(user, 'Tell me about pacing');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: /open fit for cancer menu/i }));
    await user.click(screen.getByRole('menuitem', { name: /clear saved browser data/i }));
    await user.click(screen.getByRole('button', { name: 'Clear data' }));

    expect(signal?.aborted).toBe(true);
    expect(screen.queryByText('Tell me about pacing')).not.toBeInTheDocument();
    expect(screen.queryByText(/error connecting/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /hello — i’m athena/i })).toBeInTheDocument();
  });

  it('opens recipe and movement details with zero AI calls and closes them with the Back gesture', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(
      jsonReply('Two ideas.', [{ kind: 'recipe', id: '12' }, { kind: 'movement', id: '16' }]),
    );
    vi.stubGlobal('fetch', fetchMock);
    renderAssistant();
    await checkInFromBank(user, 8);
    await send(user, 'Something to eat and one movement please');
    await screen.findByText('Two ideas.');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const viewRecipe = screen.getByRole('button', { name: /view recipe: energy blitz greek yoghurt/i });
    await user.click(viewRecipe);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: /energy blitz greek yoghurt/i })).toBeInTheDocument();
    expect(screen.getByTestId('athena-detail-surface')).toHaveStyle({ opacity: '1' });
    expect(window.location.pathname).toBe('/assistant');
    expect(window.location.search).toBe('');

    // Android Back / iOS edge swipe.
    act(() => {
      window.history.back();
    });
    fireEvent.popState(window);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(viewRecipe).toHaveFocus());

    await user.click(screen.getByRole('button', { name: /view movement: diaphragmatic breathing/i }));
    expect(await screen.findByText(/how to do it/i)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('opens the carer PDF in a new tab without leaving the chat', async () => {
    const user = userEvent.setup();
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:carer-summary');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const clicked: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this);
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonReply('Hi there.')));
    renderAssistant();
    await send(user, 'Hello');
    await user.click(screen.getByRole('button', { name: /open fit for cancer menu/i }));
    await user.click(screen.getByRole('menuitem', { name: /carer summary pdf/i }));
    await waitFor(() => expect(clicked.some((link) => link.href === 'blob:carer-summary')).toBe(true));
    const pdfLink = clicked.find((link) => link.href === 'blob:carer-summary')!;
    expect(pdfLink.target).toBe('_blank');
    expect(window.location.pathname).toBe('/assistant');
    expect(screen.getByText('Hello')).toBeInTheDocument();
  });
});
