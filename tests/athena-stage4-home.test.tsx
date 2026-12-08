import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';

import App from '../App';
import { JUST_A_CHAT_GREETING } from '../hooks/useAthenaAssistant';
import { ATHENA_SESSION_RECOVERY_KEY } from '../hooks/useAthenaSession';
import { resetPwaUpdateForTests, setPwaUpdateStatusForTests } from '../hooks/usePwaUpdate';
import { athenaPathFor, resolveHomeEntry } from '../utils/homeEntry';

const LocationProbe = () => {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
};

const renderAt = (route = '/') => {
  window.history.replaceState({}, '', route);
  return render(
    <MemoryRouter initialEntries={[route]}>
      <App />
      <LocationProbe />
    </MemoryRouter>,
  );
};

const composer = () => screen.getByRole('textbox', { name: /message athena/i });

const setOnline = (online: boolean) => {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => online });
  act(() => {
    window.dispatchEvent(new Event(online ? 'online' : 'offline'));
  });
};

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState({}, '', '/');
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => true });
  resetPwaUpdateForTests();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Stage 4: Athena is the home screen', () => {
  it('renders the unified Athena experience at / on its own, outside the six-tab layout', () => {
    renderAt('/');
    expect(screen.getByRole('heading', { name: /hello — i’m athena/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /open fit for cancer menu/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Energy Bank/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /open navigation menu/i })).not.toBeInTheDocument();
  });

  it('sends old /assistant bookmarks to / and keeps any query string', () => {
    renderAt('/assistant?utm_source=homescreen');
    expect(screen.getByTestId('location')).toHaveTextContent('/?utm_source=homescreen');
    expect(screen.getByRole('heading', { name: /hello — i’m athena/i })).toBeInTheDocument();
  });

  it('keeps the conversation and unsent draft when visiting a secondary page and coming back to /', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn());
    renderAt('/');

    await user.click(screen.getByRole('button', { name: 'Just a chat' }));
    expect(await screen.findByText(JUST_A_CHAT_GREETING)).toBeInTheDocument();
    await user.type(composer(), 'Half-written thought');

    // Through the logo menu to Resources, then back with the ATHENA tab.
    await user.click(screen.getByRole('button', { name: /open fit for cancer menu/i }));
    await user.click(screen.getByRole('menuitem', { name: /australian resources/i }));
    expect(screen.getByTestId('location')).toHaveTextContent('/resources');
    await user.click(within(document.querySelector('nav')!).getByText('ATHENA'));

    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
    expect(screen.getByText(JUST_A_CHAT_GREETING)).toBeInTheDocument();
    expect(composer()).toHaveValue('Half-written thought');
  });

  it('shows the once-per-tab logo hint at /, closes on × or menu tap, and fades after ten seconds', () => {
    renderAt('/');
    const hint = screen.getByTestId('logo-menu-hint');
    fireEvent.click(within(hint).getByRole('button', { name: 'Dismiss menu hint' }));
    expect(screen.queryByTestId('logo-menu-hint')).toBeNull();
    cleanup();
    renderAt('/');
    expect(screen.queryByTestId('logo-menu-hint')).toBeNull();

    cleanup();
    sessionStorage.clear();
    renderAt('/');
    fireEvent.click(screen.getByRole('button', { name: /open fit for cancer menu/i }));
    expect(screen.queryByTestId('logo-menu-hint')).toBeNull();

    cleanup();
    sessionStorage.clear();
    vi.useFakeTimers();
    renderAt('/');
    act(() => vi.advanceTimersByTime(9_000));
    expect(screen.getByLabelText('Dismiss menu hint')).toBeVisible();
    act(() => vi.advanceTimersByTime(1_000));
    expect(screen.queryByLabelText('Dismiss menu hint')).toBeNull();
  });

  it('wipes the conversation and the tab-only recovery snapshot when Clear Saved Browser Data runs at /', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getByRole('button', { name: 'Just a chat' }));
    await user.type(composer(), 'Private draft');
    await waitFor(() => expect(window.sessionStorage.getItem(ATHENA_SESSION_RECOVERY_KEY)).not.toBeNull());

    await user.click(screen.getByRole('button', { name: /open fit for cancer menu/i }));
    await user.click(screen.getByRole('menuitem', { name: /clear saved browser data/i }));
    await user.click(screen.getByRole('button', { name: 'Clear data' }));

    expect(screen.getByRole('heading', { name: /hello — i’m athena/i })).toBeInTheDocument();
    expect(composer()).toHaveValue('');
    expect(window.sessionStorage.getItem(ATHENA_SESSION_RECOVERY_KEY)).toBeNull();
  });
});

describe('Stage 4: offline', () => {
  it('shows a calm offline note, keeps the draft unsent, and sends normally once back online', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ text: 'Back with you.', recommendations: [] }) });
    vi.stubGlobal('fetch', fetchMock);
    renderAt('/');

    setOnline(false);
    const note = screen.getByText(/you’re offline/i).closest('[role="status"]') as HTMLElement;
    expect(note).toHaveTextContent(/athena needs a connection to reply/i);
    expect(within(note).getByRole('link', { name: 'Food' })).toHaveAttribute('href', '/nutrition');
    expect(within(note).getByRole('link', { name: 'Movement' })).toHaveAttribute('href', '/exercise');
    expect(within(note).getByRole('link', { name: 'Resources' })).toHaveAttribute('href', '/resources');

    await user.type(composer(), 'Are you there?{Enter}');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(composer()).toHaveValue('Are you there?');
    expect(screen.getByRole('button', { name: /send message to athena/i })).toBeDisabled();

    // "Just a chat" is local, so it still works offline.
    await user.click(screen.getByRole('button', { name: 'Just a chat' }));
    expect(screen.getByText(JUST_A_CHAT_GREETING)).toBeInTheDocument();

    setOnline(true);
    expect(screen.queryByText(/you’re offline/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /send message to athena/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });
});

describe('Stage 4: offline score taps (#96)', () => {
  it('saves a score tapped offline but holds the food or movement request until back online', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ text: 'Here is a gentle option.', recommendations: [] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    renderAt('/');

    await user.type(composer(), 'One gentle movement please{Enter}');
    expect(await screen.findByText(/how is your fatigue today/i)).toBeInTheDocument();

    setOnline(false);
    await user.click(screen.getByRole('button', { name: 'Set fatigue score to 5' }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText(/so i’ll hold this request/i)).toBeInTheDocument();
    const history = JSON.parse(window.localStorage.getItem('energy_history') || '[]');
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ score: 5 });

    setOnline(true);
    expect(screen.queryByText(/so i’ll hold this request/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Set fatigue score to 5' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.context.fatigueScore).toBe(5);
    expect(body.history.at(-1).content).toBe('One gentle movement please');
    expect(JSON.parse(window.localStorage.getItem('energy_history') || '[]')).toHaveLength(1);
  });

  it('stops a reply still streaming for the old score when a score is tapped offline', async () => {
    const user = userEvent.setup();
    // The ordinary chat reply never arrives, so it is still in flight at the tap.
    const fetchMock = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    renderAt('/');

    await user.type(composer(), 'One gentle movement please{Enter}');
    expect(await screen.findByText(/how is your fatigue today/i)).toBeInTheDocument();
    await user.type(composer(), 'I had a rough night{Enter}');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    setOnline(false);
    await user.click(screen.getAllByRole('button', { name: 'Set fatigue score to 6' })[0]);
    expect(await screen.findByText(/stopped that reply because your fatigue changed to 6\/10/i)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/so i’ll hold this request/i)).toBeInTheDocument();
  });

  it('lets a score be corrected while the request is held offline', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ text: 'Here is a gentle option.', recommendations: [] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    renderAt('/');

    await user.type(composer(), 'One gentle movement please{Enter}');
    expect(await screen.findByText(/how is your fatigue today/i)).toBeInTheDocument();

    setOnline(false);
    await user.click(screen.getByRole('button', { name: 'Set fatigue score to 5' }));
    await user.click(screen.getByRole('button', { name: 'Set fatigue score to 6' }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(JSON.parse(window.localStorage.getItem('energy_history') || '[]').at(-1)).toMatchObject({ score: 6 });

    setOnline(true);
    await user.click(screen.getByRole('button', { name: 'Set fatigue score to 6' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).context.fatigueScore).toBe(6);
    expect(JSON.parse(window.localStorage.getItem('energy_history') || '[]').at(-1)).toMatchObject({ score: 6 });
  });
});

describe('Stage 4: safe app updates', () => {
  it('applies a waiting update only on an empty Athena home screen, never mid-draft or mid-conversation', async () => {
    const user = userEvent.setup();
    const applyUpdate = vi.fn().mockResolvedValue(undefined);
    resetPwaUpdateForTests({ applyUpdate });
    renderAt('/');

    await user.type(composer(), 'Typing something');
    act(() => setPwaUpdateStatusForTests('waiting'));
    expect(applyUpdate).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Just a chat' }));
    await user.clear(composer());
    expect(applyUpdate).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /open fit for cancer menu/i }));
    await user.click(screen.getByRole('menuitem', { name: /start a new conversation/i }));
    await waitFor(() => expect(applyUpdate).toHaveBeenCalledTimes(1));
    expect(applyUpdate).toHaveBeenCalledWith();
  });

  it('does not apply an update while someone is browsing a secondary page', () => {
    const applyUpdate = vi.fn().mockResolvedValue(undefined);
    resetPwaUpdateForTests({ applyUpdate, status: 'waiting' });
    renderAt('/nutrition');
    expect(applyUpdate).not.toHaveBeenCalled();
  });

  it('never reloads automatically when another tab switches versions mid-conversation', async () => {
    const user = userEvent.setup();
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    renderAt('/');
    await user.click(screen.getByRole('button', { name: 'Just a chat' }));

    act(() => setPwaUpdateStatusForTests('activated'));
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('home entry switch', () => {
  it('defaults to Athena at / and only "legacy" restores the old home page', () => {
    expect(resolveHomeEntry(undefined)).toBe('athena');
    expect(resolveHomeEntry('')).toBe('athena');
    expect(resolveHomeEntry('something-else')).toBe('athena');
    expect(resolveHomeEntry(' Legacy ')).toBe('legacy');
    expect(athenaPathFor('athena')).toBe('/');
    expect(athenaPathFor('legacy')).toBe('/assistant');
  });
});
