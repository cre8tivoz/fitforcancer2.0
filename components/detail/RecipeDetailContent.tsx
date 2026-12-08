import React from 'react';
import { Recipe } from '../../types';
import { X, Clock, ChefHat, Info, ExternalLink, TriangleAlert } from 'lucide-react';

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
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white">
      <div className="relative h-48 shrink-0 sm:h-64">
        <img
          src={recipe.imageUrl}
          alt=""
          className="h-full w-full bg-slate-50 object-cover object-center"
          referrerPolicy="no-referrer"
        />
        {onClose && (
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 z-10 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-white/25 bg-slate-950/65 text-white backdrop-blur-md transition-colors hover:bg-slate-950/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
            aria-label={closeLabel}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-5 sm:p-6">
          <div className="mb-2 flex flex-wrap gap-2">
            <span className="rounded-full bg-brand-lime px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-ink">
              {recipe.category}
            </span>
            <span className="rounded-full border border-white/20 bg-white/20 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur-md">
              {recipe.fatigueZone}
            </span>
          </div>
          <h2 id={titleId} className="text-2xl font-bold leading-tight text-white sm:text-3xl">
            {recipe.title}
          </h2>
          <div className="mt-2 flex items-center gap-4 text-xs font-medium text-white/85">
            <div className="flex items-center gap-1.5">
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>Prep: {recipe.prepTime}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <ChefHat className="h-4 w-4" aria-hidden="true" />
              <span>Cook: {recipe.cookTime}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain bg-white p-5 sm:space-y-8 sm:p-8">
        <div id={benefitId} className="rounded-2xl border border-brand-lime/20 bg-brand-lime/5 p-4">
          <div className="mb-2 flex items-center gap-2">
            <Info className="h-4 w-4 text-[color:var(--color-brand-green)]" aria-hidden="true" />
            <h3 className="text-xs font-bold uppercase tracking-widest text-[color:var(--color-brand-green)]">
              Why it may help
            </h3>
          </div>
          <p className="text-sm font-medium leading-relaxed text-slate-700">
            {recipe.nutritionalBenefit}
          </p>
        </div>

        {recipe.safetyNote && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <div className="mb-2 flex items-center gap-2 text-amber-800">
              <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <h3 className="text-xs font-bold uppercase tracking-widest">Treatment-side-effect note</h3>
            </div>
            <p className="text-sm leading-relaxed text-amber-900">
              {recipe.safetyNote}
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          <div>
            <div className="mb-4 flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[color:var(--color-brand-green)]/10 text-[color:var(--color-brand-green)]">
                <Info className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="font-bold text-slate-900">Ingredients</h3>
            </div>
            <ul className="space-y-3">
              {recipe.ingredients.map((ing, i) => (
                <li key={i} className="flex items-start gap-3 text-sm leading-relaxed text-slate-700">
                  <div className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--color-brand-green)]" aria-hidden="true" />
                  <span>{ing}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="mb-4 flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[color:var(--color-brand-blue)]/12 text-[color:var(--color-brand-blue)]">
                <ChefHat className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="font-bold text-slate-900">Instructions</h3>
            </div>
            <div className="space-y-5">
              {recipe.instructions.map((step, i) => (
                <div key={i} className="flex gap-4">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">
                    {i + 1}
                  </span>
                  <p className="text-sm leading-relaxed text-slate-700">{step}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
          <p className="text-center text-xs italic text-slate-500">
            Measurements are in Australian metric units. Adjust portions as needed based on your appetite and nutritional requirements.
          </p>
          {recipe.citation && (
            recipe.sourceUrl ? (
              <a
                href={recipe.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 flex min-h-11 items-center justify-center gap-1 text-center text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 hover:text-[color:var(--color-brand-green)]"
                aria-label={`Open source for ${recipe.title} (opens in new tab)`}
              >
                <span>{recipe.citation}</span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
            ) : (
              <p className="mt-3 text-center text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-500">
                {recipe.citation}
              </p>
            )
          )}
        </div>
      </div>
    </div>
  );
};

export default RecipeDetailContent;
