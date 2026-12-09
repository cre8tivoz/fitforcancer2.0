import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_SESSION_MS, STOP_GRACE_MS, UseSpeech, VOICE_INPUT_ENABLED } from '../hooks/useSpeech';

type Result = { isFinal: boolean; 0: { transcript: string } };

class FakeRecognition {
  static instances: FakeRecognition[] = [];
  continuous = false;
  interimResults = false;
  lang = '';
  onresult: ((event: { resultIndex: number; results: Result[] }) => void) | null = null;
  onerror: ((event: { error?: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  abort = vi.fn();
  constructor() {
    FakeRecognition.instances.push(this);
  }
  say(text: string, isFinal = true) {
    this.onresult?.({ resultIndex: 0, results: [{ isFinal, 0: { transcript: text } }] });
  }
}

const win = window as unknown as { SpeechRecognition: unknown };
const latest = () => FakeRecognition.instances[FakeRecognition.instances.length - 1];

describe('UseSpeech', () => {
  const original = win.SpeechRecognition;
  beforeEach(() => {
    FakeRecognition.instances = [];
    win.SpeechRecognition = FakeRecognition;
  });
  afterEach(() => {
    win.SpeechRecognition = original;
    vi.useRealTimers();
  });

  it('keeps listening across re-renders when the caller passes a new callback each render', () => {
    const { result, rerender } = renderHook(() => UseSpeech((text) => void text));
    act(() => result.current.toggleListening());
    rerender();
    rerender();
    expect(result.current.isListening).toBe(true);
    expect(FakeRecognition.instances).toHaveLength(1);
    expect(latest().stop).not.toHaveBeenCalled();
    expect(latest().abort).not.toHaveBeenCalled();
  });

  it('works a second time: each tap gets a fresh recogniser', () => {
    const onResult = vi.fn();
    const { result } = renderHook(() => UseSpeech(onResult));
    act(() => result.current.toggleListening());
    const first = latest();
    act(() => first.say('first go'));
    act(() => first.onend?.());
    expect(result.current.isListening).toBe(false);

    act(() => result.current.toggleListening());
    const second = latest();
    expect(second).not.toBe(first);
    expect(second.start).toHaveBeenCalledTimes(1);
    expect(result.current.isListening).toBe(true);
    act(() => second.say('second go'));
    expect(onResult).toHaveBeenNthCalledWith(1, 'first go');
    expect(onResult).toHaveBeenNthCalledWith(2, 'second go');
  });

  it('ignores anything a finished recogniser sends later', () => {
    const onResult = vi.fn();
    const { result } = renderHook(() => UseSpeech(onResult));
    act(() => result.current.toggleListening());
    const first = latest();
    act(() => first.onend?.());
    act(() => result.current.toggleListening());
    act(() => first.say('stale words'));
    expect(onResult).not.toHaveBeenCalled();
  });

  it('keeps words heard when the browser ends without a final result (Safari)', () => {
    const onResult = vi.fn();
    const { result } = renderHook(() => UseSpeech(onResult));
    act(() => result.current.toggleListening());
    act(() => latest().say('half a', false));
    act(() => latest().say('half a sentence', false));
    expect(result.current.interimTranscript).toBe('half a sentence');
    act(() => latest().onend?.());
    expect(result.current.interimTranscript).toBe('');
    expect(onResult).toHaveBeenCalledTimes(1);
    expect(onResult).toHaveBeenCalledWith('half a sentence');
  });

  it('keeps earlier half-heard words that did not change in this update', () => {
    const onResult = vi.fn();
    const { result } = renderHook(() => UseSpeech(onResult));
    act(() => result.current.toggleListening());
    const interim = (text: string): Result => ({ isFinal: false, 0: { transcript: text } });
    act(() => latest().onresult?.({ resultIndex: 0, results: [interim('hello'), interim('wor')] }));
    act(() => latest().onresult?.({ resultIndex: 1, results: [interim('hello'), interim('world')] }));
    expect(result.current.interimTranscript).toBe('hello world');
    act(() => latest().onend?.());
    expect(onResult).toHaveBeenCalledWith('hello world');
  });

  it('keeps half-heard words that arrive alongside final words', () => {
    const onResult = vi.fn();
    const { result } = renderHook(() => UseSpeech(onResult));
    act(() => result.current.toggleListening());
    act(() =>
      latest().onresult?.({
        resultIndex: 0,
        results: [
          { isFinal: true, 0: { transcript: 'hello' } },
          { isFinal: false, 0: { transcript: 'world' } },
        ],
      }),
    );
    expect(onResult).toHaveBeenLastCalledWith('hello');
    expect(result.current.interimTranscript).toBe('world');
    act(() => latest().onend?.());
    expect(onResult).toHaveBeenCalledTimes(2);
    expect(onResult).toHaveBeenLastCalledWith('world');
  });

  it('resets after a stop even if the browser never confirms it, and can start again', () => {
    vi.useFakeTimers();
    const onResult = vi.fn();
    const { result } = renderHook(() => UseSpeech(onResult));
    act(() => result.current.toggleListening());
    const first = latest();
    act(() => first.say('quiet browser', false));
    act(() => result.current.toggleListening());
    expect(first.stop).toHaveBeenCalled();
    expect(result.current.isListening).toBe(false);
    act(() => vi.advanceTimersByTime(STOP_GRACE_MS));
    expect(first.abort).toHaveBeenCalled();
    expect(onResult).toHaveBeenCalledWith('quiet browser');

    act(() => result.current.toggleListening());
    expect(latest()).not.toBe(first);
    expect(result.current.isListening).toBe(true);
  });

  it('keeps words still being heard when the mic is tapped again straight after Stop', () => {
    const onResult = vi.fn();
    const { result } = renderHook(() => UseSpeech(onResult));
    act(() => result.current.toggleListening());
    const first = latest();
    act(() => first.say('almost done', false));
    act(() => result.current.toggleListening()); // Stop
    act(() => result.current.toggleListening()); // Start again before the browser confirms
    expect(onResult).toHaveBeenCalledWith('almost done');
    expect(FakeRecognition.instances).toHaveLength(2);
    expect(result.current.isListening).toBe(true);
  });

  it('stops a session that never ends on its own', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => UseSpeech(() => {}));
    act(() => result.current.toggleListening());
    const recogniser = latest();
    act(() => vi.advanceTimersByTime(MAX_SESSION_MS));
    expect(recogniser.abort).toHaveBeenCalled();
    expect(result.current.isListening).toBe(false);
  });

  it('sends the transcript to the latest callback', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { result, rerender } = renderHook(({ cb }) => UseSpeech(cb), { initialProps: { cb: first } });
    act(() => result.current.toggleListening());
    rerender({ cb: second });
    act(() => latest().say('hello there'));
    expect(second).toHaveBeenCalledWith('hello there');
    expect(first).not.toHaveBeenCalled();
  });

  it('reports a blocked microphone in plain words and stops listening', () => {
    const { result } = renderHook(() => UseSpeech(() => {}));
    act(() => result.current.toggleListening());
    act(() => latest().onerror?.({ error: 'not-allowed' }));
    expect(result.current.isListening).toBe(false);
    expect(result.current.error).toMatch(/microphone/i);
  });

  it('points iPhone and iPad users to Dictation when the speech service is off', () => {
    const { result } = renderHook(() => UseSpeech(() => {}));
    act(() => result.current.toggleListening());
    act(() => latest().onerror?.({ error: 'service-not-allowed' }));
    expect(result.current.error).toMatch(/dictation/i);
  });

  it('ignores a late result after dictation is cancelled, then works again on the next start', () => {
    const onResult = vi.fn();
    const { result } = renderHook(() => UseSpeech(onResult));
    act(() => result.current.toggleListening());
    const first = latest();
    act(() => first.say('pending', false));
    act(() => result.current.cancelListening());
    expect(first.abort).toHaveBeenCalled();
    act(() => first.say('late words'));
    act(() => first.onend?.());
    expect(onResult).not.toHaveBeenCalled();
    expect(result.current.isListening).toBe(false);

    act(() => result.current.toggleListening());
    act(() => latest().say('new words'));
    expect(onResult).toHaveBeenCalledWith('new words');
  });

  it('recovers if start() throws', () => {
    const { result } = renderHook(() => UseSpeech(() => {}));
    win.SpeechRecognition = class extends FakeRecognition {
      start = vi.fn(() => {
        throw new Error('InvalidStateError');
      });
    };
    act(() => result.current.toggleListening());
    expect(result.current.isListening).toBe(false);
  });
});

describe('deployment headers', () => {
  it('only lets this site use the microphone while voice input is switched on', async () => {
    const { readFileSync } = await import('node:fs');
    const config = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
      headers: { headers: { key: string; value: string }[] }[];
    };
    const policy = config.headers
      .flatMap((entry) => entry.headers)
      .find((header) => header.key === 'Permissions-Policy')?.value;
    expect(policy).toContain(VOICE_INPUT_ENABLED ? 'microphone=(self)' : 'microphone=()');
    expect(policy).toContain('camera=()');
  });

  it('hides the ATHENA microphone button while voice input is switched off', async () => {
    const { readFileSync } = await import('node:fs');
    const page = readFileSync('components/AthenaAssistantPage.tsx', 'utf8');
    expect(page).toContain('{VOICE_INPUT_ENABLED && speech.isSupported && (');
  });
});
