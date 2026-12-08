import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync, readdirSync } from 'node:fs';
import { MemoryRouter } from 'react-router-dom';

import AthenaRecommendationCard from '../components/AthenaRecommendationCard';
import AthenaCompactCard from '../components/athena/AthenaCompactCard';
import AthenaHeader, { type AthenaHeaderProps } from '../components/athena/AthenaHeader';
import AppHeader from '../components/AppHeader';

afterEach(cleanup);

const EMOJI = /[🟢🟡🔴]/u;
// Zone-coloured fills on a card would be a pill; the zone is a ZoneDot instead.
const PILL_CLASS = /bg-(emerald|amber|rose|green|yellow|red)-\d+/;

describe('Athena recommendation cards', () => {
  const refs = [
    { kind: 'movement', id: '1' },
    { kind: 'recipe', id: '10' },
  ] as const;

  it.each(refs)('compact $kind card shows the zone as a dot and word, with no emoji or pills', (ref) => {
    const { container } = render(<AthenaCompactCard recommendation={ref} onOpenDetail={vi.fn()} />);
    const dot = container.querySelector('[data-slot="zone-dot"]');
    expect(dot).not.toBeNull();
    expect(dot?.textContent).toMatch(/^(Green|Yellow|Red)$/);
    expect(container.textContent).not.toMatch(EMOJI);
    const card = container.querySelector('[data-slot="card"]');
    expect(card?.outerHTML).not.toMatch(PILL_CLASS);
    expect(container.querySelectorAll('[data-slot="badge"]')).toHaveLength(0);
    // The image fits its frame instead of stretching.
    expect(container.querySelector('img')?.className).toContain('object-cover');
    // Dots stay with their text.
    expect(container.querySelector('.whitespace-nowrap')).not.toBeNull();
  });

  it.each(refs)('full $kind card shows a zone dot and word, no emoji, no badge or pill classes', (ref) => {
    const { container } = render(
      <MemoryRouter>
        <AthenaRecommendationCard recommendation={ref} />
      </MemoryRouter>,
    );
    expect(container.querySelector('[data-slot="zone-dot"]')?.textContent).toMatch(/^(Green|Yellow|Red)$/);
    expect(container.textContent).not.toMatch(EMOJI);
    expect(container.querySelectorAll('[data-slot="badge"]')).toHaveLength(0);
    expect(container.innerHTML).not.toMatch(/bg-(emerald|amber|rose)-\d+/);
    expect(container.innerHTML).not.toMatch(/uppercase/);
    // The safety note is still shown.
    expect(screen.getByText(/Safety:/)).toBeInTheDocument();
  });

  it('keeps the compact card action name and passes the invoker to onOpenDetail', async () => {
    const user = userEvent.setup();
    const onOpenDetail = vi.fn();
    render(<AthenaCompactCard recommendation={{ kind: 'recipe', id: '10' }} onOpenDetail={onOpenDetail} />);
    const button = screen.getByRole('button', { name: 'View recipe: Hydrating Watermelon & Mint Cooler' });
    await user.click(button);
    expect(onOpenDetail).toHaveBeenCalledWith({ kind: 'recipe', id: '10' }, button);
  });
});

const headerProps = (overrides: Partial<AthenaHeaderProps> = {}): AthenaHeaderProps => ({
  score: 6,
  zone: '🟡 Yellow',
  isStale: false,
  staleLabel: null,
  onChooseScore: vi.fn(),
  onConfirmStaleScore: vi.fn(),
  onSkipCheckIn: vi.fn(),
  isScorePickerOpen: false,
  onScorePickerOpenChange: vi.fn(),
  canDownloadTranscript: true,
  onDownloadTranscript: vi.fn(),
  onCarerPdf: vi.fn(),
  generatingPdf: false,
  onClearSavedData: vi.fn(),
  clearDataDescription: 'This clears saved data.',
  showHint: false,
  onDismissHint: vi.fn(),
  ...overrides,
});

const trigger = () => screen.getByRole('button', { name: 'Open Fit for Cancer menu' });

const sharedItems = async (route: string, ui: React.ReactElement) => {
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>);
  await user.click(trigger());
  const menu = await screen.findByRole('menu');
  return { user, menu };
};

describe('Athena header menu', () => {
  it('lists the same navigation items, in the same order, as the shared app header', async () => {
    const { menu: appMenu } = await sharedItems('/nutrition', <AppHeader />);
    const appItems = within(appMenu).getAllByRole('menuitem').map((item) => item.getAttribute('href'));
    cleanup();

    const { menu } = await sharedItems('/nutrition', <AthenaHeader {...headerProps()} />);
    const athenaLinks = within(menu)
      .getAllByRole('menuitem')
      .map((item) => item.getAttribute('href'))
      .filter((href): href is string => href !== null);
    expect(athenaLinks).toEqual(appItems);
    expect(within(menu).getByText(/helps keep the app free · not treatment support/i)).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: /data & roadmap/i })).toHaveAttribute('href', '/data');
    // Athena's own actions are still there.
    expect(within(menu).getByRole('menuitem', { name: /download chat transcript/i })).toBeEnabled();
    expect(within(menu).getByRole('menuitem', { name: /carer summary pdf/i })).toBeInTheDocument();
  });

  it('marks the current page with aria-current and bg-muted', async () => {
    const { menu } = await sharedItems('/nutrition', <AthenaHeader {...headerProps()} />);
    const current = within(menu).getByRole('menuitem', { name: /browse food/i });
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(current.className).toContain('bg-muted');
    expect(within(menu).getByRole('menuitem', { name: /browse movement/i })).not.toHaveAttribute('aria-current');
  });

  it('closes on Escape and returns focus to the logo button', async () => {
    const { user } = await sharedItems('/', <AthenaHeader {...headerProps()} />);
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
  });

  it('asks to confirm Clear Saved Browser Data in a separate dialog: Cancel first, Shift+Tab reaches Clear data, Cancel keeps data', async () => {
    const onClearSavedData = vi.fn();
    const { user, menu } = await sharedItems('/', <AthenaHeader {...headerProps({ onClearSavedData })} />);
    await user.click(within(menu).getByRole('menuitem', { name: /clear saved browser data/i }));

    const dialog = await screen.findByRole('alertdialog', { name: /clear saved browser data\?/i });
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(within(dialog).getByText('This clears saved data.')).toBeInTheDocument();
    const cancel = within(dialog).getByRole('button', { name: 'Cancel' });
    const clear = within(dialog).getByRole('button', { name: 'Clear data' });
    await waitFor(() => expect(document.activeElement).toBe(cancel));

    await user.tab({ shift: true });
    expect(document.activeElement).toBe(clear);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    await user.click(cancel);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(onClearSavedData).not.toHaveBeenCalled();
  });

  it('runs onClearSavedData when Clear data is confirmed', async () => {
    const onClearSavedData = vi.fn();
    const { user, menu } = await sharedItems('/', <AthenaHeader {...headerProps({ onClearSavedData })} />);
    await user.click(within(menu).getByRole('menuitem', { name: /clear saved browser data/i }));
    await user.click(await screen.findByRole('button', { name: 'Clear data' }));
    expect(onClearSavedData).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('moves between items with the arrow keys', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AthenaHeader {...headerProps()} />
      </MemoryRouter>,
    );
    trigger().focus();
    await user.keyboard('{ArrowDown}');
    await screen.findByRole('menu');
    await waitFor(() => expect(screen.getAllByRole('menuitem')).toContain(document.activeElement));
    const first = document.activeElement;
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).not.toBe(first);
  });

  it('shows the Energy Bank zone as a ZoneDot, not an emoji', () => {
    const { container } = render(
      <MemoryRouter>
        <AthenaHeader {...headerProps()} />
      </MemoryRouter>,
    );
    const dot = container.querySelector('[data-slot="zone-dot"]');
    expect(dot?.getAttribute('data-zone')).toBe('yellow');
    expect(container.textContent).not.toMatch(EMOJI);
  });
});

const listSources = (dir: string): string[] =>
  readdirSync(dir)
    .filter((name) => name.endsWith('.tsx'))
    .map((name) => `${dir}/${name}`);

const ATHENA_UI_FILES = [
  ...listSources('components/athena'),
  ...listSources('components/ai-elements'),
  'components/AthenaAssistantPage.tsx',
  'components/AthenaRecommendationCard.tsx',
];

describe('Athena UI source rules', () => {
  it('has no Heart or Sparkles icons in the Athena header', () => {
    const header = readFileSync('components/athena/AthenaHeader.tsx', 'utf8');
    expect(header).not.toMatch(/\bHeart\b/);
    expect(header).not.toMatch(/\bSparkles\b/);
  });

  it('never uses chartreuse as a ring, border or text colour', () => {
    for (const file of ATHENA_UI_FILES) {
      const source = readFileSync(file, 'utf8');
      expect(source, file).not.toMatch(/(ring|border|text|outline|divide)-brand-lime/);
    }
  });

  it('has no zone emoji in Athena UI components', () => {
    for (const file of ATHENA_UI_FILES) {
      const source = readFileSync(file, 'utf8').split('\n').filter((line) => !line.trim().startsWith('//') && !line.trim().startsWith('*') && !line.trim().startsWith('/**'));
      expect(source.join('\n'), file).not.toMatch(EMOJI);
    }
  });
});
