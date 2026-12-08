import { afterEach, describe, expect, it } from 'vitest';
import { useState } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import ExercisePage from '../components/ExercisePage';
import { MOVEMENTS } from '../constants';

type ZoneFilter = '🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All' | null;
const EMOJI = /[\u{1F300}-\u{1FAFF}☀-➿]/u;
const noop = () => {};

const renderPage = (zone: ZoneFilter, fatigueZone: ZoneFilter = null) => render(
  <MemoryRouter>
    <ExercisePage
      fatigueZone={fatigueZone as '🟢 Green' | '🟡 Yellow' | '🔴 Red' | null}
      exerciseZoneFilter={zone}
      isMyelomaPatient={false}
      onExerciseZoneFilterChange={noop}
    />
  </MemoryRouter>
);

describe('Movement UX', () => {
  afterEach(cleanup);

  it('shows no emoji anywhere on the page, in any zone', () => {
    for (const zone of ['All', '🟢 Green', '🟡 Yellow', '🔴 Red'] as const) {
      const { container, unmount } = renderPage(zone);
      expect(container.textContent ?? '').not.toMatch(EMOJI);
      unmount();
    }
  });

  it('labels the energy filter as following the person\'s own zone', () => {
    renderPage(null, '🟡 Yellow');
    const trigger = screen.getByRole('button', { name: /^Energy: Yellow/ });
    expect(trigger).toHaveTextContent('(yours)');
    expect(trigger).toHaveTextContent(/following your current zone/i);
    expect(screen.queryByText(/Dynamic Mode/i)).not.toBeInTheDocument();
  });

  it('drops the "(yours)" label once a zone is chosen explicitly', () => {
    renderPage('🔴 Red', '🟡 Yellow');
    expect(screen.getByRole('button', { name: /^Energy: Red/ })).not.toHaveTextContent('(yours)');
  });

  it('marks the person\'s own zone in the menu', async () => {
    const user = userEvent.setup();
    renderPage(null, '🟡 Yellow');
    await user.click(screen.getByRole('button', { name: /^Energy: Yellow/ }));
    expect(await screen.findByRole('menuitemradio', { name: 'Yellow (yours)' })).toBeInTheDocument();
  });

  describe('filter menu', () => {
    const Harness = () => {
      const [zone, setZone] = useState<ZoneFilter>(null);
      return (
        <ExercisePage
          fatigueZone={null}
          exerciseZoneFilter={zone}
          isMyelomaPatient={false}
          onExerciseZoneFilterChange={setZone}
        />
      );
    };

    it('changes the energy zone from the menu, with keyboard access', async () => {
      const user = userEvent.setup();
      render(<MemoryRouter><Harness /></MemoryRouter>);
      const trigger = screen.getByRole('button', { name: /^Energy: All/ });
      trigger.focus();
      await user.keyboard('{Enter}');
      const items = await screen.findAllByRole('menuitemradio');
      expect(items.map((item) => item.textContent)).toEqual(['All', 'Green', 'Yellow', 'Red']);
      await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{Enter}');

      expect(await screen.findByRole('button', { name: /^Energy: Red/ })).toBeInTheDocument();
      const expected = MOVEMENTS.filter((movement) => movement.intensity === 'Red').length;
      expect(screen.getAllByRole('button', { name: /^Open movement:/ })).toHaveLength(expected);
    });

    it('clears the filter with a link button', async () => {
      const user = userEvent.setup();
      render(<MemoryRouter><Harness /></MemoryRouter>);
      expect(screen.queryByRole('button', { name: 'Clear all filters' })).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /^Energy: All/ }));
      await user.click(await screen.findByRole('menuitemradio', { name: 'Green' }));
      expect(await screen.findByRole('button', { name: /^Energy: Green/ })).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Clear all filters' }));
      expect(screen.getByRole('button', { name: /^Energy: All/ })).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /^Open movement:/ })).toHaveLength(MOVEMENTS.length);
    });
  });

  describe('with App\'s toggling callback and a Yellow check-in', () => {
    // Mirrors App.tsx: choosing the current value again toggles back to null.
    const AppLikeHarness = ({ initial }: { initial: ZoneFilter }) => {
      const [zone, setZone] = useState<ZoneFilter>(initial);
      return (
        <ExercisePage
          fatigueZone="🟡 Yellow"
          exerciseZoneFilter={zone}
          isMyelomaPatient={false}
          onExerciseZoneFilterChange={(next) => setZone((prev) => (prev === next ? null : next))}
        />
      );
    };

    it('stays on All after clearing, and hides the clear button once nothing is filtered', async () => {
      const user = userEvent.setup();
      render(<MemoryRouter><AppLikeHarness initial={null} /></MemoryRouter>);
      await user.click(screen.getByRole('button', { name: 'Clear all filters' }));
      expect(screen.getByRole('button', { name: /^Energy: All/ })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Clear all filters' })).not.toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /^Open movement:/ })).toHaveLength(MOVEMENTS.length);
    });

    it('stays on All when All is chosen again from the menu', async () => {
      const user = userEvent.setup();
      render(<MemoryRouter><AppLikeHarness initial="All" /></MemoryRouter>);
      await user.click(screen.getByRole('button', { name: /^Energy: All/ }));
      await user.click(await screen.findByRole('menuitemradio', { name: 'All' }));
      expect(await screen.findByRole('button', { name: /^Energy: All/ })).not.toHaveTextContent('(yours)');
      expect(screen.getAllByRole('button', { name: /^Open movement:/ })).toHaveLength(MOVEMENTS.length);
    });

    it('drops the Athena suggestion when filters are cleared', async () => {
      const user = userEvent.setup();
      const target = MOVEMENTS.find((movement) => movement.intensity === 'Green')!;
      render(
        <MemoryRouter initialEntries={[`/exercise?athena=${target.id}`]}>
          <AppLikeHarness initial="🔴 Red" />
        </MemoryRouter>
      );
      expect(screen.getByText(/Suggested by Athena:/)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Clear all filters' }));
      expect(screen.queryByText(/Suggested by Athena:/)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Energy: All/ })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Clear all filters' })).not.toBeInTheDocument();
    });

    it('keeps an explicit zone when it is chosen again from the menu', async () => {
      const user = userEvent.setup();
      render(<MemoryRouter><AppLikeHarness initial="🟢 Green" /></MemoryRouter>);
      await user.click(screen.getByRole('button', { name: /^Energy: Green/ }));
      await user.click(await screen.findByRole('menuitemradio', { name: 'Green' }));
      expect(await screen.findByRole('button', { name: /^Energy: Green/ })).toBeInTheDocument();
      const expected = MOVEMENTS.filter((movement) => movement.intensity === 'Green').length;
      expect(screen.getAllByRole('button', { name: /^Open movement:/ })).toHaveLength(expected);
    });
  });
});
