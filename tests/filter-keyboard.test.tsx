import { useState } from 'react';
import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import ExercisePage from '../components/ExercisePage';
import NutritionPage from '../components/NutritionPage';
import type { Recipe } from '../types';

type Zone = 'All' | '🟢 Green' | '🟡 Yellow' | '🔴 Red';

function Filters() {
  const [exerciseZone, setExerciseZone] = useState<Zone | null>(null);
  const [recipeZone, setRecipeZone] = useState<Zone | null>(null);
  const [category, setCategory] = useState<Recipe['category'] | 'All'>('All');

  return (
    <MemoryRouter>
      <ExercisePage
        fatigueZone={null}
        exerciseZoneFilter={exerciseZone}
        isMyelomaPatient={false}
        onExerciseZoneFilterChange={setExerciseZone}
      />
      <NutritionPage
        fatigueZone={null}
        recipeZoneFilter={recipeZone}
        recipeCategoryFilter={category}
        recipeSearchQuery=""
        onRecipeZoneFilterChange={setRecipeZone}
        onCategoryFilterChange={setCategory}
        onSearchChange={() => undefined}
      />
    </MemoryRouter>
  );
}

afterEach(cleanup);

it.each([
  [/^energy filter:/i, /green/i],
  [/^nutrition energy zone filter$/i, /green/i],
  [/^recipe category filter$/i, /^high protein$/i],
])('moves and selects with arrow keys and tabs out of the %s group', async (name, nextName) => {
  const user = userEvent.setup();
  render(<Filters />);

  const group = screen.getByRole('radiogroup', { name });
  const all = within(group).getByRole('radio', { name: 'All' });
  const next = within(group).getByRole('radio', { name: nextName });
  all.focus();

  await user.keyboard('{ArrowRight}');
  expect(next).toHaveFocus();
  expect(next).toHaveAttribute('aria-checked', 'true');
  expect(all).toHaveAttribute('aria-checked', 'false');

  await user.tab();
  expect(group.contains(document.activeElement)).toBe(false);
  await user.tab({ shift: true });
  expect(next).toHaveFocus();

  await user.keyboard('{ArrowUp}');
  expect(all).toHaveFocus();
  expect(all).toHaveAttribute('aria-checked', 'true');
});
