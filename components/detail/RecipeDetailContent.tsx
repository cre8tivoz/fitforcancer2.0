import React from 'react';
import { X } from 'lucide-react';
import { Recipe } from '../../types';
import { Button } from '@/components/ui/button';
import { Popover, PopoverDescription, PopoverPopup, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { ZoneDot, zoneFromLegacy } from '@/components/ui/zone-dot';

export interface RecipeDetailContentProps {
  recipe: Recipe;
  titleId?: string;
  benefitId?: string;
  onClose?: () => void;
  closeLabel?: string;
  closeButtonRef?: React.Ref<HTMLButtonElement>;
}

const RecipeDetailContent: React.FC<RecipeDetailContentProps> = ({
  recipe,
  titleId = `recipe-title-${recipe.id}`,
  benefitId = `recipe-benefit-${recipe.id}`,
  onClose,
  closeLabel = 'Close recipe',
  closeButtonRef,
}) => {
  const zone = zoneFromLegacy(recipe.fatigueZone);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <div className="relative h-48 shrink-0 bg-muted sm:h-64">
        <img
          src={recipe.imageUrl}
          alt=""
          className="size-full object-cover object-center"
          referrerPolicy="no-referrer"
        />
        {onClose && (
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 z-10 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-background/90 text-foreground shadow-sm transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            aria-label={closeLabel}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-5 sm:p-8">
        <header className="space-y-2">
          <h2 id={titleId} className="text-2xl font-semibold leading-tight text-foreground">
            {recipe.title}
          </h2>
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
            {zone && <ZoneDot zone={zone} className="text-sm text-muted-foreground" />}
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{recipe.category}</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">Prep {recipe.prepTime}</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{/^0\b/.test(recipe.cookTime) ? 'No cooking' : `Cook ${recipe.cookTime}`}</span>
          </p>
        </header>

        <section>
          <h3 className="mb-1.5 text-sm font-medium text-foreground">Why it may help</h3>
          <p id={benefitId} className="text-sm leading-relaxed text-muted-foreground">
            {recipe.nutritionalBenefit}
          </p>
        </section>

        {recipe.safetyNote && (
          <section className="rounded-lg bg-muted/60 p-4">
            <h3 className="mb-1.5 text-sm font-medium text-foreground">Treatment-side-effect note</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">{recipe.safetyNote}</p>
          </section>
        )}

        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          <section>
            <h3 className="mb-3 text-sm font-medium text-foreground">Ingredients</h3>
            <ul className="space-y-2">
              {recipe.ingredients.map((ing, i) => (
                <li key={i} className="flex items-start gap-3 text-sm leading-relaxed text-foreground">
                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-muted-foreground" aria-hidden="true" />
                  <span>{ing}</span>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="mb-3 text-sm font-medium text-foreground">Instructions</h3>
            <ol className="space-y-4">
              {recipe.instructions.map((step, i) => (
                <li key={i} className="flex gap-3">
                  <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
                    {i + 1}
                  </span>
                  <p className="text-sm leading-relaxed text-foreground">{step}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p className="min-w-0 flex-1 text-xs text-muted-foreground">
            Measurements are in Australian metric units. Adjust portions as needed based on your appetite and nutritional requirements.
          </p>
          {recipe.citation && (
            <Popover>
              <PopoverTrigger
                render={<Button variant="outline" size="sm" />}
                aria-label={`Source for ${recipe.title}`}
              >
                Source
              </PopoverTrigger>
              <PopoverPopup align="end" className="max-w-xs">
                <div className="space-y-2">
                  <PopoverTitle className="text-sm">Source</PopoverTitle>
                  <PopoverDescription className="text-foreground">{recipe.citation}</PopoverDescription>
                  {recipe.sourceUrl && (
                    <a
                      href={recipe.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block text-sm text-link underline underline-offset-4"
                      aria-label={`Open source for ${recipe.title} (opens in new tab)`}
                    >
                      Open source
                    </a>
                  )}
                </div>
              </PopoverPopup>
            </Popover>
          )}
        </div>
      </div>
    </div>
  );
};

export default RecipeDetailContent;
