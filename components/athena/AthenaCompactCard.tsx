import React from 'react';
import { ArrowRight } from 'lucide-react';
import { RECIPES } from '../../constants';
import { MOVEMENTS } from '../../movements';
import { AthenaRecommendationRef } from '../../types';

export interface AthenaCompactCardProps {
  recommendation: AthenaRecommendationRef;
  onOpenDetail: (ref: AthenaRecommendationRef, invoker: HTMLElement) => void;
}

const BAND_STYLES = {
  Green: { dot: 'bg-emerald-500', label: 'Green' },
  Yellow: { dot: 'bg-amber-500', label: 'Yellow' },
  Red: { dot: 'bg-rose-500', label: 'Red' },
} as const;

const bandKeyFromRecipeZone = (zone: string): keyof typeof BAND_STYLES => {
  if (zone.includes('Green')) return 'Green';
  if (zone.includes('Yellow')) return 'Yellow';
  return 'Red';
};

const AthenaCompactCard: React.FC<AthenaCompactCardProps> = ({
  recommendation,
  onOpenDetail,
}) => {
  if (recommendation.kind === 'movement') {
    const movement = MOVEMENTS.find((item) => item.id === recommendation.id);
    if (!movement) return null;

    const band = BAND_STYLES[movement.intensity];

    return (
      <article className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <div>
          <h3 className="text-sm font-semibold leading-snug text-slate-900 sm:text-base">
            {movement.title}
          </h3>
          <p className="mt-1 flex items-center gap-2 text-xs text-slate-600">
            <span>{movement.duration}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
              <span className={`h-2 w-2 rounded-full ${band.dot}`} aria-hidden="true" />
              <span>{band.label}</span>
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={(event) => onOpenDetail(recommendation, event.currentTarget)}
          aria-label={`View movement: ${movement.title}`}
          className="inline-flex min-h-11 w-full items-center justify-between rounded-xl border border-slate-200 bg-[color:var(--color-brand-cream)] px-4 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:border-slate-300 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)] focus-visible:ring-offset-2"
        >
          <span>View movement</span>
          <ArrowRight className="h-4 w-4 text-slate-500" aria-hidden="true" />
        </button>
      </article>
    );
  }

  const recipe = RECIPES.find((item) => item.id === recommendation.id);
  if (!recipe) return null;

  const band = BAND_STYLES[bandKeyFromRecipeZone(recipe.fatigueZone)];

  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
      <div>
        <h3 className="text-sm font-semibold leading-snug text-slate-900 sm:text-base">
          {recipe.title}
        </h3>
        <p className="mt-1 flex items-center gap-2 text-xs text-slate-600">
          <span>{recipe.prepTime} prep</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <span className={`h-2 w-2 rounded-full ${band.dot}`} aria-hidden="true" />
            <span>{band.label}</span>
          </span>
        </p>
      </div>

      <button
        type="button"
        onClick={(event) => onOpenDetail(recommendation, event.currentTarget)}
        aria-label={`View recipe: ${recipe.title}`}
        className="inline-flex min-h-11 w-full items-center justify-between rounded-xl border border-slate-200 bg-[color:var(--color-brand-cream)] px-4 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:border-slate-300 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)] focus-visible:ring-offset-2"
      >
        <span>View recipe</span>
        <ArrowRight className="h-4 w-4 text-slate-500" aria-hidden="true" />
      </button>
    </article>
  );
};

export default AthenaCompactCard;
