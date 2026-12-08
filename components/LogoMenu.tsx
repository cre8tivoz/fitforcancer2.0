import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Map as MapIcon,
  BookOpen,
  ChartColumnIncreasing,
  ChefHat,
  Footprints,
  HandCoins,
  House,
  Info,
  MessageSquare,
} from 'lucide-react';
import { MenuGroup, MenuGroupLabel, MenuItem } from '@/components/ui/menu';
import { cn } from '@/lib/utils';
import { HOME_ENTRY, athenaPathFor } from '../utils/homeEntry';

export const ATHENA_PATH = athenaPathFor(HOME_ENTRY);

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

/** Shared row style for every item in the logo menu, links and actions alike. */
export const LOGO_MENU_ITEM_CLASS =
  'min-h-11 gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-700';

const LogoMenuLinks: React.FC<{ links: MenuLink[] }> = ({ links }) => {
  const { pathname } = useLocation();
  return (
    <>
      {links.map(({ to, label, icon: Icon, note }) => {
        const isCurrent = pathname === to;
        return (
          <MenuItem
            key={to}
            render={<Link to={to} />}
            aria-current={isCurrent ? 'page' : undefined}
            className={cn(LOGO_MENU_ITEM_CLASS, note && 'items-start', isCurrent && 'bg-muted')}
          >
            <Icon className={cn('size-4 text-muted-foreground', note && 'mt-0.5')} aria-hidden />
            <span className="flex min-w-0 flex-col">
              <span>{label}</span>
              {note && <span className="text-xs font-normal text-muted-foreground">{note}</span>}
            </span>
          </MenuItem>
        );
      })}
    </>
  );
};

/** The "Browse" group, identical on every page. */
export const LogoMenuBrowseGroup: React.FC = () => (
  <MenuGroup>
    <MenuGroupLabel>Browse</MenuGroupLabel>
    <LogoMenuLinks links={BROWSE_LINKS} />
  </MenuGroup>
);

/** The "Project" group (About, Data & Roadmap, Support), identical on every page. */
export const LogoMenuProjectGroup: React.FC = () => (
  <MenuGroup>
    <MenuGroupLabel>Project</MenuGroupLabel>
    <LogoMenuLinks links={PROJECT_LINKS} />
  </MenuGroup>
);
