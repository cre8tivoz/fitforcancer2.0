import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import App from '../App';
import {
  FATIGUE_STORAGE_KEY,
  SAVED_DATA_CLEAR_SIGNAL_KEY,
} from '../hooks/useFatigueState';
import {
  buildDeterministicPreviewReply,
  extractIntentionalCurrentFatigueScore,
  type PreviewTurnMessage,
} from '../components/preview/athenaStage1Fixtures';
import { buildConversationExportText, PRACTICE_EXPORT_NOTICE } from '../utils/chatExport';
import { ATHENA_RECIPE_INGREDIENTS } from '../utils/athenaRecipeIngredients';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.body.style.overflow = '';
  window.history.replaceState({}, '', '/');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const renderPreview = () => {
  window.history.replaceState({}, '', '/preview/athena');
  return render(
    <MemoryRouter initialEntries={['/preview/athena']}>
      <App />
    </MemoryRouter>,
  );
};

const chooseScenario = async (user: ReturnType<typeof userEvent.setup>, name: RegExp) => {
  await user.click(await screen.findByRole('button', { name: /preview scenarios/i }));
  await user.click(screen.getByRole('menuitemradio', { name }));
};

describe('Stage 1 preview: automated-review fixes', () => {
  it('1. Skip keeps yesterday’s score as an old score, never today’s', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn());
    renderPreview();
    await chooseScenario(user, /2\. returning visit/i);

    expect(screen.getByText(/Last recorded yesterday · 7\/10/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /skip & browse/i })[0]);

    expect(screen.queryByText(/Last recorded yesterday · 7\/10/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /energy bank, previously 7 out of 10/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /energy bank, currently/i })).not.toBeInTheDocument();
  });

  it('2. A number in chat that is not a current fatigue score is never saved as one', async () => {
    expect(extractIntentionalCurrentFatigueScore('I have 3 appointments this week', false)).toBeNull();
    expect(extractIntentionalCurrentFatigueScore('I walked for 5 minutes', false)).toBeNull();
    expect(extractIntentionalCurrentFatigueScore('I was 8/10 yesterday', false)).toBeNull();
    expect(extractIntentionalCurrentFatigueScore('My fatigue is 6 today', false)).toBe(6);

    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn());
    renderPreview();
    await user.type(screen.getByRole('textbox', { name: /message athena/i }), 'I have 3 appointments this week');
    await user.click(screen.getByRole('button', { name: /send message to ATHENA/i }));

    expect(screen.queryByRole('button', { name: /energy bank, currently 3/i })).not.toBeInTheDocument();
  });

  it('3. Retrying an interrupted reply honours a food restriction typed after the interruption', () => {
    const prompt = 'Something to eat and one gentle movement please.';
    const userTurn: PreviewTurnMessage = { id: 'u1', role: 'user', content: prompt };
    const interrupted: PreviewTurnMessage = {
      id: 'm1',
      role: 'model',
      isInterrupted: true,
      interruptedUserPrompt: prompt,
      content: 'Interrupted.',
    };
    const restriction: PreviewTurnMessage = { id: 'u2', role: 'user', content: 'Also no nuts if possible' };

    const reply = buildDeterministicPreviewReply({
      prompt,
      score: 7,
      history: [userTurn],
      constraintHistory: [userTurn, interrupted, restriction],
    });

    expect(reply.content).toMatch(/keeping clear of[^.]*nut/i);
    const recipeIds = reply.recommendations.filter((ref) => ref.kind === 'recipe').map((ref) => ref.id);
    for (const id of recipeIds) {
      const text = (ATHENA_RECIPE_INGREDIENTS[id] ?? []).join(' ').toLowerCase();
      expect(text.length).toBeGreaterThan(0);
      expect(text).not.toMatch(/\b(almond|cashew|walnut|hazelnut|pecan|pistachio|macadamia|peanut)s?\b/);
    }
  });

  it('3b. Retry keeps a later correction instead of re-applying the original prompt last', () => {
    const prompt = 'Something to drink please';
    const userTurn: PreviewTurnMessage = { id: 'u1', role: 'user', content: prompt };
    const interrupted: PreviewTurnMessage = { id: 'm1', role: 'model', isInterrupted: true, interruptedUserPrompt: prompt, content: 'Interrupted.' };
    const correction: PreviewTurnMessage = { id: 'u2', role: 'user', content: 'Actually no drinks, a proper meal' };
    const withCorrection = buildDeterministicPreviewReply({
      prompt,
      score: 4,
      history: [userTurn],
      constraintHistory: [userTurn, interrupted, correction],
    });
    const withoutCorrection = buildDeterministicPreviewReply({ prompt, score: 4, history: [userTurn] });
    expect(withCorrection.recommendations).not.toEqual(withoutCorrection.recommendations);
  });

  it('4a. Clear Saved Browser Data in the preview clears real saved data and signals other tabs', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn());
    window.localStorage.setItem(FATIGUE_STORAGE_KEY, '6');
    const setItem = vi.spyOn(window.localStorage, 'setItem');
    renderPreview();

    await user.click(await screen.findByRole('button', { name: /open fit for cancer menu/i }));
    const menu = screen.getByRole('menu', { name: /conversation options/i });
    await user.click(within(menu).getByRole('menuitem', { name: /clear saved browser data/i }));
    await user.click(within(menu).getByRole('button', { name: 'Clear data' }));

    expect(window.localStorage.getItem(FATIGUE_STORAGE_KEY)).toBeNull();
    expect(setItem.mock.calls.some(([key]) => key === SAVED_DATA_CLEAR_SIGNAL_KEY)).toBe(true);
    // The signal is removed straight away so it can fire again next time.
    expect(window.localStorage.getItem(SAVED_DATA_CLEAR_SIGNAL_KEY)).toBeNull();
  });

  it('4b. A clear in another tab resets an open preview chat', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn());
    renderPreview();
    await chooseScenario(user, /6\. interrupted reply/i);
    expect(screen.getByText(/something to eat and one gentle movement please/i)).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: SAVED_DATA_CLEAR_SIGNAL_KEY, newValue: String(Date.now()) }),
      );
    });

    expect(await screen.findByRole('heading', { name: /hello — i’m athena/i })).toBeInTheDocument();
    expect(screen.queryByText(/something to eat and one gentle movement please/i)).not.toBeInTheDocument();
  });

  it('5. A downloaded preview transcript is clearly labelled as practice content', () => {
    const messages = [
      { role: 'user' as const, content: 'Hello' },
      { role: 'model' as const, content: 'Hi there.' },
    ];
    const practice = buildConversationExportText(messages, '7 Dec 2026', { practice: true });
    expect(practice.split('\n')[0]).toMatch(/PRACTICE/);
    for (const line of PRACTICE_EXPORT_NOTICE) expect(practice).toContain(line);

    const real = buildConversationExportText(messages, '7 Dec 2026');
    expect(real).not.toMatch(/PRACTICE/);
  });
});
