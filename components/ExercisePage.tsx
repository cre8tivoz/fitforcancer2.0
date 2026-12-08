import React, { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MOVEMENTS } from '../movements';
import MovementCard from './MovementCard';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Menu, MenuPopup, MenuRadioGroup, MenuRadioItem, MenuTrigger } from '@/components/ui/menu';
import { ZoneDot, zoneFromLegacy } from '@/components/ui/zone-dot';

const ZONE_OPTIONS = ['🟢 Green', '🟡 Yellow', '🔴 Red'] as const;

interface ExercisePageProps {
  fatigueScore?: number | null;
  fatigueZone: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | null;
  exerciseZoneFilter: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All' | null;
  isMyelomaPatient: boolean;
  onExerciseZoneFilterChange: (zone: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All') => void;
}

const ExercisePage: React.FC<ExercisePageProps> = ({
  fatigueZone,
  exerciseZoneFilter,
  isMyelomaPatient,
  onExerciseZoneFilterChange,
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const prefersReducedMotion = usePrefersReducedMotion();
  const suppressNextNormalEntryScrollRef = useRef(false);
  const athenaTargetId = searchParams.get('athena');
  const athenaTarget = athenaTargetId ? MOVEMENTS.find((movement) => movement.id === athenaTargetId) : undefined;
  const currentExerciseZone = exerciseZoneFilter === 'All' ? null : (exerciseZoneFilter || fatigueZone);

  const clearAthenaTarget = () => {
    if (!searchParams.has('athena')) return;
    suppressNextNormalEntryScrollRef.current = true;
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('athena');
    setSearchParams(nextParams, { replace: true });
  };

  const changeExerciseZoneFilter = (zone: '🟢 Green' | '🟡 Yellow' | '🔴 Red' | 'All') => {
    clearAthenaTarget();
    // App toggles a repeated value back to "follow my zone", which suits the
    // old chips but not a menu or a clear button: choosing what is already
    // selected keeps it.
    if (zone !== exerciseZoneFilter) onExerciseZoneFilterChange(zone);
  };

  const filteredMovements = MOVEMENTS.filter((movement) => {
    if (movement.id === athenaTarget?.id) return true;
    if (exerciseZoneFilter === 'All' || !currentExerciseZone) return true;
    const zoneKey = currentExerciseZone.split(' ')[1] as 'Green' | 'Yellow' | 'Red';
    return movement.intensity === zoneKey;
  });

  useEffect(() => {
    if (athenaTarget) return;
    if (suppressNextNormalEntryScrollRef.current) {
      suppressNextNormalEntryScrollRef.current = false;
      return;
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [athenaTarget]);

  useEffect(() => {
    if (!athenaTarget) return;
    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(`movement-${athenaTarget.id}`);
      if (!target) return;
      target.focus({ preventScroll: true });
      target.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'center',
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [athenaTarget, prefersReducedMotion]);

  const activeExerciseZone = exerciseZoneFilter === 'All' ? 'All' : (exerciseZoneFilter ?? fatigueZone ?? 'All');
  const isFollowingOwnZone = exerciseZoneFilter === null && fatigueZone !== null;
  const isEnergyFilterActive = activeExerciseZone !== 'All';
  const isFiltering = isEnergyFilterActive;
  const zoneWord = (zone: string) => {
    const z = zoneFromLegacy(zone);
    return z ? z.charAt(0).toUpperCase() + z.slice(1) : zone;
  };

  const clearAllFilters = () => changeExerciseZoneFilter('All');

  return (
    <div className="min-w-0 space-y-6 animate-fade-in">
      <div className="flex min-w-0 flex-col gap-5">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold text-foreground">Movement</h1>
          <p className="mt-1 text-muted-foreground">
            Evidence-informed movement ideas matched to how much energy you have today. The zones are an effort guide, not a medical severity rating.
          </p>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Menu>
            <MenuTrigger
              render={<Button variant={isEnergyFilterActive ? 'default' : 'outline'} className="min-h-11 sm:min-h-9" />}
            >
              <span>Energy: {activeExerciseZone === 'All' ? 'All' : zoneWord(activeExerciseZone)}</span>
              {isFollowingOwnZone && (
                <>
                  <span aria-hidden="true">(yours)</span>
                  <span className="sr-only">, following your current zone</span>
                </>
              )}
              <ChevronDown aria-hidden="true" />
            </MenuTrigger>
            <MenuPopup align="start">
              <MenuRadioGroup
                value={activeExerciseZone}
                onValueChange={(value) => changeExerciseZoneFilter(value as typeof ZONE_OPTIONS[number] | 'All')}
              >
                <MenuRadioItem value="All" closeOnClick>All</MenuRadioItem>
                {ZONE_OPTIONS.map((zone) => {
                  const zoneKey = zoneFromLegacy(zone);
                  return (
                    <MenuRadioItem key={zone} value={zone} closeOnClick>
                      {zoneKey && (
                        <ZoneDot
                          zone={zoneKey}
                          label={zone === fatigueZone ? `${zoneWord(zone)} (yours)` : zoneWord(zone)}
                        />
                      )}
                    </MenuRadioItem>
                  );
                })}
              </MenuRadioGroup>
            </MenuPopup>
          </Menu>

          {isFiltering && (
            <Button type="button" variant="link" className="min-h-11 sm:min-h-9" onClick={clearAllFilters}>
              Clear all filters
            </Button>
          )}
        </div>

        {athenaTarget && (
          <p className="text-sm text-muted-foreground">
            Suggested by Athena: {athenaTarget.title}. It stays visible here even if an older manual filter would otherwise hide it.
          </p>
        )}

        {currentExerciseZone && (
          <p className="text-sm text-muted-foreground">
            {currentExerciseZone === '🟢 Green' && 'Green shows options for days when you have more capacity for walking, strength and coordination.'}
            {currentExerciseZone === '🟡 Yellow' && 'Yellow keeps the options shorter, supported or easier to scale back.'}
            {currentExerciseZone === '🔴 Red' && 'Red starts with small seated or lying-down movements. Doing less, or resting, is completely valid.'}
          </p>
        )}

        {exerciseZoneFilter === '🟢 Green' && fatigueZone === '🔴 Red' && (
          <p className="text-sm text-muted-foreground">
            You asked to see the higher-energy options while your current check-in is Red. Treat these as ideas to browse, not a target you need to hit today.
          </p>
        )}
      </div>

      {isMyelomaPatient && (
        <section className="rounded-lg bg-muted/60 p-4" aria-label="Myeloma and bone health">
          <h2 className="mb-1.5 text-sm font-medium text-foreground">Myeloma and bone health</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            If myeloma has affected your bones, movement is not automatically off-limits, but loading and range should take the location and stability of affected bones into account. New or localised bone/back pain is a reason to stop that movement and check in with your treating team. An exercise physiologist or physiotherapist can tailor this properly.
          </p>
        </section>
      )}

      {currentExerciseZone === '🔴 Red' && (
        <section className="rounded-lg bg-muted/60 p-4" aria-label="Low-battery day">
          <h2 className="mb-3 text-sm font-medium text-foreground">Low-battery day: keep it small</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="space-y-1">
              <h3 className="text-sm font-medium text-foreground">Pace</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">Break things into smaller pieces and stop before you are completely spent.</p>
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-medium text-foreground">Prioritise</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">Use your limited energy on what matters today. Non-essential things can wait.</p>
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-medium text-foreground">Position</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">Sitting or lying down can make a movement require less effort and remove some balance demand.</p>
            </div>
          </div>
        </section>
      )}

      {filteredMovements.length > 0 ? (
        <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 md:gap-5 lg:grid-cols-3">
          {filteredMovements.map((movement) => {
            const isAthenaTarget = movement.id === athenaTarget?.id;
            return (
              <div
                key={movement.id}
                id={`movement-${movement.id}`}
                tabIndex={isAthenaTarget ? -1 : undefined}
                aria-label={isAthenaTarget ? `ATHENA recommendation: ${movement.title}` : undefined}
                className={`scroll-mt-24 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 ${isAthenaTarget ? 'athena-target-arrival ring-2 ring-ring ring-offset-4 ring-offset-[color:var(--color-brand-cream)]' : ''}`}
              >
                <MovementCard movement={movement} />
              </div>
            );
          })}
        </div>
      ) : (
        <Empty className="border py-12">
          <EmptyHeader>
            <EmptyTitle className="text-base">No movements found</EmptyTitle>
            <EmptyDescription>Try a different energy zone.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button type="button" variant="outline" onClick={clearAllFilters}>Clear all filters</Button>
          </EmptyContent>
        </Empty>
      )}

      <p className="text-sm leading-relaxed text-muted-foreground">
        <span className="font-medium text-foreground">Evidence note.</span> Current Australian guidance encourages people with cancer to be as active as their abilities and circumstances allow. There is no single exercise dose that is right for everyone, so these cards are starting points rather than a prescription.
      </p>
    </div>
  );
};

export default ExercisePage;
