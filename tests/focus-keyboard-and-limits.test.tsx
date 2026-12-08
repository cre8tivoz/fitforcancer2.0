import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import App from '../App';
import { buildRequestHistory, heldRequestContent, requestDietaryRestrictions } from '../hooks/useAthenaAssistant';
import { recipeConstraintsFor } from '../api/gemini';
import { ATHENA_MAX_MESSAGE_CHARS, ATHENA_MAX_TOTAL_CHARS } from '../utils/athenaLimits';
import type { AthenaTurnMessage } from '../hooks/useAthenaSession';

const renderAt = (route: string) => {
  window.history.replaceState({}, '', route);
  return render(
    <MemoryRouter initialEntries={[route]}>
      <App />
    </MemoryRouter>,
  );
};

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState({}, '', '/');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Recipe cards and dialog focus (#99, #100)', () => {
  it('keeps focus in the search box while typing filters the recipe cards', async () => {
    const user = userEvent.setup();
    renderAt('/nutrition');
    const search = await screen.findByPlaceholderText(/search ingredients or recipes/i);
    await user.click(search);
    await user.type(search, 'ginger');
    expect(search).toHaveFocus();
    await user.clear(search);
    expect(search).toHaveFocus();
  });

  it('returns focus to the recipe card only after the dialog closes', async () => {
    const user = userEvent.setup();
    renderAt('/nutrition');
    const [trigger] = await screen.findAllByRole('button', { name: /^open recipe:/i });
    expect(trigger).not.toHaveFocus();
    await user.click(trigger);
    const dialog = await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it('keeps Shift+Tab and Tab inside the dialog straight after it opens', async () => {
    const user = userEvent.setup();
    renderAt('/nutrition');
    const [trigger] = await screen.findAllByRole('button', { name: /^open recipe:/i });
    await user.click(trigger);
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));

    for (let i = 0; i < 12; i += 1) {
      await user.tab({ shift: true });
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    for (let i = 0; i < 12; i += 1) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });
});

describe('Filters are keyboard accessible (#102)', () => {
  it('opens the category menu from the keyboard, moves with arrow keys and selects', async () => {
    const user = userEvent.setup();
    renderAt('/nutrition');
    const trigger = await screen.findByRole('button', { name: /^category: all/i });
    trigger.focus();
    await user.keyboard('{Enter}');
    const items = await screen.findAllByRole('menuitemradio');
    expect(items[0]).toHaveAttribute('aria-checked', 'true');
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('button', { name: /^category: high protein/i })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: /^category: high protein/i })).toHaveFocus();
  });

  it('opens the energy menu from the keyboard and closes it with Escape', async () => {
    const user = userEvent.setup();
    renderAt('/nutrition');
    const trigger = await screen.findByRole('button', { name: /^energy:/i });
    trigger.focus();
    await user.keyboard('{ArrowDown}');
    expect(await screen.findByRole('menu')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it('supports arrow keys in the Movement energy filter menu', async () => {
    const user = userEvent.setup();
    renderAt('/exercise');
    const trigger = await screen.findByRole('button', { name: /^Energy: / });
    trigger.focus();
    await user.keyboard('{Enter}');
    const items = await screen.findAllByRole('menuitemradio');
    expect(items.map((item) => item.textContent)).toEqual(['All', 'Green', 'Yellow', 'Red']);
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: /^energy: green/i })).toHaveFocus();
  });

});

describe('Athena message size limits (#101)', () => {
  it('keeps an over-long draft unsent with a gentle note, then sends once shortened', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ text: 'Got it.', recommendations: [] }) });
    vi.stubGlobal('fetch', fetchMock);
    renderAt('/');

    const composer = screen.getByRole('textbox', { name: /message athena/i });
    const longText = 'a'.repeat(ATHENA_MAX_MESSAGE_CHARS + 1);
    fireEvent.change(composer, { target: { value: longText } });
    expect(screen.getByText(/a bit long for one message/i)).toBeInTheDocument();
    const send = screen.getByRole('button', { name: /send message to athena/i });
    expect(send).toBeDisabled();
    fireEvent.submit(composer.closest('form')!);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(composer).toHaveValue(longText);

    fireEvent.change(composer, { target: { value: 'Just a short note' } });
    expect(screen.queryByText(/a bit long for one message/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /send message to athena/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });

  it('trims the request so a long history never exceeds the server limits', () => {
    const transcript: AthenaTurnMessage[] = Array.from({ length: 20 }, (_, index) => ({
      id: `m${index}`,
      role: index % 2 === 0 ? 'user' : 'model',
      content: `${index}:`.padEnd(7000, 'x'),
    }));
    const history = buildRequestHistory(transcript, 'And one more question');
    const total = history.reduce((sum, turn) => sum + turn.content.length, 0);
    expect(total).toBeLessThanOrEqual(ATHENA_MAX_TOTAL_CHARS);
    expect(history[0].role).toBe('user');
    expect(history.at(-1)).toEqual({ role: 'user', content: 'And one more question' });
    expect(history.every((turn) => turn.content.length <= ATHENA_MAX_MESSAGE_CHARS)).toBe(true);
  });

  it("shortens Athena's old replies before dropping the person's own words", () => {
    const transcript: AthenaTurnMessage[] = [
      { id: 'u0', role: 'user', content: 'No dairy please, I am allergic to milk.' },
      ...Array.from({ length: 9 }, (_, index): AthenaTurnMessage[] => [
        { id: `m${index}`, role: 'model', content: 'r'.repeat(7500) },
        { id: `u${index + 1}`, role: 'user', content: `Thanks ${index}` },
      ]).flat(),
    ];
    const history = buildRequestHistory(transcript, 'Something to eat please');
    expect(history.reduce((sum, turn) => sum + turn.content.length, 0)).toBeLessThanOrEqual(ATHENA_MAX_TOTAL_CHARS);
    expect(history[0]).toEqual({ role: 'user', content: 'No dairy please, I am allergic to milk.' });
    expect(history[1].content).toMatch(/shortened/i);
    expect(history.at(-2)!.content).toBe('r'.repeat(7500));
    expect(history.at(-1)).toEqual({ role: 'user', content: 'Thanks 8\n\nSomething to eat please' });
  });

  it('caps a merged turn at the per-message limit', () => {
    const transcript: AthenaTurnMessage[] = [
      { id: 'u1', role: 'user', content: 'a'.repeat(6000) },
      { id: 'm1', role: 'model', content: 'interrupted', isInterrupted: true },
    ];
    const history = buildRequestHistory(transcript, 'b'.repeat(6000));
    expect(history).toHaveLength(1);
    expect(history[0].content.length).toBe(ATHENA_MAX_MESSAGE_CHARS);
    // The start (the earlier ask) and the end (the newest words) both survive.
    expect(history[0].content.startsWith('a'.repeat(3000))).toBe(true);
    expect(history[0].content.endsWith('b'.repeat(3000))).toBe(true);
  });

  it('sends food restrictions separately when trimming drops the message that said them', () => {
    const restriction = 'No dairy please, I am allergic to milk. No gluten. I am vegan.';
    const transcript: AthenaTurnMessage[] = Array.from({ length: 8 }, (_, index): AthenaTurnMessage[] => [
      { id: `u${index}`, role: 'user', content: (index === 0 ? `${restriction} ` : '').padEnd(7490, 'x') },
      { id: `m${index}`, role: 'model', content: 'r'.repeat(200) },
    ]).flat();
    const history = buildRequestHistory(transcript, 'Something to eat please');

    expect(history.reduce((sum, turn) => sum + turn.content.length, 0)).toBeLessThanOrEqual(ATHENA_MAX_TOTAL_CHARS);
    expect(history.every((turn) => turn.content.length <= ATHENA_MAX_MESSAGE_CHARS)).toBe(true);
    // The restriction was trimmed out of the history and nothing was written in the person's name…
    expect(history.some((turn) => turn.content.includes(restriction))).toBe(false);
    expect(history.some((turn) => /reminder/i.test(turn.content))).toBe(false);
    // …but it still reaches the server as structured context.
    const restrictions = requestDietaryRestrictions(transcript, 'Something to eat please');
    expect(restrictions?.excludedAllergens).toEqual(expect.arrayContaining(['milk', 'wheat']));
    expect(restrictions?.vegan).toBe(true);
  });

  it('includes stated food restrictions in the request context', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ text: 'Noted.', recommendations: [] }) });
    vi.stubGlobal('fetch', fetchMock);
    renderAt('/');
    await user.type(screen.getByRole('textbox', { name: /message athena/i }), 'I am allergic to milk, just so you know{Enter}');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.context.dietaryRestrictions).toEqual({ excludedAllergens: ['milk'] });
  });

  it('sends no restrictions when the person has not stated any', () => {
    expect(requestDietaryRestrictions([{ id: 'u1', role: 'user', content: 'Hello' }], 'Something to eat')).toBeUndefined();
  });

  it('keeps the original ask of a long held request', () => {
    const held = `Can you suggest a gentle dinner? ${'n'.repeat(5000)}`;
    const history = buildRequestHistory([], `${held}\n\n${'z'.repeat(7000)}`);
    expect(history[0].content.length).toBe(ATHENA_MAX_MESSAGE_CHARS);
    expect(history[0].content.startsWith('Can you suggest a gentle dinner?')).toBe(true);
    expect(history[0].content.endsWith('z'.repeat(3000))).toBe(true);
  });

  it("keeps a vegan request when a later message in the held turn says someone else is not vegan", () => {
    // The held request and the message sent while it waited are joined into one turn.
    const held = { turnId: 'u1', originalPrompt: 'Can I have a vegan recipe please?' };
    const transcript: AthenaTurnMessage[] = [
      { id: 'u1', role: 'user', content: held.originalPrompt },
      { id: 'm1', role: 'model', content: 'How is your energy today?', localOnly: true },
      { id: 'u2', role: 'user', content: 'My partner is not vegan' },
    ];
    const joined = heldRequestContent(held, transcript, '6');
    expect(requestDietaryRestrictions([], joined)).toEqual({ vegan: true });
    expect(recipeConstraintsFor({ history: [{ role: 'user', content: joined }] }).vegan).toBe(true);
    // A person's own "not vegan" still counts.
    expect(requestDietaryRestrictions([], "I'm not vegan, just something light")).toBeUndefined();
    expect(requestDietaryRestrictions([], "I'm vegetarian. My kids are not vegetarian.")).toEqual({ vegetarian: true });
  });
});

