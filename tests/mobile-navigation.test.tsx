import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import App from '../App';

const renderApp = (initialRoute = '/') =>
  render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <App />
    </MemoryRouter>,
  );

const trigger = () => screen.getByRole('button', { name: /open fit for cancer menu/i });

describe('logo menu navigation', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('opens by click and lists every destination in two groups', async () => {
    const user = userEvent.setup();
    renderApp('/exercise');

    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    await user.click(trigger());

    const menu = await screen.findByRole('menu');
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    expect(within(menu).getByText('Browse')).toBeInTheDocument();
    expect(within(menu).getByText('Project')).toBeInTheDocument();

    const expected: Array<[RegExp, string]> = [
      [/^Athena$/, '/'],
      [/browse food/i, '/nutrition'],
      [/browse movement/i, '/exercise'],
      [/^Energy Bank$/, '/energy-bank'],
      [/australian resources/i, '/resources'],
      [/about fit for cancer/i, '/about'],
      [/data & roadmap/i, '/data'],
      [/support fit for cancer/i, '/support'],
    ];
    for (const [name, href] of expected) {
      expect(within(menu).getByRole('menuitem', { name })).toHaveAttribute('href', href);
    }
    expect(within(menu).getByText(/helps keep the app free · not treatment support/i)).toBeInTheDocument();
    expect(within(menu).queryByRole('menuitem', { name: /^home/i })).not.toBeInTheDocument();
  });

  it('opens from the keyboard with Enter and ArrowDown, and moves between items with arrow keys', async () => {
    const user = userEvent.setup();
    renderApp('/exercise');

    trigger().focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('menu')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());

    trigger().focus();
    await user.keyboard('{ArrowDown}');
    expect(await screen.findByRole('menu')).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole('menuitem').some((item) => item === document.activeElement)).toBe(true));

    const first = document.activeElement;
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).not.toBe(first);
    expect(screen.getAllByRole('menuitem')).toContain(document.activeElement);
  });

  it('marks the current page with aria-current', async () => {
    const user = userEvent.setup();
    renderApp('/resources');

    await user.click(trigger());
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: /australian resources/i })).toHaveAttribute('aria-current', 'page');
    expect(within(menu).getByRole('menuitem', { name: /browse food/i })).not.toHaveAttribute('aria-current');
    expect(menu.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
  });

  it('closes on Escape and returns focus to the trigger', async () => {
    const user = userEvent.setup();
    renderApp('/exercise');

    await user.click(trigger());
    await screen.findByRole('menu');
    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(trigger()).toHaveFocus();
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
  });

  it('navigates when a link is chosen and closes the menu', async () => {
    const user = userEvent.setup();
    renderApp('/energy-bank');

    await user.click(trigger());
    const menu = await screen.findByRole('menu');
    await user.click(within(menu).getByRole('menuitem', { name: /browse food/i }));

    expect(await screen.findByRole('heading', { name: /recovery nutrition/i })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows the section name and a Back to Athena link on other pages', () => {
    renderApp('/exercise');

    const header = document.querySelector('header') as HTMLElement;
    expect(within(header).getByText('Movement').tagName).toBe('P');
    expect(within(header).getByRole('link', { name: 'Back to Athena' })).toHaveAttribute('href', '/');
  });

  it('has a slim footer with the secondary links and no old dark nav bar', () => {
    renderApp('/exercise');

    const footer = document.querySelector('footer') as HTMLElement;
    expect(within(footer).getByRole('link', { name: 'Resources' })).toHaveAttribute('href', '/resources');
    expect(within(footer).getByRole('link', { name: 'About' })).toHaveAttribute('href', '/about');
    expect(within(footer).getByRole('link', { name: 'Data & Roadmap' })).toHaveAttribute('href', '/data');
    expect(within(footer).getByRole('link', { name: 'Support' })).toHaveAttribute('href', '/support');
    expect(footer.querySelector('svg, img')).toBeNull();

    expect(document.querySelector('nav.sticky')).toBeNull();
    expect(document.querySelector('[class*="bg-[color:var(--color-brand-ink)]"][class*="sticky"]')).toBeNull();
    expect(document.querySelector('#mobile-navigation-menu')).toBeNull();
    expect(screen.queryByRole('button', { name: /open navigation menu/i })).not.toBeInTheDocument();
  });

  it.each(['/about', '/support', '/resources', '/data'])('renders no Sparkles or Heart icons on %s', async (route) => {
    renderApp(route);
    await screen.findAllByRole('heading', { level: 1 });
    await waitFor(() => expect(document.querySelector('main h2, main h1')).toBeTruthy());

    expect(document.querySelector('.lucide-heart')).toBeNull();
    expect(document.querySelector('.lucide-sparkles')).toBeNull();
    expect(document.querySelector('.lucide-wand-sparkles')).toBeNull();
  });
});
