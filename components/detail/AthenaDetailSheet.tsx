import React, { useCallback, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { RECIPES } from '../../constants';
import { MOVEMENTS } from '../../movements';
import { AthenaRecommendationRef } from '../../types';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import MovementDetailContent from './MovementDetailContent';
import RecipeDetailContent from './RecipeDetailContent';

export interface AthenaDetailSheetProps {
  activeRef: AthenaRecommendationRef | null;
  invokerElement: HTMLElement | null;
  scrollViewportRef?: React.RefObject<HTMLElement | null>;
  onClose: () => void;
}

let sheetTokenCounter = 0;

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const AthenaDetailSheet: React.FC<AthenaDetailSheetProps> = ({
  activeRef,
  invokerElement,
  scrollViewportRef,
  onClose,
}) => {
  const prefersReducedMotion = usePrefersReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const savedInvokerRef = useRef<HTMLElement | null>(null);
  const savedScrollTopRef = useRef<number | null>(null);
  const previousBodyOverflowRef = useRef<string | null>(null);
  const historyTokenRef = useRef<string | null>(null);
  const closedViaPopstateRef = useRef(false);
  const consumingHistoryRef = useRef(false);

  const recipe =
    activeRef?.kind === 'recipe'
      ? RECIPES.find((item) => item.id === activeRef.id) ?? null
      : null;
  const movement =
    activeRef?.kind === 'movement'
      ? MOVEMENTS.find((item) => item.id === activeRef.id) ?? null
      : null;

  const isOpen = Boolean(recipe || movement);

  const consumeTransientHistory = useCallback(() => {
    const token = historyTokenRef.current;
    if (!token || closedViaPopstateRef.current || consumingHistoryRef.current) {
      historyTokenRef.current = null;
      return;
    }

    consumingHistoryRef.current = true;
    historyTokenRef.current = null;

    if (typeof window !== 'undefined') {
      const state = window.history.state as { athenaDetailSheet?: unknown } | null;
      if (state && state.athenaDetailSheet === token) {
        window.history.back();
      }
    }
  }, []);

  const requestClose = useCallback(() => {
    if (!wasOpenRef.current && !isOpen) return;
    const token = historyTokenRef.current;
    if (token && window.history.state?.athenaDetailSheet === token) {
      // Keep the sheet modal until Back has consumed this entry. Otherwise a
      // quick tap on a second card can push its marker before the first pop.
      if (!consumingHistoryRef.current) {
        consumingHistoryRef.current = true;
        window.history.back();
      }
      return;
    }
    onClose();
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      closedViaPopstateRef.current = false;
      consumingHistoryRef.current = false;

      savedScrollTopRef.current = scrollViewportRef?.current?.scrollTop ?? null;
      savedInvokerRef.current =
        invokerElement ??
        (document.activeElement instanceof HTMLElement ? document.activeElement : null);

      if (previousBodyOverflowRef.current === null) {
        previousBodyOverflowRef.current = document.body.style.overflow;
      }
      document.body.style.overflow = 'hidden';

      if (typeof window !== 'undefined') {
        sheetTokenCounter += 1;
        const token = `athena-sheet-${sheetTokenCounter}`;
        historyTokenRef.current = token;
        const currentState =
          typeof window.history.state === 'object' && window.history.state !== null
            ? (window.history.state as Record<string, unknown>)
            : {};
        window.history.pushState(
          { ...currentState, athenaDetailSheet: token },
          '',
          window.location.pathname + window.location.search,
        );
      }

      const focusTarget = closeButtonRef.current ?? dialogRef.current;
      focusTarget?.focus({ preventScroll: true });
      return;
    }

    if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;

      if (previousBodyOverflowRef.current !== null) {
        document.body.style.overflow = previousBodyOverflowRef.current;
        previousBodyOverflowRef.current = null;
      }

      // If closed externally (for example Clear data or scenario switch), consume the marker once.
      consumeTransientHistory();

      if (scrollViewportRef?.current && savedScrollTopRef.current !== null) {
        scrollViewportRef.current.scrollTop = savedScrollTopRef.current;
      }

      const invoker = savedInvokerRef.current;
      savedInvokerRef.current = null;
      savedScrollTopRef.current = null;
      if (invoker && invoker.isConnected) {
        invoker.focus({ preventScroll: true });
      }
    }
  }, [consumeTransientHistory, invokerElement, isOpen, scrollViewportRef]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        requestClose();
      }
    };

    const handlePopState = () => {
      const expectedToken = historyTokenRef.current;
      if (!expectedToken) return;
      const state = window.history.state as { athenaDetailSheet?: unknown } | null;
      if (state?.athenaDetailSheet !== expectedToken) {
        closedViaPopstateRef.current = true;
        historyTokenRef.current = null;
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isOpen, onClose, requestClose]);

  useEffect(() => {
    return () => {
      if (previousBodyOverflowRef.current !== null) {
        document.body.style.overflow = previousBodyOverflowRef.current;
        previousBodyOverflowRef.current = null;
      }
    };
  }, []);

  const handleDialogKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab' || !dialogRef.current) return;

    const focusableElements = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    );
    if (focusableElements.length === 0) {
      event.preventDefault();
      dialogRef.current.focus();
      return;
    }

    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];

    if (event.shiftKey) {
      if (document.activeElement === firstElement || !dialogRef.current.contains(document.activeElement)) {
        lastElement.focus();
        event.preventDefault();
      }
    } else if (document.activeElement === lastElement || !dialogRef.current.contains(document.activeElement)) {
      firstElement.focus();
      event.preventDefault();
    }
  };

  const titleId = recipe
    ? `athena-sheet-recipe-title-${recipe.id}`
    : movement
      ? `athena-sheet-movement-title-${movement.id}`
      : undefined;
  const descriptionId = recipe
    ? `athena-sheet-recipe-benefit-${recipe.id}`
    : movement
      ? `athena-sheet-movement-description-${movement.id}`
      : undefined;

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-6"
          onKeyDown={handleDialogKeyDown}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="absolute inset-0 bg-slate-900/55 backdrop-blur-xs"
            onClick={requestClose}
            aria-hidden="true"
          />

          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            // The sheet surface itself never animates opacity: iOS Safari can
            // leave a composited layer partly transparent, letting chat cards
            // show faintly through the instructions. Only the backdrop fades.
            initial={prefersReducedMotion ? false : { y: 12 }}
            animate={prefersReducedMotion ? undefined : { y: 0 }}
            exit={prefersReducedMotion ? undefined : { y: 12 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            style={{ opacity: 1, backgroundColor: '#ffffff' }}
            data-testid="athena-detail-surface"
            className="relative isolate flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden bg-white opacity-100 pb-[env(safe-area-inset-bottom)] shadow-2xl outline-none sm:h-auto sm:max-h-[90dvh] sm:max-w-2xl sm:rounded-3xl sm:pb-0"
          >
            {recipe && (
              <RecipeDetailContent
                recipe={recipe}
                titleId={titleId}
                benefitId={descriptionId}
                onClose={requestClose}
                closeLabel={`Close ${recipe.title}`}
                closeButtonRef={closeButtonRef}
              />
            )}
            {movement && (
              <MovementDetailContent
                movement={movement}
                titleId={titleId}
                descriptionId={descriptionId}
                onClose={requestClose}
                closeLabel={`Close ${movement.title}`}
                closeButtonRef={closeButtonRef}
              />
            )}
          </motion.div>
        </div>
      )}
    </>
  );
};

export default AthenaDetailSheet;
