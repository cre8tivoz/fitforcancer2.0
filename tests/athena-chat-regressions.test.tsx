import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';

const renderAthena = () =>
  render(
    <MemoryRouter initialEntries={['/assistant']}>
      <App />
    </MemoryRouter>,
  );

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ATHENA chat regressions', () => {
  it('lets a person talk straight away without a fatigue score', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ text: 'I am listening.' }),
    });
    vi.stubGlobal('fetch', fetchMock);
    renderAthena();

    const composer = screen.getByRole('textbox', { name: /message athena/i });
    expect(composer).toBeVisible();
    expect(composer).toBeEnabled();
    expect(composer).toHaveAttribute('placeholder', 'Ask for food or movement, or just talk…');

    await user.type(composer, 'Today has been frustrating{Enter}');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.context.fatigueScore).toBeNull();
    expect(await screen.findByText('I am listening.')).toBeInTheDocument();
    // Chatting never writes a check-in.
    expect(window.localStorage.getItem('energy_history')).toBeNull();
  });

  it('uses a definite scrollable transcript viewport inside the full-height shell', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ text: 'Hello.' }) }));
    renderAthena();
    await user.type(screen.getByRole('textbox', { name: /message athena/i }), 'Hi{Enter}');
    await screen.findByText('Hello.');

    const log = screen.getByRole('log', { name: /ATHENA conversation/i });
    expect(log).toHaveClass('overflow-y-auto');
    expect(log.closest('.h-\\[100dvh\\]')).not.toBeNull();
  });

  it('renders streamed response text incrementally and keeps the transcript download in the logo menu', async () => {
    const user = userEvent.setup();
    const encoder = new TextEncoder();
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({
      start(nextController) {
        controller = nextController;
      },
    });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(stream, {
        status: 200,
        headers: { 'content-type': 'text/event-stream; charset=utf-8' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderAthena();
    const composer = screen.getByRole('textbox', { name: /message athena/i });
    await user.type(composer, 'How should I approach today?');
    await user.click(screen.getByRole('button', { name: /send message to ATHENA/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    controller.enqueue(encoder.encode('event: delta\ndata: {"text":"Start gently"}\n\n'));
    expect(await screen.findByText('Start gently')).toBeInTheDocument();

    controller.enqueue(encoder.encode('event: delta\ndata: {"text":" and see how you feel."}\n\n'));
    controller.enqueue(encoder.encode('event: done\ndata: {"recommendations":[]}\n\n'));
    controller.close();

    expect(await screen.findByText('Start gently and see how you feel.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /open fit for cancer menu/i }));
    expect(screen.getByRole('menuitem', { name: /download chat transcript/i })).toBeEnabled();
    expect(screen.getByRole('menuitem', { name: /carer summary pdf/i })).toBeInTheDocument();
  });
});
