import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Map as MapIcon,
  BookOpen,
  ChartColumnIncreasing,
  ChefHat,
  ChevronDown,
  Footprints,
  HandCoins,
  House,
  Info,
  MessageSquare,
} from 'lucide-react';
import BrandLockup from './BrandLockup';
import { Button } from '@/components/ui/button';
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from '@/components/ui/menu';
import { cn } from '@/lib/utils';
import { HOME_ENTRY, athenaPathFor } from '../utils/homeEntry';

const ATHENA_PATH = athenaPathFor(HOME_ENTRY);

interface MenuLink {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  note?: string;
}

/** With Athena at `/` the old Home tab and the Athena link are one. In legacy mode Home keeps its own entry. */
const BROWSE_LINKS: MenuLink[] = [
  ...(HOME_ENTRY === 'legacy' ? [{ to: '/', label: 'Home', icon: House }] : []),
  { to: ATHENA_PATH, label: 'Athena', icon: MessageSquare },
  { to: '/nutrition', label: 'Browse Food', icon: ChefHat },
  { to: '/exercise', label: 'Browse Movement', icon: Footprints },
  { to: '/energy-bank', label: 'Energy Bank', icon: ChartColumnIncreasing },
  { to: '/resources', label: 'Australian Resources', icon: BookOpen },
];

const PROJECT_LINKS: MenuLink[] = [
  { to: '/about', label: 'About Fit for Cancer', icon: Info },
  { to: '/data', label: 'Data & Roadmap', icon: MapIcon },
  {
    to: '/support',
    label: 'Support Fit for Cancer',
    icon: HandCoins,
    note: 'Helps keep the app free · not treatment support',
  },
];

const SECTION_NAMES: Record<string, string> = {
  '/exercise': 'Movement',
  '/nutrition': 'Food',
  '/energy-bank': 'Energy Bank',
  '/resources': 'Resources',
  '/about': 'About',
  '/data': 'Data & Roadmap',
  '/support': 'Support',
};

export const sectionNameFor = (pathname: string): string => SECTION_NAMES[pathname.replace(/\/+$/, '') || '/'] ?? '';

const AppHeader: React.FC = () => {
  const { pathname } = useLocation();
  const section = sectionNameFor(pathname);

  const renderLink = ({ to, label, icon: Icon, note }: MenuLink) => {
    const isCurrent = pathname === to;
    return (
      <MenuItem
        key={to}
        render={<Link to={to} />}
        aria-current={isCurrent ? 'page' : undefined}
        className={cn(
          'min-h-11 gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-700',
          note && 'items-start',
          isCurrent && 'bg-muted',
        )}
      >
        <Icon className={cn('size-4 text-muted-foreground', note && 'mt-0.5')} aria-hidden />
        <span className="flex min-w-0 flex-col">
          <span>{label}</span>
          {note && <span className="text-xs font-normal text-muted-foreground">{note}</span>}
        </span>
      </MenuItem>
    );
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-[color:var(--color-brand-cream)]/95 px-4 py-2.5 backdrop-blur-xs">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1">
        <div>
          <Menu>
            <MenuTrigger
              aria-label="Open Fit for Cancer menu"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-200/60 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <BrandLockup compact markOnly variant="light" className="size-8" />
              <ChevronDown size={14} aria-hidden="true" />
            </MenuTrigger>
            <MenuPopup align="start" sideOffset={6} className="w-72 max-w-[calc(100vw-2rem)] rounded-2xl bg-white">
              <MenuGroup>
                <MenuGroupLabel>Browse</MenuGroupLabel>
                {BROWSE_LINKS.map(renderLink)}
              </MenuGroup>
              <MenuSeparator />
              <MenuGroup>
                <MenuGroupLabel>Project</MenuGroupLabel>
                {PROJECT_LINKS.map(renderLink)}
              </MenuGroup>
            </MenuPopup>
          </Menu>
        </div>

        <p className="text-sm font-medium text-muted-foreground">{section}</p>

        <div className="justify-self-end">
          <Button
            variant="outline"
            size="sm"
            render={<Link to={ATHENA_PATH} aria-label="Back to Athena" />}
            className="min-h-11 gap-1.5 rounded-xl px-3 text-xs focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MessageSquare aria-hidden="true" />
            Athena
          </Button>
        </div>
      </div>
    </header>
  );
};

export default AppHeader;
