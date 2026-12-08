import React, { useEffect, useRef } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { RECIPES } from '../constants';
import { Recipe } from '../types';
import NutritionCard from './NutritionCard';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group';
import { Menu, MenuPopup, MenuRadioGroup, MenuRadioItem, MenuTrigger } from '@/components/ui/menu';
import { ZoneDot, zoneFromLegacy } from '@/components/ui/zone-dot';

const ZONE_OPTIONS = ['🟢 Green', '🟡 Yellow', '🔴 Red'] as const;

interface NutritionPageProps {
  fatigueZone: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | null;
  recipeZoneFilter: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All' | null;
  recipeCategoryFilter: Recipe['category'] | 'All';
  recipeSearchQuery: string;
  onRecipeZoneFilterChange: (zone: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All') => void;
  onCategoryFilterChange: (cat: Recipe['category'] | 'All') => void;
  onSearchChange: (q: string) => void;
}

const RED_ZONE_RECIPE_ORDER: Record<string, number> = {
  'Energy Blitz Greek Yoghurt': 0,
  'Custard & Pear Cup': 1,
  'Creamed Rice Cup': 2,
  'Fortified Milky Drink': 3,
  'The "Crash" Shake': 4,
  'Hydrating Watermelon & Mint Cooler': 5,
};

const NutritionPage: React.FC<NutritionPageProps> = ({
  fatigueZone,
  recipeZoneFilter,
  recipeCategoryFilter,
  recipeSearchQuery,
  onRecipeZoneFilterChange,
  onCategoryFilterChange,
  onSearchChange,
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const prefersReducedMotion = usePrefersReducedMotion();
  const suppressNextNormalEntryScrollRef = useRef(false);
  const athenaTargetId = searchParams.get('athena');
  const athenaTarget = athenaTargetId ? RECIPES.find((recipe) => recipe.id === athenaTargetId) : undefined;
  const currentRecipeZone = recipeZoneFilter === 'All' ? null : (recipeZoneFilter || fatigueZone);

  const clearAthenaTarget = () => {
    if (!searchParams.has('athena')) return;
    suppressNextNormalEntryScrollRef.current = true;
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('athena');
    setSearchParams(nextParams, { replace: true });
  };

  const changeRecipeZoneFilter = (zone: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All') => {
    clearAthenaTarget();
    onRecipeZoneFilterChange(zone);
  };

  const changeCategoryFilter = (category: Recipe['category'] | 'All') => {
    clearAthenaTarget();
    onCategoryFilterChange(category);
  };

  const changeSearch = (query: string) => {
    clearAthenaTarget();
    onSearchChange(query);
  };

  const clearAllFilters = () => {
    clearAthenaTarget();
    onSearchChange('');
    onCategoryFilterChange('All');
    onRecipeZoneFilterChange('All');
  };

  const filteredRecipes = RECIPES.filter((recipe) => {
    if (recipe.id === athenaTarget?.id) return true;

    const matchesCategory = recipeCategoryFilter === 'All' || recipe.category === recipeCategoryFilter;
    const matchesSearch = recipe.title.toLowerCase().includes(recipeSearchQuery.toLowerCase()) ||
      recipe.ingredients.some((ingredient) => ingredient.toLowerCase().includes(recipeSearchQuery.toLowerCase()));

    let matchesFatigue = true;
    if (recipeZoneFilter === 'All') matchesFatigue = true;
    else if (currentRecipeZone) matchesFatigue = recipe.fatigueZone === currentRecipeZone;

    return matchesCategory && matchesSearch && matchesFatigue;
  });

  const orderedRecipes = currentRecipeZone === '🔴 Red'
    ? [...filteredRecipes].sort((a, b) => {
        const aOrder = RED_ZONE_RECIPE_ORDER[a.title] ?? Number.MAX_SAFE_INTEGER;
        const bOrder = RED_ZONE_RECIPE_ORDER[b.title] ?? Number.MAX_SAFE_INTEGER;
        return aOrder - bOrder;
      })
    : filteredRecipes;

  useEffect(() => {
    if (athenaTarget) return;
    if (suppressNextNormalEntryScrollRef.current) {
      suppressNextNormalEntryScrollRef.current = false;
      return;
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [athenaTarget]);

  useEffect(() => {
    if (!athenaTarget) return;
    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(`recipe-${athenaTarget.id}`);
      if (!target) return;
      target.focus({ preventScroll: true });
      target.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'center',
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [athenaTarget, prefersReducedMotion]);

  const categories: (Recipe['category'] | 'All')[] = ['All', 'High Protein', 'Anti-Nausea', 'Easy to Digest', 'Hydrating', 'Zero-Prep', 'Quick Assembly'];
  const activeRecipeZone = recipeZoneFilter === 'All' ? 'All' : (recipeZoneFilter ?? fatigueZone ?? 'All');
  const isFollowingOwnZone = recipeZoneFilter === null && fatigueZone !== null;
  const isEnergyFilterActive = activeRecipeZone !== 'All';
  const isCategoryFilterActive = recipeCategoryFilter !== 'All';
  const isFiltering = recipeCategoryFilter !== 'All' || recipeSearchQuery !== '' || recipeZoneFilter !== null;
  const zoneWord = (zone: string) => {
    const z = zoneFromLegacy(zone);
    return z ? z.charAt(0).toUpperCase() + z.slice(1) : zone;
  };

  const filterTriggerClass = 'min-h-11 sm:min-h-9';

  return (
    <div className="min-w-0 space-y-6 animate-fade-in">
      <div className="flex min-w-0 flex-col gap-5">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold text-foreground">Recovery Nutrition</h1>
          <p className="mt-1 text-muted-foreground">Low-effort, treatment-aware food ideas for different energy levels and common side effects.</p>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <div className="w-full min-w-0 sm:w-72">
            <label htmlFor="nutrition-search" className="sr-only">Search recipes</label>
            <InputGroup className="h-11 bg-background sm:h-9">
              <InputGroupAddon>
                <Search aria-hidden="true" />
              </InputGroupAddon>
              <InputGroupInput
                id="nutrition-search"
                type="text"
                placeholder="Search ingredients or recipes"
                value={recipeSearchQuery}
                onChange={(event) => changeSearch(event.target.value)}
              />
              {recipeSearchQuery && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton size="icon-xs" aria-label="Clear recipe search" onClick={() => changeSearch('')}>
                    <X aria-hidden="true" />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>
          </div>

          <Menu>
            <MenuTrigger
              render={<Button variant={isEnergyFilterActive ? 'default' : 'outline'} className={filterTriggerClass} />}
            >
              <span>Energy: {activeRecipeZone === 'All' ? 'All' : zoneWord(activeRecipeZone)}</span>
              {isFollowingOwnZone && (
                <>
                  <span aria-hidden="true">(yours)</span>
                  <span className="sr-only">, following your current zone</span>
                </>
              )}
              <ChevronDown aria-hidden="true" />
            </MenuTrigger>
            <MenuPopup align="start">
              <MenuRadioGroup
                value={activeRecipeZone}
                onValueChange={(value) => changeRecipeZoneFilter(value as typeof ZONE_OPTIONS[number] | 'All')}
              >
                <MenuRadioItem value="All" closeOnClick>All</MenuRadioItem>
                {ZONE_OPTIONS.map((zone) => {
                  const zoneKey = zoneFromLegacy(zone);
                  return (
                    <MenuRadioItem key={zone} value={zone} closeOnClick>
                      {zoneKey && (
                        <ZoneDot
                          zone={zoneKey}
                          label={zone === fatigueZone ? `${zoneWord(zone)} (yours)` : zoneWord(zone)}
                        />
                      )}
                    </MenuRadioItem>
                  );
                })}
              </MenuRadioGroup>
            </MenuPopup>
          </Menu>

          <Menu>
            <MenuTrigger
              render={<Button variant={isCategoryFilterActive ? 'default' : 'outline'} className={filterTriggerClass} />}
            >
              <span>Category: {recipeCategoryFilter}</span>
              <ChevronDown aria-hidden="true" />
            </MenuTrigger>
            <MenuPopup align="start">
              <MenuRadioGroup
                value={recipeCategoryFilter}
                onValueChange={(value) => changeCategoryFilter(value as Recipe['category'] | 'All')}
              >
                {categories.map((category) => (
                  <MenuRadioItem key={category} value={category} closeOnClick>{category}</MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuPopup>
          </Menu>

          {isFiltering && (
            <Button type="button" variant="link" className="min-h-11 sm:min-h-9" onClick={clearAllFilters}>
              Clear all filters
            </Button>
          )}
        </div>

        {athenaTarget && (
          <p className="text-sm text-muted-foreground">
            Suggested by Athena: {athenaTarget.title}. It stays visible here even if a search or filter would otherwise hide it.
          </p>
        )}
      </div>

      {orderedRecipes.length > 0 ? (
        <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 md:gap-5 lg:grid-cols-3">
          {orderedRecipes.map((recipe) => {
            const isAthenaTarget = recipe.id === athenaTarget?.id;
            return (
              <div
                key={recipe.id}
                id={`recipe-${recipe.id}`}
                tabIndex={isAthenaTarget ? -1 : undefined}
                aria-label={isAthenaTarget ? `ATHENA recommendation: ${recipe.title}` : undefined}
                className={`scroll-mt-24 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 ${isAthenaTarget ? 'athena-target-arrival ring-2 ring-ring ring-offset-4 ring-offset-[color:var(--color-brand-cream)]' : ''}`}
              >
                <NutritionCard recipe={recipe} />
              </div>
            );
          })}
        </div>
      ) : (
        <Empty className="border py-12">
          <EmptyHeader>
            <EmptyTitle className="text-base">No recipes found</EmptyTitle>
            <EmptyDescription>Try adjusting your search or filters.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button type="button" variant="outline" onClick={clearAllFilters}>Clear all filters</Button>
          </EmptyContent>
        </Empty>
      )}
    </div>
  );
};

export default NutritionPage;
