import { vi } from "vitest";
import "@testing-library/jest-dom/vitest";

// Provide a predictable in-memory Storage implementation without assigning
// through happy-dom's read-only localStorage accessor.
if (typeof window !== "undefined") {
  const store = new Map<string, string>();
  const localStorageMock = {
    getItem: (key: string): string | null => store.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      store.set(key, value);
    },
    removeItem: (key: string): void => {
      store.delete(key);
    },
    clear: (): void => {
      store.clear();
    },
    get length(): number {
      return store.size;
    },
    key: (index: number): string | null => Array.from(store.keys())[index] ?? null,
  };
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    writable: true,
    value: localStorageMock,
  });
}

// ─── Browser API mocks for component tests ─────────────────
if (typeof window !== "undefined") {
  // Component tests assert content and navigation, not native animation timing.
  // Use Motion's JavaScript fallback: Happy DOM 21's canceled WAAPI promises
  // otherwise reject during component cleanup.
  Object.defineProperty(window.Element.prototype, "animate", {
    configurable: true,
    writable: true,
    value: undefined,
  });

  // document/element scrolling
  window.scrollTo = vi.fn();
  window.HTMLElement.prototype.scrollIntoView = () => undefined;
  window.HTMLElement.prototype.scrollTo = () => undefined;

  // matchMedia
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });

  // IntersectionObserver
  class IntersectionObserverMock implements IntersectionObserver {
    root: Element | null = null;
    rootMargin: string = "";
    thresholds: ReadonlyArray<number> = [];
    observe = () => undefined;
    unobserve = () => undefined;
    disconnect = () => undefined;
    takeRecords = () => [];
  }
  Object.defineProperty(window, "IntersectionObserver", {
    writable: true,
    value: IntersectionObserverMock,
  });

  // SpeechRecognition
  class SpeechRecognitionMock {
    continuous = false;
    interimResults = false;
    lang = "en-AU";
    onresult: ((event: any) => void) | null = null;
    onerror: ((event: any) => void) | null = null;
    onend: (() => void) | null = null;
    start = vi.fn();
    stop = vi.fn();
  }
  Object.defineProperty(window, "SpeechRecognition", {
    writable: true,
    value: SpeechRecognitionMock,
  });
  Object.defineProperty(window, "webkitSpeechRecognition", {
    writable: true,
    value: SpeechRecognitionMock,
  });
}

// ─── ResizeObserver ────────────────────────────────────────
if (typeof global !== "undefined") {
  class ResizeObserverMock {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }
  Object.defineProperty(global, "ResizeObserver", {
    writable: true,
    value: ResizeObserverMock,
  });
}
