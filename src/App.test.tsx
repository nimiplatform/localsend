import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NimiLocalAppTextTurnEvent } from '@nimiplatform/sdk/app';
import { LOCALSEND_STORAGE_KEY } from '@/core/storage';
import type { RequireRuntimeFn } from '@/nimi/runtime';
import { App } from './App';

function makeAiRuntimeMock(responseText: string): RequireRuntimeFn {
  const streamTurn = vi.fn(async () => ({
    cancel: vi.fn(async () => undefined),
    async *[Symbol.asyncIterator](): AsyncGenerator<NimiLocalAppTextTurnEvent> {
      yield {
        type: 'delta',
        sequence: '1',
        traceId: 'trace-app-1',
        itemIndex: 0,
        text: responseText,
      };
      yield {
        type: 'completed',
        sequence: '2',
        traceId: 'trace-app-1',
        finishReason: 'stop',
      };
    },
  }));

  return vi.fn(async () => ({
    ok: true as const,
    scope: {
      signal: new AbortController().signal,
      viewKey: 'view-1',
      features: { modelSettings: true, localAgents: false, agentManagement: false },
      client: {
        ai: {
          text: { streamTurn },
        },
      },
    },
  })) as unknown as RequireRuntimeFn;
}

describe('LocalSend App Studio integration', () => {
  beforeEach(() => {
    window.localStorage.removeItem(LOCALSEND_STORAGE_KEY);
  });

  it('renders local-first offline studio with radar, zero forced runtime prompt on boot, and zero permanent model pills', () => {
    const requireSpy = vi.fn() as unknown as RequireRuntimeFn;
    render(<App requireRuntimeFn={requireSpy} />);

    expect(screen.getByTestId('ls-nav-send')).toBeInTheDocument();
    expect(screen.getByTestId('ls-nav-receive')).toBeInTheDocument();
    expect(screen.getByTestId('ls-radar-svg')).toBeInTheDocument();
    expect(screen.getByTestId('ls-transfer-count')).toHaveTextContent('2');
    expect(screen.getByTestId('ls-open-ai-btn')).toBeInTheDocument();
    expect(screen.queryByTestId('ls-ai-drawer')).not.toBeInTheDocument();
    expect(document.querySelector('nimi-model-pill')).toBeNull();
    expect(requireSpy).not.toHaveBeenCalled();
  });

  it('selects peers on the radar, stages a SHA-256 Quick Text Drop, and sends it to the queue', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Click NAS Archive on the interactive radar
    await user.click(screen.getByTestId('ls-radar-peer-peer-nas-archive'));
    expect(screen.getByText(/Target: NAS Archive/i)).toBeInTheDocument();

    // Stage a Quick Text Drop (computes real Web Crypto SHA-256)
    await user.type(
      screen.getByLabelText('Quick text or link drop content'),
      'https://192.168.1.100:53317/archive-drop',
    );
    await user.click(screen.getByRole('button', { name: 'Stage Drop' }));

    await waitFor(() => {
      expect(screen.getByText('shared-link.url.txt')).toBeInTheDocument();
      expect(screen.getByTitle(/^SHA-256: [0-9a-f]{64}$/)).toBeInTheDocument();
    });

    // Send to NAS Archive -> increments transfer count from 2 to 3
    await user.click(screen.getByRole('button', { name: /Send to NAS Archive/i }));
    expect(screen.getByTestId('ls-transfer-count')).toHaveTextContent('3');
  });

  it('switches to Receive tab, displays pairing QR, and enforces 6-digit PIN on incoming drops', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByTestId('ls-nav-receive'));
    expect(screen.getByTestId('ls-pairing-qr-svg')).toBeInTheDocument();

    // Living Room Tablet offer requires PIN (482910)
    const acceptButtons = screen.getAllByRole('button', { name: /Accept Drop/i });
    await user.click(acceptButtons[1]!);
    expect(screen.getByText(/Invalid 6-digit PIN/i)).toBeInTheDocument();

    await user.type(
      screen.getByLabelText(/Enter 6-digit PIN for Living Room Tablet/i),
      '482910',
    );
    await user.click(acceptButtons[1]!);
    expect(screen.getByTestId('ls-transfer-count')).toHaveTextContent('3');
  });

  it('runs AI Transfer Organizer drawer end-to-end and queues the organized bundle', async () => {
    const user = userEvent.setup();
    const mockRuntime = makeAiRuntimeMock(
      JSON.stringify({
        bundleTitle: 'Q2 Archival Drop',
        recommendedPeerId: 'peer-nas-archive',
        recommendedPeerLabel: 'NAS Archive',
        routingReason: 'Dedicated LAN archive server with 1ms latency.',
        pinRecommended: true,
        receiptNote: 'Normalized assets ready for verified archival.',
        files: [
          {
            originalName: 'IMG_9042 Final (1).HEIC',
            normalizedName: 'img-9042-final.heic',
            category: 'media',
          },
          {
            originalName: 'Client Contract Draft v3 FINAL.pdf',
            normalizedName: 'client-contract-v3.pdf',
            category: 'docs',
          },
        ],
      }),
    );

    render(<App requireRuntimeFn={mockRuntime} />);

    await user.click(screen.getByTestId('ls-open-ai-btn'));
    expect(screen.getByTestId('ls-ai-drawer')).toBeInTheDocument();
    expect(
      document.querySelector('nimi-model-pill[slot-id="transfer_organizer"]'),
    ).not.toBeNull();

    await user.click(screen.getByTestId('ls-ai-sample-btn'));
    expect(
      (screen.getByTestId('ls-ai-input') as HTMLTextAreaElement).value,
    ).toContain('NAS Archive');

    await user.click(screen.getByTestId('ls-ai-generate-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('ls-ai-save-btn')).toBeInTheDocument();
    });
    expect(screen.getByText('client-contract-v3.pdf')).toBeInTheDocument();

    await user.click(screen.getByTestId('ls-ai-save-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('ls-transfer-count')).toHaveTextContent('3');
    });
  });

  it('shows ls-ai-error cleanly when model returns non-JSON garbage', async () => {
    const user = userEvent.setup();
    const badRuntime = makeAiRuntimeMock('Not valid structured JSON at all');

    render(<App requireRuntimeFn={badRuntime} />);
    await user.click(screen.getByTestId('ls-open-ai-btn'));
    await user.click(screen.getByTestId('ls-ai-sample-btn'));
    await user.click(screen.getByTestId('ls-ai-generate-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('ls-ai-error')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('ls-ai-save-btn')).not.toBeInTheDocument();
  });
});
