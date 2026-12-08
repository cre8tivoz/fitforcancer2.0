import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// The reversible switch: with VITE_HOME_ENTRY=legacy the pre-Stage 4 home returns.
vi.mock('../utils/homeEntry', () => ({
  HOME_ENTRY: 'legacy',
  athenaPathFor: (entry: string) => (entry === 'athena' ? '/' : '/assistant'),
  resolveHomeEntry: () => 'legacy',
}));

import App from '../App';

const renderAt = (route: string) =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <App />
    </MemoryRouter>,
  );

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe('home entry switch set to legacy', () => {
  it('puts the previous home page back at / with Home and ATHENA tabs', async () => {
    renderAt('/');
    expect(await screen.findByRole('heading', { name: /check your fatigue/i })).toBeInTheDocument();
    const nav = document.querySelector('nav')!;
    expect(within(nav).getByText('Home').closest('a')).toHaveAttribute('href', '/');
    expect(within(nav).getByText('ATHENA').closest('a')).toHaveAttribute('href', '/assistant');
  });

  it('keeps Athena working at /assistant', () => {
    renderAt('/assistant');
    expect(screen.getByRole('heading', { name: /hello — i’m athena/i })).toBeInTheDocument();
  });
});
