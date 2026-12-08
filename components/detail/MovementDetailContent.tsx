import React from 'react';
import { X } from 'lucide-react';
import { Movement } from '../../types';
import { getMovementImage, isSequenceImage } from '../../utils/movementImages';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Popover, PopoverDescription, PopoverPopup, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { ZoneDot, zoneFromLegacy } from '@/components/ui/zone-dot';

export interface MovementDetailContentProps {
  movement: Movement;
  titleId?: string;
  descriptionId?: string;
  onClose?: () => void;
  closeLabel?: string;
  closeButtonRef?: React.Ref<HTMLButtonElement>;
}

const MovementDetailContent: React.FC<MovementDetailContentProps> = ({
  movement,
  titleId = `movement-title-${movement.id}`,
  descriptionId = `movement-description-${movement.id}`,
  onClose,
  closeLabel = 'Close movement',
  closeButtonRef,
}) => {
  const zone = zoneFromLegacy(movement.intensity);
  const imageUrl = getMovementImage(movement);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <div className={`relative shrink-0 bg-muted ${imageUrl ? 'h-48 sm:h-64' : 'h-16'}`}>
        {imageUrl && (
          <img
            src={imageUrl}
            alt=""
            className={`size-full object-center ${isSequenceImage(movement) ? 'object-contain' : 'object-cover'}`}
            referrerPolicy="no-referrer"
          />
        )}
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
            {movement.title}
          </h2>
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
            {zone && <ZoneDot zone={zone} className="text-sm text-muted-foreground" />}
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{movement.benefit}</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{movement.duration}</span>
          </p>
        </header>

        <section>
          <h3 className="mb-1.5 text-sm font-medium text-foreground">How to do it</h3>
          <p id={descriptionId} className="text-sm leading-relaxed text-muted-foreground">
            {movement.description}
          </p>
        </section>

        <section>
          <h3 className="mb-3 text-sm font-medium text-foreground">Why it may help</h3>
          <dl className="space-y-3">
            <div>
              <dt className="text-sm text-foreground">Mind and mood</dt>
              <dd className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{movement.mentalWellbeingBenefit}</dd>
            </div>
            <div>
              <dt className="text-sm text-foreground">Body and strength</dt>
              <dd className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{movement.strengthBenefit}</dd>
            </div>
          </dl>
        </section>

        <Accordion className="border-y border-border">
          <AccordionItem value="before-you-start" className="border-b-0">
            <AccordionTrigger className="text-foreground">Before you start</AccordionTrigger>
            <AccordionContent>
              <p className="text-sm leading-relaxed text-muted-foreground">{movement.safetyNote}</p>
            </AccordionContent>
          </AccordionItem>
        </Accordion>

        {movement.citation && (
          <div className="flex justify-end">
            <Popover>
              <PopoverTrigger
                render={<Button variant="outline" size="sm" />}
                aria-label={`Source for ${movement.title}`}
              >
                Source
              </PopoverTrigger>
              <PopoverPopup align="end" className="max-w-xs">
                <div className="space-y-2">
                  <PopoverTitle className="text-sm">Source</PopoverTitle>
                  <PopoverDescription className="text-foreground">{movement.citation}</PopoverDescription>
                  {movement.sourceUrl && (
                    <a
                      href={movement.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block text-sm text-link underline underline-offset-4"
                      aria-label={`Open source for ${movement.title} (opens in new tab)`}
                    >
                      Open source
                    </a>
                  )}
                </div>
              </PopoverPopup>
            </Popover>
          </div>
        )}
      </div>
    </div>
  );
};

export default MovementDetailContent;
