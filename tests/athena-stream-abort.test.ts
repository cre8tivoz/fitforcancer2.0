import { afterEach, describe, expect, it, vi } from 'vitest';
import { getGeminiStreamingResponsePayload, isAthenaStreamAbort } from '../services/geminiService';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('getGeminiStreamingResponsePayload cancellation', () => {
  it('passes the AbortSignal to fetch and stops emitting text the moment it aborts', async () => {
    const encoder = new TextEncoder();
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({ start(next) { controller = next; } });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const abort = new AbortController();
    const onText = vi.fn();
    const pending = getGeminiStreamingResponsePayload(
      [{ role: 'user', content: 'Something to eat' }],
      { fatigueScore: 7, fatigueZone: '🔴 Red', isMyelomaPatient: false },
      onText,
      abort.signal,
    );

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0][1].signal).toBe(abort.signal);

    controller.enqueue(encoder.encode('event: delta\ndata: {"text":"For a 7"}\n\n'));
    await vi.waitFor(() => expect(onText).toHaveBeenCalledWith('For a 7'));

    abort.abort();
    // A late chunk and a terminal done must not reach the caller.
    try {
      controller.enqueue(encoder.encode('event: delta\ndata: {"text":" stale text"}\n\n'));
      controller.enqueue(encoder.encode('event: done\ndata: {"recommendations":[{"kind":"recipe","id":"10"}]}\n\n'));
    } catch {
      // The reader may already be cancelled.
    }

    const error = await pending.catch((caught) => caught);
    expect(isAthenaStreamAbort(error)).toBe(true);
    expect(onText).toHaveBeenCalledTimes(1);
    // An intentional abort is not logged as a connection error.
    expect(errorLog).not.toHaveBeenCalled();
  });

  it('rejects immediately without a network call when already aborted', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const abort = new AbortController();
    abort.abort();
    const error = await getGeminiStreamingResponsePayload(
      [{ role: 'user', content: 'Hi' }],
      undefined,
      () => undefined,
      abort.signal,
    ).catch((caught) => caught);
    expect(isAthenaStreamAbort(error)).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
