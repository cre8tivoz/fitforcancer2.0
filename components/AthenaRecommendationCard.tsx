import React from 'react';
import { useNavigate } from 'react-router-dom';
import { RECIPES } from '../constants';
import { MOVEMENTS } from '../movements';
import type { AthenaRecommendationRef } from '../types';
import { getMovementImage } from '../utils/movementImages';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import RecommendationMeta from './athena/RecommendationMeta';

interface AthenaRecommendationCardProps {
  recommendation: AthenaRecommendationRef;
}

interface RecommendationCardShellProps {
  title: string;
  imageUrl?: string;
  zone: string;
  meta: string[];
  safetyNote?: string;
  actionLabel: string;
  onOpen: () => void;
}

const RecommendationCardShell: React.FC<RecommendationCardShellProps> = ({
  title,
  imageUrl,
  zone,
  meta,
  safetyNote,
  actionLabel,
  onOpen,
}) => (
  <Card size="sm" className="gap-3 p-3 shadow-xs">
    <div className="flex items-center gap-3">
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
        <h4 className="text-sm font-medium leading-snug text-foreground">{title}</h4>
        <RecommendationMeta zone={zone} items={meta} />
      </div>
    </div>
    {safetyNote && (
      <p className="text-xs leading-relaxed text-muted-foreground">
        <span className="font-medium text-foreground">Safety:</span> {safetyNote}
      </p>
    )}
    <Button variant="outline" onClick={onOpen} className="min-h-11 w-full rounded-xl px-3 text-xs">
      {actionLabel}
    </Button>
  </Card>
);

const AthenaRecommendationCard: React.FC<AthenaRecommendationCardProps> = ({ recommendation }) => {
  const navigate = useNavigate();

  if (recommendation.kind === 'movement') {
    const movement = MOVEMENTS.find((item) => item.id === recommendation.id);
    if (!movement) return null;

    return (
      <RecommendationCardShell
        title={movement.title}
        imageUrl={getMovementImage(movement)}
        zone={movement.intensity}
        meta={[movement.duration, movement.benefit]}
        safetyNote={movement.safetyNote}
        actionLabel="Open in Movement"
        onOpen={() => navigate(`/exercise?athena=${encodeURIComponent(movement.id)}`)}
      />
    );
  }

  const recipe = RECIPES.find((item) => item.id === recommendation.id);
  if (!recipe) return null;

  return (
    <RecommendationCardShell
      title={recipe.title}
      imageUrl={recipe.imageUrl}
      zone={recipe.fatigueZone}
      meta={[`${recipe.prepTime} prep`, recipe.category]}
      safetyNote={recipe.safetyNote}
      actionLabel="Open in Nutrition"
      onOpen={() => navigate(`/nutrition?athena=${encodeURIComponent(recipe.id)}`)}
    />
  );
};

export default AthenaRecommendationCard;
