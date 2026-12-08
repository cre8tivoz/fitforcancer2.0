import React from 'react';
import { RECIPES } from '../../constants';
import { MOVEMENTS } from '../../movements';
import { AthenaRecommendationRef } from '../../types';
import { getMovementImage } from '../../utils/movementImages';
import { Card } from '@/components/ui/card';
import RecommendationMeta from './RecommendationMeta';

export interface AthenaCompactCardProps {
  recommendation: AthenaRecommendationRef;
  onOpenDetail: (ref: AthenaRecommendationRef, invoker: HTMLElement) => void;
}

interface CompactCardShellProps {
  title: string;
  imageUrl?: string;
  zone: string;
  meta: string[];
  actionLabel: string;
  onOpen: (invoker: HTMLElement) => void;
}

/** Same shape as the Food and Movement cards: thumbnail, title, one meta line. The whole card opens the detail sheet. */
const CompactCardShell: React.FC<CompactCardShellProps> = ({ title, imageUrl, zone, meta, actionLabel, onOpen }) => (
  <Card
    size="sm"
    className="relative flex-row items-center gap-3 p-3 shadow-xs transition-shadow duration-200 hover:shadow-md has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring motion-reduce:transition-none"
  >
    <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
      {imageUrl && (
        <img
          src={imageUrl}
          alt=""
          className="absolute inset-0 size-full object-cover object-center"
          loading="lazy"
          referrerPolicy="no-referrer"
        />
      )}
    </div>
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <h3 className="text-sm font-medium leading-snug text-foreground sm:text-base">
        <button
          type="button"
          onClick={(event) => onOpen(event.currentTarget)}
          aria-label={actionLabel}
          className="text-left outline-none after:absolute after:inset-0 after:content-['']"
        >
          {title}
        </button>
      </h3>
      <RecommendationMeta zone={zone} items={meta} />
    </div>
  </Card>
);

const AthenaCompactCard: React.FC<AthenaCompactCardProps> = ({
  recommendation,
  onOpenDetail,
}) => {
  if (recommendation.kind === 'movement') {
    const movement = MOVEMENTS.find((item) => item.id === recommendation.id);
    if (!movement) return null;

    return (
      <CompactCardShell
        title={movement.title}
        imageUrl={getMovementImage(movement)}
        zone={movement.intensity}
        meta={[movement.duration]}
        actionLabel={`View movement: ${movement.title}`}
        onOpen={(invoker) => onOpenDetail(recommendation, invoker)}
      />
    );
  }

  const recipe = RECIPES.find((item) => item.id === recommendation.id);
  if (!recipe) return null;

  return (
    <CompactCardShell
      title={recipe.title}
      imageUrl={recipe.imageUrl}
      zone={recipe.fatigueZone}
      meta={[`${recipe.prepTime} prep`]}
      actionLabel={`View recipe: ${recipe.title}`}
      onOpen={(invoker) => onOpenDetail(recommendation, invoker)}
    />
  );
};

export default AthenaCompactCard;
