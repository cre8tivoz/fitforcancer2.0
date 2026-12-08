import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown } from 'lucide-react';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';

// Adapted from Vercel AI Elements' official Conversation component for this
// existing Vite/Gemini app. The public composition model is retained while the
// AI SDK-specific download typing and use-stick-to-bottom dependency are omitted.
// Upstream: https://github.com/vercel/ai-elements/blob/main/packages/elements/src/conversation.tsx

type ConversationContextValue = {
  isAtBottom: boolean;
  overlayHost: HTMLDivElement | null;
  scrollToBottom: (behavior?: ScrollBehavior) => void;
};

const ConversationContext = createContext<ConversationContextValue | null>(null);

const BOTTOM_THRESHOLD_PX = 72;

export type ConversationProps = React.HTMLAttributes<HTMLDivElement> & {
  bottomThreshold?: number;
  viewportRef?: React.Ref<HTMLDivElement>;
};

export const Conversation: React.FC<ConversationProps> = ({
  className = '',
  children,
  bottomThreshold = BOTTOM_THRESHOLD_PX,
  viewportRef: externalViewportRef,
  ...props
}) => {
  const innerViewportRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const [overlayHost, setOverlayHost] = useState<HTMLDivElement | null>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const isAtBottomRef = useRef(true);

  const assignViewportRef = useCallback(
    (node: HTMLDivElement | null) => {
      innerViewportRef.current = node;
      if (!externalViewportRef) return;
      if (typeof externalViewportRef === 'function') {
        externalViewportRef(node);
      } else {
        (externalViewportRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
      }
    },
    [externalViewportRef],
  );

  const updateBottomState = useCallback(() => {
    const viewport = innerViewportRef.current;
    if (!viewport) return;

    const distance = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
    const nextIsAtBottom = distance <= bottomThreshold;
    isAtBottomRef.current = nextIsAtBottom;
    setIsAtBottom(nextIsAtBottom);
  }, [bottomThreshold]);

  const scrollToBottom = useCallback(
    (behavior?: ScrollBehavior) => {
      const viewport = innerViewportRef.current;
      if (!viewport) return;

      const resolvedBehavior: ScrollBehavior =
        prefersReducedMotion ? 'auto' : (behavior ?? 'smooth');
      viewport.scrollTo({ top: viewport.scrollHeight, behavior: resolvedBehavior });
      isAtBottomRef.current = true;
      setIsAtBottom(true);
    },
    [prefersReducedMotion],
  );

  useEffect(() => {
    const viewport = innerViewportRef.current;
    if (!viewport || typeof ResizeObserver === 'undefined') return;

    const content = viewport.firstElementChild;
    if (!content) return;

    const observer = new ResizeObserver(() => {
      if (isAtBottomRef.current) scrollToBottom(prefersReducedMotion ? 'auto' : 'smooth');
      else updateBottomState();
    });
    observer.observe(content);

    return () => observer.disconnect();
  }, [prefersReducedMotion, scrollToBottom, updateBottomState]);

  return (
    <ConversationContext.Provider value={{ isAtBottom, overlayHost, scrollToBottom }}>
      <div
        ref={setOverlayHost}
        className={`relative min-h-0 flex-1 overflow-hidden ${className}`}
        {...props}
      >
        <div
          ref={assignViewportRef}
          onScroll={updateBottomState}
          role="log"
          aria-label="ATHENA conversation"
          aria-live="polite"
          aria-relevant="additions text"
          className="h-full min-h-0 overflow-y-auto overscroll-contain"
        >
          {children}
        </div>
      </div>
    </ConversationContext.Provider>
  );
};

export type ConversationContentProps = React.HTMLAttributes<HTMLDivElement>;

export const ConversationContent: React.FC<ConversationContentProps> = ({
  className = '',
  ...props
}) => (
  <div className={`flex min-h-full flex-col gap-6 p-4 sm:p-5 ${className}`} {...props} />
);

export type ConversationScrollButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement>;

export const ConversationScrollButton: React.FC<ConversationScrollButtonProps> = ({
  className = '',
  children,
  ...props
}) => {
  const context = useContext(ConversationContext);
  if (!context || context.isAtBottom || !context.overlayHost) return null;

  return createPortal(
    <button
      type="button"
      onClick={() => context.scrollToBottom()}
      aria-label="Jump to latest ATHENA message"
      className={`absolute bottom-4 left-1/2 z-10 inline-flex min-h-11 -translate-x-1/2 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-lg transition-colors hover:border-brand-lime hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-lime focus-visible:ring-offset-2 ${className}`}
      {...props}
    >
      {children ?? (
        <>
          <ArrowDown className="h-4 w-4" />
          Latest
        </>
      )}
    </button>,
    context.overlayHost,
  );
};

export const useConversation = () => {
  const context = useContext(ConversationContext);
  if (!context) throw new Error('useConversation must be used inside Conversation');
  return context;
};
