import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UseSpeech } from '../hooks/useSpeech';

type Listener = (() => void) | null;

class FakeRecognition {
  static instances: FakeRecognition[] = [];
  continuous = false;
  interimResults = false;
  lang = '';
  onresult: ((event: unknown) => void) | null = null;
  onerror: ((event: { error?: string }) => void) | null = null;
  onend: Listener = null;
  start = vi.fn();
  stop = vi.fn(() => this.onend?.());
  abort = vi.fn(() => this.onend?.());
  constructor() {
    FakeRecognition.instances.push(this);
  }
}

const install = () => {
  FakeRecognition.instances = [];
  (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = FakeRecognition;
};

describe('UseSpeech', () => {
  const original = window.SpeechRecognition;
  afterEach(() => {
    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = original;
  });

  it('keeps listening across re-renders when the caller passes a new callback each render', () => {
    install();
    const { result, rerender } = renderHook(() => UseSpeech((text) => void text));
    act(() => result.current.toggleListening());
    rerender();
    rerender();

    expect(result.current.isListening).toBe(true);
    expect(FakeRecognition.instances).toHaveLength(1);
    expect(FakeRecognition.instances[0].start).toHaveBeenCalledTimes(1);
    expect(FakeRecognition.instances[0].stop).not.toHaveBeenCalled();
  });

  it('sends the transcript to the latest callback', () => {
    install();
    const first = vi.fn();
    const second = vi.fn();
    const { result, rerender } = renderHook(({ cb }) => UseSpeech(cb), { initialProps: { cb: first } });
    act(() => result.current.toggleListening());
    rerender({ cb: second });
    act(() => {
      FakeRecognition.instances[0].onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'hello there' } }] });
    });
    expect(second).toHaveBeenCalledWith('hello there');
    expect(first).not.toHaveBeenCalled();
  });

  it('reports a blocked microphone in plain words and stops listening', () => {
    install();
    const { result } = renderHook(() => UseSpeech(() => {}));
    act(() => result.current.toggleListening());
    act(() => {
      FakeRecognition.instances[0].onerror?.({ error: 'not-allowed' });
    });
    expect(result.current.isListening).toBe(false);
    expect(result.current.error).toMatch(/microphone/i);
  });

  it('points iPhone and iPad users to Dictation when the speech service is off', () => {
    install();
    const { result } = renderHook(() => UseSpeech(() => {}));
    act(() => result.current.toggleListening());
    act(() => {
      FakeRecognition.instances[0].onerror?.({ error: 'service-not-allowed' });
    });
    expect(result.current.error).toMatch(/dictation/i);
  });

  it('ignores a late result after dictation is cancelled, then works again on the next start', () => {
    install();
    const onResult = vi.fn();
    const { result } = renderHook(() => UseSpeech(onResult));
    act(() => result.current.toggleListening());
    act(() => result.current.cancelListening());
    const recogniser = FakeRecognition.instances[0];
    expect(recogniser.abort).toHaveBeenCalled();
    act(() => {
      recogniser.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'late words' } }] });
    });
    expect(onResult).not.toHaveBeenCalled();
    expect(result.current.isListening).toBe(false);

    act(() => result.current.toggleListening());
    act(() => {
      recogniser.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'new words' } }] });
    });
    expect(onResult).toHaveBeenCalledWith('new words');
  });

  it('recovers if start() throws because a session is already running', () => {
    install();
    const { result } = renderHook(() => UseSpeech(() => {}));
    FakeRecognition.instances[0].start.mockImplementationOnce(() => {
      throw new Error('InvalidStateError');
    });
    act(() => result.current.toggleListening());
    expect(result.current.isListening).toBe(false);
  });
});

describe('deployment headers', () => {
  it('lets this site use the microphone for voice input', async () => {
    const { readFileSync } = await import('node:fs');
    const config = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
      headers: { headers: { key: string; value: string }[] }[];
    };
    const policy = config.headers
      .flatMap((entry) => entry.headers)
      .find((header) => header.key === 'Permissions-Policy')?.value;
    expect(policy).toContain('microphone=(self)');
    expect(policy).toContain('camera=()');
  });
});
