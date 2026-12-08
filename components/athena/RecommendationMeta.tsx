import React from 'react';
import { ZoneDot, zoneFromLegacy } from '@/components/ui/zone-dot';

interface RecommendationMetaProps {
  /** Legacy zone string such as "🟢 Green" or "Yellow". */
  zone: string;
  /** Plain-text meta items, shown after the zone and joined with "·". */
  items: string[];
}

/**
 * One quiet meta line for Athena's recommendation cards, in the same shape as
 * the Food and Movement cards: zone dot and word, then items joined with "·".
 * Each dot stays with the text that follows it so it never dangles at a wrap.
 */
const RecommendationMeta: React.FC<RecommendationMetaProps> = ({ zone, items }) => {
  const parsedZone = zoneFromLegacy(zone);
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
      {parsedZone && <ZoneDot zone={parsedZone} className="text-xs text-muted-foreground" />}
      {items.map((item, index) => (
        <span key={item} className="whitespace-nowrap">
          {(parsedZone || index > 0) && (
            <span aria-hidden="true" className="mr-1.5">·</span>
          )}
          {item}
        </span>
      ))}
    </p>
  );
};

export default RecommendationMeta;
