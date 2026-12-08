import React, { useState } from 'react';
import { Movement } from '../types';
import MovementDetailContent from './detail/MovementDetailContent';
import { getMovementImage, isSequenceImage } from '../utils/movementImages';
import { AspectRatio } from '@/components/ui/aspect-ratio';
import { Card } from '@/components/ui/card';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { ZoneDot, zoneFromLegacy } from '@/components/ui/zone-dot';

interface MovementCardProps {
  movement: Movement;
}

const MovementCard: React.FC<MovementCardProps> = ({ movement }) => {
  const [isOpen, setIsOpen] = useState(false);
  const zone = zoneFromLegacy(movement.intensity);
  const imageUrl = getMovementImage(movement);
  const titleId = `movement-title-${movement.id}`;
  const descriptionId = `movement-description-${movement.id}`;

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <Card
        size="sm"
        className="relative h-full gap-0 py-0 shadow-xs transition-shadow duration-200 hover:shadow-md has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring motion-reduce:transition-none"
      >
        <AspectRatio ratio={4 / 3} className="bg-muted">
          {imageUrl && (
            <img
              src={imageUrl}
              alt={movement.title}
              className={`absolute inset-0 size-full object-center ${isSequenceImage(movement) ? 'object-contain' : 'object-cover'}`}
              referrerPolicy="no-referrer"
            />
          )}
        </AspectRatio>
        <div className="flex flex-1 flex-col gap-1.5 p-4">
          <h3 className="text-base font-medium leading-snug text-foreground">
            <SheetTrigger
              render={<button type="button" />}
              aria-label={`Open movement: ${movement.title}`}
              className="text-left outline-none after:absolute after:inset-0 after:content-['']"
            >
              {movement.title}
            </SheetTrigger>
          </h3>
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
            {zone && <ZoneDot zone={zone} className="text-xs text-muted-foreground" />}
            <span className="whitespace-nowrap">
              <span aria-hidden="true" className="mr-1.5">·</span>
              {movement.benefit}
            </span>
            <span className="whitespace-nowrap">
              <span aria-hidden="true" className="mr-1.5">·</span>
              {movement.duration}
            </span>
          </p>
        </div>
      </Card>

      <SheetContent
        showCloseButton={false}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl"
      >
        <MovementDetailContent
          movement={movement}
          titleId={titleId}
          descriptionId={descriptionId}
          onClose={() => setIsOpen(false)}
          closeLabel="Close movement"
        />
      </SheetContent>
    </Sheet>
  );
};

export default MovementCard;
