import React from 'react';

export interface FatigueScoreButtonsProps {
  score: number | null;
  isStale: boolean;
  onChoose: (score: number) => void;
  compact?: boolean;
  disabled?: boolean;
}

/** The labelled 0–10 fatigue check-in shared by the Energy Bank popover and chat. */
const FatigueScoreButtons: React.FC<FatigueScoreButtonsProps> = ({
  score,
  isStale,
  onChoose,
  compact = false,
  disabled = false,
}) => (
  <div className="space-y-2">
    <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-11">
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((value) => {
        const isSelected = score === value && !isStale;
        const toneClass =
          value >= 7
            ? 'border-rose-200/80 bg-rose-50/80 text-rose-800 hover:bg-rose-100'
            : value >= 4
              ? 'border-amber-200/80 bg-amber-50/80 text-amber-800 hover:bg-amber-100'
              : 'border-emerald-200/80 bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100';
        return (
          <button
            key={value}
            type="button"
            onClick={() => onChoose(value)}
            disabled={disabled}
            aria-label={`Set fatigue score to ${value}`}
            aria-pressed={isSelected}
            className={`min-h-11 rounded-xl border text-xs font-bold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-brand-ink)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${toneClass} ${isSelected ? 'ring-2 ring-slate-900/35' : ''}`}
          >
            {value}
          </button>
        );
      })}
    </div>
    {!compact && (
      <p className="text-xs text-slate-500">
        0 means no fatigue and 10 means the worst fatigue.
      </p>
    )}
  </div>
);

export default FatigueScoreButtons;
