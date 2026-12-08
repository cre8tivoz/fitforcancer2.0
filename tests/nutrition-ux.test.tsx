import { afterEach, describe, expect, it } from 'vitest';
import { useState } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import NutritionPage from '../components/NutritionPage';
import { RECIPES } from '../constants';
import type { Recipe } from '../types';

const noop = () => {};

const renderNutritionPage = (recipeZoneFilter: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All' | null = 'All') => render(
  <MemoryRouter><NutritionPage
    fatigueZone={null}
    recipeZoneFilter={recipeZoneFilter}
    recipeCategoryFilter="All"
    recipeSearchQuery=""
    onRecipeZoneFilterChange={noop}
    onCategoryFilterChange={noop}
    onSearchChange={noop}
  /></MemoryRouter>
);

describe('Nutrition UX', () => {
  afterEach(cleanup);

  it('uses plain-language benefit wording and the fatigue-first page intro', () => {
    renderNutritionPage();

    expect(screen.getByText(/Low-effort, treatment-aware food ideas/i)).toBeInTheDocument();
    // The benefit copy lives in the detail view now, not on every card.
    expect(screen.queryByText('Why it may help')).not.toBeInTheDocument();
    expect(screen.queryByText('Nutritional Benefit')).not.toBeInTheDocument();
  });

  it('orders Red recipes from lowest-effort options first', () => {
    renderNutritionPage('🔴 Red');

    const recipeTitles = screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);

    expect(recipeTitles).toEqual([
      'Energy Blitz Greek Yoghurt',
      'Custard & Pear Cup',
      'Creamed Rice Cup',
      'Fortified Milky Drink',
      'The "Crash" Shake',
      'Hydrating Watermelon & Mint Cooler',
    ]);
  });

  it('shows no emoji anywhere on the page', () => {
    const { container } = renderNutritionPage();
    expect(container.textContent ?? '').not.toMatch(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u);
  });

  it('labels the energy filter as following the person\'s own zone', () => {
    render(
      <MemoryRouter><NutritionPage
        fatigueZone="🟡 Yellow"
        recipeZoneFilter={null}
        recipeCategoryFilter="All"
        recipeSearchQuery=""
        onRecipeZoneFilterChange={noop}
        onCategoryFilterChange={noop}
        onSearchChange={noop}
      /></MemoryRouter>
    );
    const trigger = screen.getByRole('button', { name: /^Energy: Yellow/ });
    expect(trigger).toHaveTextContent('(yours)');
    expect(trigger).toHaveTextContent(/following your current zone/i);
    expect(screen.queryByText(/Dynamic Mode/i)).not.toBeInTheDocument();
  });

  it('drops the "(yours)" label once a zone is chosen explicitly', () => {
    render(
      <MemoryRouter><NutritionPage
        fatigueZone="🟡 Yellow"
        recipeZoneFilter="🔴 Red"
        recipeCategoryFilter="All"
        recipeSearchQuery=""
        onRecipeZoneFilterChange={noop}
        onCategoryFilterChange={noop}
        onSearchChange={noop}
      /></MemoryRouter>
    );
    expect(screen.getByRole('button', { name: /^Energy: Red/ })).not.toHaveTextContent('(yours)');
  });

  describe('filter menus', () => {
    const Harness = () => {
      const [zone, setZone] = useState<'🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All' | null>(null);
      const [category, setCategory] = useState<Recipe['category'] | 'All'>('All');
      const [search, setSearch] = useState('');
      return (
        <NutritionPage
          fatigueZone={null}
          recipeZoneFilter={zone}
          recipeCategoryFilter={category}
          recipeSearchQuery={search}
          onRecipeZoneFilterChange={setZone}
          onCategoryFilterChange={setCategory}
          onSearchChange={setSearch}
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
      await user.click(screen.getByRole('menuitemradio', { name: 'Red' }));

      expect(await screen.findByRole('button', { name: /^Energy: Red/ })).toBeInTheDocument();
      const expected = RECIPES.filter((recipe) => recipe.fatigueZone === '🔴 Red').length;
      expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(expected);
    });

    it('changes the category from the menu and clears all filters', async () => {
      const user = userEvent.setup();
      render(<MemoryRouter><Harness /></MemoryRouter>);
      expect(screen.queryByRole('button', { name: 'Clear all filters' })).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /^Category: All/ }));
      await user.click(await screen.findByRole('menuitemradio', { name: 'Hydrating' }));

      expect(await screen.findByRole('button', { name: /^Category: Hydrating/ })).toBeInTheDocument();
      const expected = RECIPES.filter((recipe) => recipe.category === 'Hydrating').length;
      expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(expected);

      await user.click(screen.getByRole('button', { name: 'Clear all filters' }));
      expect(screen.getByRole('button', { name: /^Category: All/ })).toBeInTheDocument();
      expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(RECIPES.length);
    });

    it('searches, offers a clear button, and shows an empty state with a way out', async () => {
      const user = userEvent.setup();
      render(<MemoryRouter><Harness /></MemoryRouter>);
      await user.type(screen.getByRole('textbox', { name: /search recipes/i }), 'zzzz-no-match');
      expect(screen.getByText('No recipes found')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Clear recipe search' }));
      expect(screen.queryByText('No recipes found')).not.toBeInTheDocument();
      expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(RECIPES.length);

      await user.type(screen.getByRole('textbox', { name: /search recipes/i }), 'zzzz-no-match');
      const emptyButtons = screen.getAllByRole('button', { name: 'Clear all filters' });
      await user.click(emptyButtons[emptyButtons.length - 1]);
      expect(screen.queryByText('No recipes found')).not.toBeInTheDocument();
    });
  });
});
