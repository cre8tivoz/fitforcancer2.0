import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useNavigate } from 'react-router-dom';

import App from '../App';

const BackToPreviewHelper = () => {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate('/preview/athena')}>
      Return to preview
    </button>
  );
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

const renderPreviewRoute = (initialEntries = ['/preview/athena']) => {
  window.history.replaceState({}, '', initialEntries[0]);
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <App />
    </MemoryRouter>,
  );
};

describe('ATHENA Stage 1 mobile design preview (/preview/athena)', () => {
  it('renders a calm first-visit welcome without calling Gemini and keeps live / intact beside the Stage 2 /assistant', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    renderPreviewRoute();

    expect(await screen.findByRole('heading', { name: /hello — i’m athena/i })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /fit for cancer/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Athena' })).toBeInTheDocument();

    // Composer is immediately usable with no score gate
    const composer = screen.getByRole('textbox', { name: /message athena/i });
    expect(composer).toBeEnabled();

    // Non-chat entry links for Food, Movement and Australian Resources are immediately accessible
    expect(screen.getByRole('link', { name: 'Food' })).toHaveAttribute('href', '/nutrition');
    expect(screen.getByRole('link', { name: 'Movement' })).toHaveAttribute('href', '/exercise');
    expect(screen.getByRole('link', { name: 'Australian Resources' })).toHaveAttribute('href', '/resources');


    // Scenario switcher and secondary utilities stay collapsed by default
    expect(screen.getByRole('button', { name: /preview scenarios/i })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: /open fit for cancer menu/i })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    // Verify existing / and /assistant entry routes remain untouched
    cleanup();
    renderPreviewRoute(['/']);
    expect(screen.getByRole('heading', { name: /Welcome to Fit For Cancer/i })).toBeInTheDocument();

    cleanup();
    renderPreviewRoute(['/assistant']);
    expect(screen.getByRole('heading', { name: 'Athena' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /preview scenarios/i })).not.toBeInTheDocument();
  });

  it('shows a bright lime logo hint with a pointer, closes on × or menu tap, and fades after ten seconds', async () => {
    renderPreviewRoute();
    const hint = await screen.findByTestId('logo-menu-hint');
    expect(hint.querySelector('.bg-neon-blue.text-neon-dark')).not.toBeNull();
    expect(within(hint).getByText('▲')).toHaveAttribute('aria-hidden', 'true');

    // × closes immediately and the dismissal is remembered for this tab
    fireEvent.click(within(hint).getByRole('button', { name: 'Dismiss menu hint' }));
    expect(screen.queryByTestId('logo-menu-hint')).toBeNull();
    cleanup();
    renderPreviewRoute();
    expect(screen.queryByTestId('logo-menu-hint')).toBeNull();

    // Opening the logo menu also closes it immediately
    cleanup();
    sessionStorage.clear();
    renderPreviewRoute();
    expect(screen.getByTestId('logo-menu-hint')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /open fit for cancer menu/i }));
    expect(screen.queryByTestId('logo-menu-hint')).toBeNull();

    // Left alone, it stays for the full ten seconds before fading away
    cleanup();
    sessionStorage.clear();
    vi.useFakeTimers();
    try {
      renderPreviewRoute();
      expect(screen.getByLabelText('Dismiss menu hint')).toBeVisible();
      act(() => vi.advanceTimersByTime(9_000));
      expect(screen.getByLabelText('Dismiss menu hint')).toBeVisible();
      act(() => vi.advanceTimersByTime(1_000));
      expect(screen.queryByLabelText('Dismiss menu hint')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('opens the carer PDF in a new tab and keeps chat + fatigue score across logo-menu routes, with no duplicate footer Resources link', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn());
    const createObjectURL = vi.fn(() => 'blob:carer-summary');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
    const clickedLinks: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clickedLinks.push(this);
    });
    window.history.replaceState({}, '', '/preview/athena');

    render(
      <MemoryRouter initialEntries={['/preview/athena']}>
        <App />
        <BackToPreviewHelper />
      </MemoryRouter>,
    );

    // Start a conversation and record 7/10
    const composer = await screen.findByRole('textbox', { name: /message athena/i });
    await user.type(composer, 'Something to eat and one movement please{Enter}');
    await user.click(await screen.findByRole('button', { name: /set fatigue score to 7/i }));
    expect(await screen.findAllByRole('button', { name: /view (recipe|movement)/i })).not.toHaveLength(0);
    const cardCount = screen.getAllByRole('button', { name: /view (recipe|movement)/i }).length;

    // No stray Resources link under the composer; still one tap away in the logo menu
    const composerRegion = screen.getByRole('textbox', { name: /message athena/i }).closest('form')!.parentElement!;
    expect(within(composerRegion).queryByRole('link', { name: /australian resources/i })).toBeNull();

    // Carer PDF opens in a separate tab instead of replacing this one
    await user.click(screen.getByRole('button', { name: /open fit for cancer menu/i }));
    await user.click(screen.getByRole('menuitem', { name: /carer summary pdf/i }));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const pdfLink = clickedLinks.find((link) => link.href === 'blob:carer-summary');
    expect(pdfLink).toBeDefined();
    expect(pdfLink!.target).toBe('_blank');
    expect(pdfLink!.rel).toContain('noopener');

    // Every logo-menu destination navigates in-app and returning keeps the session intact
    for (const [label, heading] of [
      [/australian resources/i, /evidence & resources/i],
      [/browse food/i, null],
      [/browse movement/i, null],
      [/about fit for cancer/i, null],
    ] as const) {
      await user.click(screen.getByRole('button', { name: /open fit for cancer menu/i }));
      const item = screen.getByRole('menuitem', { name: label });
      expect(item.tagName).toBe('A');
      await user.click(item);
      expect(screen.queryByRole('textbox', { name: /message athena/i })).toBeNull();
      if (heading) expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Return to preview' }));
      expect(await screen.findAllByRole('button', { name: /view (recipe|movement)/i })).toHaveLength(cardCount);
      expect(screen.getByText('Something to eat and one movement please')).toBeInTheDocument();
      expect(screen.getAllByText(/7\/10/).length).toBeGreaterThan(0);
    }
  });

  it('holds Step 1 request and resolves via UI tap, free-text score + dairy constraint, or topic pivot', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    renderPreviewRoute();

    const composer = await screen.findByRole('textbox', { name: /message athena/i });
    await user.type(composer, 'Something to eat and one movement please{Enter}');

    // Welcome space is reclaimed, composer clears, and Athena asks once for fatigue
    expect(composer).toHaveValue('');
    expect(screen.queryByRole('heading', { name: /hello — i’m athena/i })).not.toBeInTheDocument();
    expect(await screen.findByText(/how is your fatigue today on a 0–10 scale/i)).toBeInTheDocument();

    // Resolve via free-text reply carrying score and dairy constraint:
    // "Something to eat" enforces solidOnly + dairy-free returns honest Red solid gap alongside movement
    await user.type(composer, 'About a 7, and no dairy{Enter}');

    expect(await screen.findByText(/keeping clear of dairy/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Diaphragmatic Breathing' })).toBeInTheDocument();
    expect(screen.getByText(/no recipe in this energy band fits those food constraints cleanly/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /view recipe/i })).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    // Historical / hypothetical numbers in prose must not overwrite current score (7/10)
    await user.type(composer, 'I was 2/10 yesterday and might be 9/10 tomorrow{Enter}');
    expect(screen.getByRole('button', { name: /currently 7 out of 10/i })).toBeInTheDocument();

    // Non-solid request with free-text "About a 7, and no dairy" returns dairy-free drink + movement
    await user.click(screen.getByRole('button', { name: /preview scenarios/i }));
    await user.click(screen.getByRole('menuitemradio', { name: /1\. first visit/i }));
    await user.type(
      screen.getByRole('textbox', { name: /message athena/i }),
      'One recipe and one movement please{Enter}',
    );
    expect(await screen.findByText(/how is your fatigue today/i)).toBeInTheDocument();

    await user.type(
      screen.getByRole('textbox', { name: /message athena/i }),
      'About a 7, and no dairy{Enter}',
    );
    expect(await screen.findByRole('heading', { name: 'Hydrating Watermelon & Mint Cooler' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Diaphragmatic Breathing' })).toBeInTheDocument();

    // Topic pivot cancels a held request cleanly without cards
    await user.click(screen.getByRole('button', { name: /preview scenarios/i }));
    await user.click(screen.getByRole('menuitemradio', { name: /1\. first visit/i }));

    await user.type(
      screen.getByRole('textbox', { name: /message athena/i }),
      'Something to eat and one movement please{Enter}',
    );
    expect(await screen.findByText(/how is your fatigue today/i)).toBeInTheDocument();

    await user.type(
      screen.getByRole('textbox', { name: /message athena/i }),
      'Forget food, I just want to talk{Enter}',
    );
    expect(await screen.findByText(/no food or movement cards right now/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /view recipe/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /view movement/i })).not.toBeInTheDocument();

    // UI score tap resolves held request directly (solid Red recipe + Red movement)
    await user.click(screen.getByRole('button', { name: /preview scenarios/i }));
    await user.click(screen.getByRole('menuitemradio', { name: /1\. first visit/i }));
    await user.type(
      screen.getByRole('textbox', { name: /message athena/i }),
      'Something to eat and one movement please{Enter}',
    );
    await user.click(await screen.findByRole('button', { name: 'Set fatigue score to 7' }));
    expect(await screen.findByRole('heading', { name: 'Energy Blitz Greek Yoghurt' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Diaphragmatic Breathing' })).toBeInTheDocument();
  });

  it('supports returning stale-score single-tap confirm and the 27 Nov vent-only journey', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn());

    renderPreviewRoute();

    // Switch to Scenario 2: Returning visit (stale score)
    await user.click(await screen.findByRole('button', { name: /preview scenarios/i }));
    await user.click(screen.getByRole('menuitemradio', { name: /2\. returning visit/i }));

    expect(screen.getByText(/Last recorded yesterday · 7\/10/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Choose new score' }));
    expect(screen.getAllByRole('button', { name: 'Set fatigue score to 7' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Confirm 7/10' })).toBeNull();
    await user.click(screen.getByRole('button', { name: /energy bank, previously/i }));
    const bank = screen.getByRole('region', { name: 'Energy Bank check-in' });
    expect(within(bank).getByRole('link')).toHaveAttribute('href', '/energy-bank');
    await user.click(within(bank).getByRole('button', { name: 'Confirm 7/10' }));
    expect(screen.queryByText(/Last recorded yesterday · 7\/10/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /energy bank, currently 7 out of 10/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Fatigue 7/10' }));
    await user.click(screen.getByRole('button', { name: 'Set fatigue score to 5' }));
    const trigger = screen.getByRole('button', { name: /energy bank, currently 5/i });
    await user.click(trigger);
    expect(screen.getByRole('button', { name: 'Set fatigue score to 5' })).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: 'Set fatigue score to 3' }));
    expect(screen.getByRole('button', { name: 'Fatigue 3/10' })).toBeVisible();

    // Switch to Scenario 3: 27 Nov vent-only journey
    await user.click(screen.getByRole('button', { name: /preview scenarios/i }));
    await user.click(screen.getByRole('menuitemradio', { name: /3\. 27 nov chat only/i }));

    expect(await screen.findByText(/Warm and brief/i)).toBeInTheDocument();
    expect(screen.getByText(/Take good care today/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /view recipe/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /view movement/i })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /message athena/i })).toBeEnabled();
  });

  it('renders the 6-card repeat fixture quietly, performs domain-scoped swaps, and preserves scroll across detail sheet open/close', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/preview/athena');

    renderPreviewRoute();

    await user.click(await screen.findByRole('button', { name: /preview scenarios/i }));
    await user.click(screen.getByRole('menuitemradio', { name: /4b\. six-card walkthrough/i }));

    // All 6 recorded repeat items (16, 17, 18 + 10, 11, 12) render cleanly
    expect(await screen.findByRole('heading', { name: 'Diaphragmatic Breathing' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Hydrating Watermelon & Mint Cooler' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ankle Flex & Point' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'The "Crash" Shake' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Seated Shoulder Shrugs' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Energy Blitz Greek Yoghurt' })).toBeInTheDocument();

    // Safety notes stay inside the detail sheet rather than cluttering chat cards
    expect(screen.queryByText(/Treatment-side-effect note/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Things to watch/i)).not.toBeInTheDocument();

    // Scroll away from bottom before opening a card
    const log = screen.getByRole('log', { name: /athena conversation/i });
    Object.defineProperty(log, 'scrollHeight', { configurable: true, value: 1400 });
    Object.defineProperty(log, 'clientHeight', { configurable: true, value: 500 });
    Object.defineProperty(log, 'scrollTop', { configurable: true, writable: true, value: 180 });
    fireEvent.scroll(log);

    const viewRecipeBtn = screen.getByRole('button', {
      name: /view recipe: hydrating watermelon & mint cooler/i,
    });
    await user.click(viewRecipeBtn);

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Treatment-side-effect note/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    // Close and verify scrollTop + focus restoration without yanking to bottom
    await user.click(
      within(dialog).getByRole('button', { name: /close hydrating watermelon & mint cooler/i }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(log.scrollTop).toBe(180);
    expect(viewRecipeBtn).toHaveFocus();

    // Swap movement deterministically via excludedMovementIds
    const composer = screen.getByRole('textbox', { name: /message athena/i });
    await user.type(composer, 'Another movement please{Enter}');
    expect(await screen.findByRole('heading', { name: 'Gentle Bed Rotations' })).toBeInTheDocument();
  });

  it('supports changed fatigue anchoring, interrupted-reply single Retry, clear data, and Resources draft continuity', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn());
    window.history.replaceState({}, '', '/preview/athena');

    render(
      <MemoryRouter initialEntries={['/preview/athena']}>
        <App />
        <BackToPreviewHelper />
      </MemoryRouter>,
    );

    // Scenario 5: Changed fatigue (7/10 -> 4/10)
    await user.click(await screen.findByRole('button', { name: /preview scenarios/i }));
    await user.click(screen.getByRole('menuitemradio', { name: /5\. fatigue changed/i }));

    expect(await screen.findByText(/suggested at 7\/10/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Short Easy Walk' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Protein-Packed Berry Smoothie' })).toBeInTheDocument();

    // Scenario 6: Interrupted reply preserves draft and resolves cleanly via Retry
    await user.click(screen.getByRole('button', { name: /preview scenarios/i }));
    await user.click(screen.getByRole('menuitemradio', { name: /6\. interrupted reply/i }));

    const composer = screen.getByRole('textbox', { name: /message athena/i });
    expect(composer).toHaveValue('Also no nuts if possible');
    expect(screen.queryByRole('button', { name: /view recipe/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Diaphragmatic Breathing' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Energy Blitz Greek Yoghurt' })).toBeInTheDocument();
    expect(composer).toHaveValue('Also no nuts if possible');

    // Navigating to Resources and back preserves preview transcript and unsent draft
    await user.click(screen.getByRole('button', { name: /open fit for cancer menu/i }));
    await user.click(screen.getByRole('menuitem', { name: 'Australian Resources' }));
    expect(await screen.findByRole('heading', { name: /Evidence & Resources/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Return to preview' }));
    expect(await screen.findByRole('heading', { name: 'Diaphragmatic Breathing' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /message athena/i })).toHaveValue('Also no nuts if possible');

    // Verify logomark menu Clear Saved Browser Data flow
    await user.click(screen.getByRole('button', { name: /open fit for cancer menu/i }));
    const menu = screen.getByRole('menu', { name: /conversation options/i });
    expect(within(menu).getByText(/helps keep the app free · not treatment support/i)).toBeInTheDocument();

    await user.click(within(menu).getByRole('menuitem', { name: /clear saved browser data/i }));
    expect(within(menu).getByText(/clears this chat, any unsent draft/i)).toBeInTheDocument();
    await user.click(within(menu).getByRole('button', { name: 'Clear data' }));

    expect(await screen.findByRole('heading', { name: /hello — i’m athena/i })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /message athena/i })).toHaveValue('');
  });
});
