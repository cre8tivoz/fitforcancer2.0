import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import Resources from '../components/Resources';

const scrollIntoView = vi.fn();

beforeEach(() => {
  scrollIntoView.mockClear();
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: scrollIntoView,
  });
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    callback(0);
    return 1;
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Resources privacy deep link', () => {
  it('opens and positions the privacy card for /resources#privacy', () => {
    render(
      <MemoryRouter initialEntries={['/resources#privacy']}>
        <Resources onClearSavedData={vi.fn()} />
      </MemoryRouter>,
    );

    const privacyButton = screen.getByRole('button', { name: /privacy & sensitive data handling/i });
    expect(privacyButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/ATHENA messages are processed by Google Gemini/i)).toBeInTheDocument();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
  });

  it('keeps the privacy card collapsed on a normal Resources visit', () => {
    render(
      <MemoryRouter initialEntries={['/resources']}>
        <Resources onClearSavedData={vi.fn()} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: /privacy & sensitive data handling/i })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('renders no warning-coloured boxes or chartreuse text, and keeps the disclaimer text', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/resources']}>
        <Resources onClearSavedData={vi.fn()} />
      </MemoryRouter>,
    );

    const html = container.innerHTML;
    expect(html).not.toMatch(/bg-amber-|border-amber-|bg-rose-|text-rose-|border-rose-/);
    expect(html).not.toMatch(/text-brand-lime|text-lime-|text-primary|group-hover:text-brand-lime/);

    expect(screen.getByRole('heading', { level: 1, name: /Evidence & Resources/i })).toBeInTheDocument();
    expect(screen.getByText(/Evidence reviewed: August 2026/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /About this information/i })).toBeInTheDocument();

    expect(
      screen.getByText(/This app provides evidence-informed self-management support\. Your fatigue check-in helps organise content by your current energy; it is not a diagnosis, clinical triage tool, or treatment prescription\. If you develop new or worsening symptoms, or are unsure what is safe for you, contact your treating team\./),
    ).toBeInTheDocument();
    expect(screen.getByText(/rather than relying on the app\./)).toBeInTheDocument();
  });

  it('opens external resources in a new tab with screen-reader text', () => {
    render(
      <MemoryRouter initialEntries={['/resources']}>
        <Resources onClearSavedData={vi.fn()} />
      </MemoryRouter>,
    );

    const link = screen.getByRole('link', { name: /Beyond Blue/i });
    expect(link).toHaveAttribute('href', 'https://www.beyondblue.org.au/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toMatch(/noopener/);
    expect(link).toHaveTextContent('(opens in new tab)');

    const external = Array.from(document.querySelectorAll('a[target="_blank"]'));
    expect(external.length).toBeGreaterThan(10);
    for (const anchor of external) {
      expect(anchor.getAttribute('rel')).toMatch(/noopener/);
      expect(anchor.textContent).toMatch(/opens in new tab/);
    }
  });

  it('renders traffic-light guidance with ZoneDot instead of emoji', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MemoryRouter initialEntries={['/resources']}>
        <Resources onClearSavedData={vi.fn()} />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: /Moving with Your Energy/i }));
    expect(container.querySelectorAll('[data-slot="zone-dot"]')).toHaveLength(3);
    expect(container.textContent).not.toMatch(/🟢|🟡|🔴/u);
  });
});
