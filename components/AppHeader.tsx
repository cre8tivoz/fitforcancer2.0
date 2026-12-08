import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, MessageSquare } from 'lucide-react';
import BrandLockup from './BrandLockup';
import { ATHENA_PATH, LogoMenuBrowseGroup, LogoMenuProjectGroup } from './LogoMenu';
import { Button } from '@/components/ui/button';
import { Menu, MenuPopup, MenuSeparator, MenuTrigger } from '@/components/ui/menu';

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
              <LogoMenuBrowseGroup />
              <MenuSeparator />
              <LogoMenuProjectGroup />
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
