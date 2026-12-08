import React from 'react';
import { Movement } from '../../types';
import { Brain, CheckCircle2, Clock, Dumbbell, ExternalLink, ShieldAlert, X } from 'lucide-react';
import { getMovementImage } from '../../utils/movementImages';

export interface MovementDetailContentProps {
  movement: Movement;
  titleId?: string;
  descriptionId?: string;
  onClose?: () => void;
  closeLabel?: string;
  closeButtonRef?: React.Ref<HTMLButtonElement>;
}

const BAND_META = {
  Green: {
    label: 'Green · More energy',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  Yellow: {
    label: 'Yellow · Take it easier',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  Red: {
    label: 'Red · Low battery',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
  },
} as const;

const MovementDetailContent: React.FC<MovementDetailContentProps> = ({
  movement,
  titleId = `movement-title-${movement.id}`,
  descriptionId = `movement-description-${movement.id}`,
  onClose,
  closeLabel = 'Close movement',
  closeButtonRef,
}) => {
  const band = BAND_META[movement.intensity];
  const imageUrl = getMovementImage(movement);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white">
      <div className={`relative shrink-0 ${imageUrl ? 'h-48 sm:h-60' : 'bg-[color:var(--color-brand-ink)] pt-14'}`}>
        {imageUrl && (
          <img
            src={imageUrl}
            alt=""
            className="h-full w-full bg-slate-50 object-cover object-center"
            referrerPolicy="no-referrer"
          />
        )}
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
        <div
          className={
            imageUrl
              ? 'absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-5 sm:p-6'
              : 'p-5 text-white sm:p-6'
          }
        >
          <div className="mb-2 flex flex-wrap gap-2">
            <span className={`rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wider ${band.badgeClass}`}>
              {band.label}
            </span>
          </div>
          <h2 id={titleId} className="text-2xl font-bold leading-tight text-white sm:text-3xl">
            {movement.title}
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-4 text-xs font-medium text-white/90">
            <div className="flex items-center gap-1.5">
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>{movement.duration}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{movement.benefit}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain bg-white p-5 sm:space-y-7 sm:p-8">
        <section aria-labelledby={titleId}>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-500">
            How to do it
          </h3>
          <p id={descriptionId} className="text-sm leading-relaxed text-slate-700 sm:text-base">
            {movement.description}
          </p>
        </section>

        <section className="space-y-4 border-t border-slate-100 pt-5" aria-label={`Why ${movement.title} may help`}>
          <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500">Why it may help</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-4">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[color:var(--color-brand-green)]/10 text-[color:var(--color-brand-green)]">
                <Brain className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Mind & Mood</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">{movement.mentalWellbeingBenefit}</p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-4">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[color:var(--color-brand-blue)]/10 text-[color:var(--color-brand-blue)]">
                <Dumbbell className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Body & Strength</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">{movement.strengthBenefit}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4" aria-label={`Things to watch for ${movement.title}`}>
          <div className="mb-2 flex items-center gap-2 text-amber-800">
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            <h3 className="text-xs font-bold uppercase tracking-widest">Things to watch</h3>
          </div>
          <p className="text-sm leading-relaxed text-amber-900">{movement.safetyNote}</p>
        </section>

        {movement.citation && (
          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 text-center">
            {movement.sourceUrl ? (
              <a
                href={movement.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 hover:text-[color:var(--color-brand-green)]"
                aria-label={`Open source for ${movement.title} (opens in new tab)`}
              >
                <span>{movement.citation}</span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
            ) : (
              <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-500">
                {movement.citation}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default MovementDetailContent;
