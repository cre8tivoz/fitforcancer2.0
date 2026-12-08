import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { MemoryRouter } from 'react-router-dom';

import ExercisePage from '../components/ExercisePage';
import NutritionPage from '../components/NutritionPage';

const noop = () => {};

const findCssBlockEnd = (css: string, blockStart: number): number => {
  const openingBrace = css.indexOf('{', blockStart);
  if (openingBrace < 0) return -1;

  let depth = 0;
  for (let index = openingBrace; index < css.length; index += 1) {
    if (css[index] === '{') depth += 1;
    if (css[index] === '}') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }

  return -1;
};

afterEach(cleanup);

describe('mobile responsive interaction regressions', () => {
  it('keeps the mobile 16px focus guard outside Tailwind layers without disabling page zoom', () => {
    const css = readFileSync('index.css', 'utf8');
    const html = readFileSync('index.html', 'utf8');

    const baseLayerStart = css.indexOf('@layer base');
    const baseLayerEnd = findCssBlockEnd(css, baseLayerStart);
    const focusGuardStart = css.indexOf('Mobile form-control focus zoom guard');
    const mobileRuleStart = css.indexOf('@media (max-width: 767px)', focusGuardStart);

    expect(baseLayerStart).toBeGreaterThanOrEqual(0);
    expect(baseLayerEnd).toBeGreaterThan(baseLayerStart);
    expect(focusGuardStart).toBeGreaterThan(baseLayerEnd);
    expect(mobileRuleStart).toBeGreaterThan(focusGuardStart);

    const mobileRule = css.slice(mobileRuleStart);
    expect(mobileRule).toMatch(/input:not\(\[type='checkbox'\]\):not\(\[type='radio'\]\)[\s\S]*textarea[\s\S]*select[\s\S]*font-size: 16px/);

    expect(html).toContain('width=device-width, initial-scale=1.0');
    expect(html).not.toMatch(/maximum-scale|user-scalable/i);
  });

  it('keeps the Athena header to three elements that fit a phone-width row', () => {
    const header = readFileSync('components/athena/AthenaHeader.tsx', 'utf8');
    const page = readFileSync('components/AthenaAssistantPage.tsx', 'utf8');

    // Logomark menu · Athena · Energy Bank, in a three-column grid.
    expect(header).toContain('grid grid-cols-[1fr_auto_1fr]');
    expect(header).toContain('aria-label="Open Fit for Cancer menu"');
    expect(header).toContain('<h1 className="text-lg font-bold text-slate-900">Athena</h1>');
    expect(header).toContain('Energy Bank');
    // Popovers are bounded by the viewport instead of widening it.
    expect(header).toContain('max-h-[75dvh]');
    // The assistant page is a single-column dynamic-viewport shell.
    expect(page).toContain('h-[100dvh] max-w-2xl');
  });

  it('keeps Nutrition filters as single menu buttons that wrap within the viewport', () => {
    render(
      <MemoryRouter>
        <NutritionPage
          fatigueZone="🟡 Yellow"
          recipeZoneFilter={null}
          recipeCategoryFilter="All"
          recipeSearchQuery=""
          onRecipeZoneFilterChange={noop}
          onCategoryFilterChange={noop}
          onSearchChange={noop}
        />
      </MemoryRouter>,
    );

    const energy = screen.getByRole('button', { name: /^Energy: Yellow/ });
    const category = screen.getByRole('button', { name: /^Category: All/ });
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    // Both triggers sit in one wrapping row, so they never widen the page.
    expect(energy.parentElement).toBe(category.parentElement);
    expect(energy.parentElement).toHaveClass('flex-wrap', 'min-w-0');
    expect(energy).toHaveClass('min-h-11');
  });

  it('keeps the Movement energy filter as a single menu button that wraps within the viewport', () => {
    render(
      <MemoryRouter>
        <ExercisePage
          fatigueZone="🟡 Yellow"
          exerciseZoneFilter={null}
          isMyelomaPatient={false}
          onExerciseZoneFilterChange={noop}
        />
      </MemoryRouter>,
    );

    const energy = screen.getByRole('button', { name: /^Energy: Yellow/ });
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(energy.parentElement).toHaveClass('flex-wrap', 'min-w-0');
    expect(energy).toHaveClass('min-h-11');
  });

});
