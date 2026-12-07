import React, { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import AthenaDetailSheet from '../components/detail/AthenaDetailSheet';
import { AthenaRecommendationRef } from '../types';

afterEach(() => {
  cleanup();
  document.body.style.overflow = '';
  window.history.replaceState({}, '', '/preview/athena');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const DetailSheetHarness: React.FC<{ initialScrollTop?: number }> = ({
  initialScrollTop = 240,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeRef, setActiveRef] = useState<AthenaRecommendationRef | null>(null);
  const [invoker, setInvoker] = useState<HTMLElement | null>(null);

  return (
    <div>
      <div
        ref={(node) => {
          scrollRef.current = node;
          if (node && node.scrollTop === 0 && initialScrollTop > 0) {
            Object.defineProperty(node, 'scrollTop', {
              configurable: true,
              writable: true,
              value: initialScrollTop,
            });
          }
        }}
        data-testid="scroll-log"
      >
        <button
          type="button"
          onClick={(event) => {
            setInvoker(event.currentTarget);
            setActiveRef({ kind: 'recipe', id: '10' });
          }}
        >
          View recipe: Hydrating Watermelon &amp; Mint Cooler
        </button>

        <button
          type="button"
          onClick={(event) => {
            setInvoker(event.currentTarget);
            setActiveRef({ kind: 'movement', id: '16' });
          }}
        >
          View movement: Diaphragmatic Breathing
        </button>
      </div>

      <AthenaDetailSheet
        activeRef={activeRef}
        invokerElement={invoker}
        scrollViewportRef={scrollRef}
        onClose={() => setActiveRef(null)}
      />
    </div>
  );
};

describe('AthenaDetailSheet', () => {
  it('opens canonical recipe details locally, traps focus, and restores scroll and invoker focus on Close', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState({ idx: 0 }, '', '/preview/athena');

    render(<DetailSheetHarness initialScrollTop={240} />);

    const recipeButton = screen.getByRole('button', {
      name: /view recipe: hydrating watermelon & mint cooler/i,
    });
    const scrollLog = screen.getByTestId('scroll-log');

    expect(scrollLog.scrollTop).toBe(240);

    await user.click(recipeButton);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('heading', { name: 'Hydrating Watermelon & Mint Cooler' })).toBeInTheDocument();
    expect(screen.getByText(/Treatment-side-effect note/i)).toBeInTheDocument();
    expect(screen.getByText(/Australian metric units/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    const closeBtn = screen.getByRole('button', {
      name: /close hydrating watermelon & mint cooler/i,
    });
    expect(closeBtn).toHaveFocus();

    // Verify Tab focus containment wraps inside the dialog
    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
    await user.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Simulate the scroll container moving while sheet was open, then close
    scrollLog.scrollTop = 0;
    await user.click(closeBtn);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(scrollLog.scrollTop).toBe(240);
    expect(recipeButton).toHaveFocus();
  });

  it('pushes one transient history marker without URL leakage and closes cleanly on popstate', async () => {
    const user = userEvent.setup();
    window.history.replaceState({ custom: 'keep-me' }, '', '/preview/athena');
    const pushStateSpy = vi.spyOn(window.history, 'pushState');
    const backSpy = vi.spyOn(window.history, 'back');

    render(<DetailSheetHarness />);

    const movementButton = screen.getByRole('button', {
      name: /view movement: diaphragmatic breathing/i,
    });
    await user.click(movementButton);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Diaphragmatic Breathing' })).toBeInTheDocument();
    expect(screen.getByText(/Things to watch/i)).toBeInTheDocument();

    expect(pushStateSpy).toHaveBeenCalledTimes(1);
    const [pushedState, , pushedUrl] = pushStateSpy.mock.calls[0];
    expect(pushedUrl).toBe('/preview/athena');
    expect(window.location.pathname).toBe('/preview/athena');
    expect(window.location.search).toBe('');
    expect(pushedState).toMatchObject({ custom: 'keep-me' });
    expect((pushedState as { athenaDetailSheet?: string }).athenaDetailSheet).toBeTruthy();

    // Simulate mobile hardware Back / edge-swipe popstate
    act(() => {
      window.history.replaceState({ custom: 'keep-me' }, '', '/preview/athena');
      fireEvent(window, new PopStateEvent('popstate', { state: { custom: 'keep-me' } }));
    });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    // popstate dismissal must NOT call history.back() again
    expect(backSpy).not.toHaveBeenCalled();
    expect(movementButton).toHaveFocus();
  });

  it('finishes the first Close traversal before opening a second item and swiping back', async () => {
    const user = userEvent.setup();
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const finishBack = () => {
      window.history.replaceState({}, '', '/preview/athena');
      fireEvent(window, new PopStateEvent('popstate', { state: {} }));
    };
    render(<DetailSheetHarness />);
    const movement = screen.getByRole('button', { name: /view movement/i });
    const recipe = screen.getByRole('button', { name: /view recipe/i });
    await user.click(movement);
    await user.click(screen.getByRole('button', { name: /close diaphragmatic/i }));
    expect(back).toHaveBeenCalledTimes(1);
    finishBack();
    expect(movement).toHaveFocus();
    await user.click(recipe);
    expect(screen.queryByRole('heading', { name: 'Diaphragmatic Breathing' })).toBeNull();
    finishBack();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(recipe).toHaveFocus();
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('consumes the transient history entry once on Escape across repeated opens without double-popping', async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, '', '/preview/athena');
    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {
      window.history.replaceState({}, '', '/preview/athena');
      fireEvent(window, new PopStateEvent('popstate', { state: {} }));
    });

    render(<DetailSheetHarness />);

    const recipeButton = screen.getByRole('button', {
      name: /view recipe: hydrating watermelon & mint cooler/i,
    });

    await user.click(recipeButton);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(backSpy).toHaveBeenCalledTimes(1);

    // Repeat open + close cycle
    const movementButton = screen.getByRole('button', {
      name: /view movement: diaphragmatic breathing/i,
    });
    await user.click(movementButton);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /close diaphragmatic breathing/i }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(backSpy).toHaveBeenCalledTimes(2);
  });
});
