import React, { useEffect, useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CartesianGrid, Line, LineChart, ReferenceArea, XAxis, YAxis } from 'recharts';
import { EnergyHistoryEntry } from '../types';
import { getEnergyHistory } from '../utils/patientContextStorage';
import { HOME_ENTRY, athenaPathFor } from '../utils/homeEntry';
import CaregiverExportButton from './CaregiverExportButton';
import { Button } from '@/components/ui/button';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Item, ItemContent, ItemDescription, ItemGroup } from '@/components/ui/item';
import { ZoneDot } from '@/components/ui/zone-dot';

interface EnergyBankProps {
  refreshKey?: number;
  currentFatigueScore?: number | null;
}

const formatShortDate = (isoDate: string) =>
  new Intl.DateTimeFormat('en-AU', { month: 'short', day: 'numeric' }).format(new Date(isoDate));

const formatLongDate = (isoDate: string) =>
  new Intl.DateTimeFormat('en-AU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(isoDate));

const getZoneLabel = (score: number): 'Green' | 'Yellow' | 'Red' => {
  if (score >= 7) return 'Red';
  if (score >= 4) return 'Yellow';
  return 'Green';
};

const ZONE_KEY = { Green: 'green', Yellow: 'yellow', Red: 'red' } as const;

const ATHENA_PATH = athenaPathFor(HOME_ENTRY);

const chartConfig = {
  score: {
    label: 'Fatigue',
    color: 'var(--color-brand-ink)',
  },
} satisfies ChartConfig;

const DAY_MS = 24 * 60 * 60 * 1000;

const EnergyBank: React.FC<EnergyBankProps> = ({ refreshKey = 0, currentFatigueScore }) => {
  const [history, setHistory] = useState<EnergyHistoryEntry[]>([]);

  useEffect(() => {
    setHistory(getEnergyHistory());
  }, [refreshKey]);

  const chartData = useMemo(
    () =>
      history.map((entry) => ({
        ...entry,
        shortDate: formatShortDate(entry.date),
      })),
    [history],
  );

  const recentEntries = useMemo(() => history.slice(-7), [history]);

  const summaryText = useMemo(() => {
    if (recentEntries.length === 0) {
      return 'No recent check-ins saved yet.';
    }

    const zoneCounts = recentEntries.reduce<Record<'Green' | 'Yellow' | 'Red', number>>(
      (accumulator, entry) => {
        const zone = getZoneLabel(entry.score);
        accumulator[zone] += 1;
        return accumulator;
      },
      { Green: 0, Yellow: 0, Red: 0 },
    );

    const dominantZone = (Object.entries(zoneCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Yellow') as
      | 'Green'
      | 'Yellow'
      | 'Red';

    return `Last ${recentEntries.length} check-ins: mostly ${dominantZone} zone.`;
  }, [recentEntries]);

  const chartSummaryId = useId();

  const pageIntro = (
    <div className="space-y-2">
      <h1 className="text-3xl font-bold text-foreground">Energy Bank</h1>
      <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
        {history.length === 0
          ? 'Track how your fatigue changes over time and keep a personal log you can share with your care team.'
          : 'Energy Bank keeps your latest 30 fatigue check-ins on this device. Adding another check-in after that removes the oldest entry; clearing your saved browser data removes the history.'}
      </p>
    </div>
  );

  if (history.length === 0) {
    return (
      <div className="space-y-8 animate-fade-in">
        {pageIntro}

        <Empty className="border border-border py-12">
          <EmptyHeader>
            <EmptyTitle className="text-base">No check-ins yet</EmptyTitle>
            <EmptyDescription>
              Check-ins are made with Athena&apos;s Energy Bank. Your Energy Bank starts filling up as soon as you choose a fatigue score in ATHENA.
            </EmptyDescription>
          </EmptyHeader>
          <Button render={<Link to={ATHENA_PATH} />} className="min-h-11 px-4 sm:min-h-9">
            Check in with Athena
          </Button>
        </Empty>
      </div>
    );
  }

  const latestEntry = history[history.length - 1];
  const firstEntry = history[0];
  const spanDays = Math.max(
    1,
    Math.ceil((new Date(latestEntry.date).getTime() - new Date(firstEntry.date).getTime()) / DAY_MS),
  );
  const chartSummary = `${history.length} ${history.length === 1 ? 'check-in' : 'check-ins'} over the last ${spanDays} ${spanDays === 1 ? 'day' : 'days'}, latest ${latestEntry.score}/10.`;

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        {pageIntro}
        <CaregiverExportButton currentFatigueScore={currentFatigueScore ?? null} />
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:max-w-sm">
        <div className="rounded-xl border border-border bg-card p-4">
          <dt className="text-xs text-muted-foreground">Latest score</dt>
          <dd className="mt-1 text-2xl font-semibold text-foreground">{latestEntry.score}/10</dd>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <dt className="text-xs text-muted-foreground">Entries saved</dt>
          <dd className="mt-1 text-2xl font-semibold text-foreground">{history.length}</dd>
        </div>
      </dl>

      <section className="space-y-3 rounded-xl border border-border bg-card p-4 sm:p-6">
        <div>
          <h2 className="text-lg font-semibold text-foreground">30-Day Fatigue Trend</h2>
          <p className="text-sm leading-6 text-muted-foreground">Scores run from 0 = no fatigue to 10 = worst fatigue, matching your traffic-light zones.</p>
        </div>

        <p className="text-sm text-muted-foreground">{summaryText}</p>

        <ChartContainer
          config={chartConfig}
          role="img"
          aria-label="Fatigue check-in trend, scores from 0 to 10 over time"
          aria-describedby={chartSummaryId}
          className="aspect-auto h-64 w-full"
        >
          <LineChart data={chartData} margin={{ top: 12, right: 8, left: -18, bottom: 8 }}>
            <ReferenceArea y1={0} y2={3.5} fill="#3f8f5a" fillOpacity={0.08} stroke="none" ifOverflow="hidden" />
            <ReferenceArea y1={3.5} y2={6.5} fill="#b38600" fillOpacity={0.08} stroke="none" ifOverflow="hidden" />
            <ReferenceArea y1={6.5} y2={10} fill="#c2412d" fillOpacity={0.08} stroke="none" ifOverflow="hidden" />
            <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="shortDate" tickLine={false} axisLine={false} minTickGap={18} tickMargin={8} />
            <YAxis domain={[0, 10]} allowDecimals={false} tickCount={6} tickLine={false} axisLine={false} />
            <ChartTooltip
              cursor={{ stroke: 'var(--color-border)' }}
              content={
                <ChartTooltipContent
                  hideIndicator
                  labelFormatter={(_, payload) => {
                    const entry = payload?.[0]?.payload as EnergyHistoryEntry | undefined;
                    return entry ? formatLongDate(entry.date) : '';
                  }}
                  formatter={(value, _name, item) => {
                    const entry = item.payload as EnergyHistoryEntry;
                    return (
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-foreground">Fatigue score: {value}/10</p>
                        <p className="max-w-52 text-xs leading-5 text-muted-foreground">
                          {entry.note || 'No note saved for this check-in.'}
                        </p>
                      </div>
                    );
                  }}
                />
              }
            />
            <Line
              type="monotone"
              dataKey="score"
              name="Fatigue"
              stroke="var(--color-score)"
              strokeWidth={2}
              dot={{ r: 3, strokeWidth: 2, fill: 'var(--color-brand-cream)', stroke: 'var(--color-score)' }}
              activeDot={{ r: 5, strokeWidth: 2, fill: 'var(--color-score)', stroke: 'var(--color-brand-cream)' }}
              isAnimationActive={false}
            />
          </LineChart>
        </ChartContainer>
        <p id={chartSummaryId} className="sr-only">
          {chartSummary}
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">History Log</h2>

        <ItemGroup className="max-h-[26rem] gap-0 overflow-y-auto rounded-xl border border-border bg-card p-1 sm:p-2">
          {[...history].reverse().map((entry) => {
            const zone = getZoneLabel(entry.score);
            return (
              <Item key={entry.id} size="sm" className="items-start rounded-none border-x-0 border-t-0 border-b-border/60 last:border-b-0">
                <ItemContent>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <ZoneDot zone={ZONE_KEY[zone]} className="font-medium" />
                    <span className="text-sm font-medium text-foreground">{entry.score}/10</span>
                    <span className="text-xs text-muted-foreground">{formatLongDate(entry.date)}</span>
                  </div>
                  <ItemDescription className="line-clamp-none">{entry.note || 'No note saved.'}</ItemDescription>
                </ItemContent>
              </Item>
            );
          })}
        </ItemGroup>
      </section>
    </div>
  );
};

export default EnergyBank;
