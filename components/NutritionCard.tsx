import React, { useState } from 'react';
import { Recipe } from '../types';
import { trackNutritionRecipeOpened } from '../utils/analytics';
import RecipeDetailContent from './detail/RecipeDetailContent';
import { AspectRatio } from '@/components/ui/aspect-ratio';
import { Card } from '@/components/ui/card';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { ZoneDot, zoneFromLegacy } from '@/components/ui/zone-dot';

interface NutritionCardProps {
  recipe: Recipe;
}

const NutritionCard: React.FC<NutritionCardProps> = ({ recipe }) => {
  const [isOpen, setIsOpen] = useState(false);
  const zone = zoneFromLegacy(recipe.fatigueZone);
  const titleId = `recipe-title-${recipe.id}`;
  const benefitId = `recipe-benefit-${recipe.id}`;

  const handleOpenChange = (open: boolean) => {
    if (open) trackNutritionRecipeOpened(recipe.id);
    setIsOpen(open);
  };

  return (
    <Sheet open={isOpen} onOpenChange={handleOpenChange}>
      <Card
        size="sm"
        className="relative h-full gap-0 py-0 shadow-xs transition-shadow duration-200 hover:shadow-md has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring motion-reduce:transition-none"
      >
        <AspectRatio ratio={4 / 3} className="bg-muted">
          <img
            src={recipe.imageUrl}
            alt={recipe.title}
            className="absolute inset-0 size-full object-cover object-center"
            referrerPolicy="no-referrer"
          />
        </AspectRatio>
        <div className="flex flex-1 flex-col gap-1.5 p-4">
          <h3 className="text-base font-medium leading-snug text-foreground">
            <SheetTrigger
              render={<button type="button" />}
              aria-label={`Open recipe: ${recipe.title}`}
              className="text-left outline-none after:absolute after:inset-0 after:content-['']"
            >
              {recipe.title}
            </SheetTrigger>
          </h3>
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
            {zone && <ZoneDot zone={zone} className="text-xs text-muted-foreground" />}
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{recipe.category}</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{recipe.prepTime}</span>
          </p>
        </div>
      </Card>

      <SheetContent
        showCloseButton={false}
        aria-labelledby={titleId}
        aria-describedby={benefitId}
        className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl"
      >
        <RecipeDetailContent
          recipe={recipe}
          titleId={titleId}
          benefitId={benefitId}
          onClose={() => handleOpenChange(false)}
          closeLabel="Close recipe"
        />
      </SheetContent>
    </Sheet>
  );
};

export default NutritionCard;
