import { describe, expect, it, vi } from 'vitest';
import type { NimiLocalAppTextTurnEvent } from '@nimiplatform/sdk/app';
import { DEFAULT_PEERS } from '@/core/seed';
import {
  parseTransferOrganizerResponse,
  runTransferOrganizer,
  TRANSFER_ORGANIZER_MAX_TOKENS,
  TRANSFER_ORGANIZER_SLOT_ID,
} from './organizer';
import {
  NIMI_CONNECTION_REQUIRED_REASON_CODE,
  type RequireRuntimeFn,
} from './runtime';

function makeMockStream(events: readonly NimiLocalAppTextTurnEvent[]) {
  const cancel = vi.fn(async () => undefined);
  const iterable: AsyncIterable<NimiLocalAppTextTurnEvent> & {
    cancel: () => Promise<void>;
  } = {
    cancel,
    async *[Symbol.asyncIterator]() {
      for (const evt of events) {
        yield evt;
      }
    },
  };
  return iterable;
}

describe('AI Transfer Organizer parsing & Nimi runtime gating', () => {
  it('parses fenced JSON cleanly and maps to an existing LAN peer', () => {
    const raw = [
      '```json',
      JSON.stringify({
        bundleTitle: 'NAS Backup Drop',
        recommendedPeerId: 'peer-nas-archive',
        recommendedPeerLabel: 'NAS Archive',
        routingReason: 'Lowest 1ms LAN latency for archive storage.',
        pinRecommended: true,
        receiptNote: 'Backed up media and PDFs cleanly.',
        files: [
          {
            originalName: 'IMG_9042 Final (1).HEIC',
            normalizedName: '2026-04-12-studio-photo.heic',
            category: 'media',
          },
        ],
      }),
      '```',
    ].join('\n');

    const plan = parseTransferOrganizerResponse(raw, DEFAULT_PEERS);
    expect(plan).not.toBeNull();
    expect(plan?.recommendedPeerId).toBe('peer-nas-archive');
    expect(plan?.files[0]?.normalizedName).toBe('2026-04-12-studio-photo.heic');
    expect(plan?.pinRecommended).toBe(true);
  });

  it('rejects malformed or non-JSON responses instead of faking success', () => {
    expect(parseTransferOrganizerResponse('', DEFAULT_PEERS)).toBeNull();
    expect(
      parseTransferOrganizerResponse('Sure, just send them to your NAS!', DEFAULT_PEERS),
    ).toBeNull();
    expect(
      parseTransferOrganizerResponse('{"bundleTitle":"Missing Files"}', DEFAULT_PEERS),
    ).toBeNull();
  });

  it('gates with requireNimiRuntime (omitting action) and passes maxTokens: 2048', async () => {
    const streamTurn = vi.fn(async () =>
      makeMockStream([
        {
          type: 'delta',
          sequence: '1',
          traceId: 't-1',
          itemIndex: 0,
          text: JSON.stringify({
            bundleTitle: 'Studio Review Pack',
            recommendedPeerId: 'peer-macbook-studio',
            recommendedPeerLabel: 'MacBook Studio',
            routingReason: 'Direct 2ms workstation target.',
            pinRecommended: false,
            receiptNote: 'Ready for review on MacBook Studio.',
            files: [
              {
                originalName: 'Draft Deck v3.pdf',
                normalizedName: 'draft-deck-v3.pdf',
                category: 'docs',
              },
            ],
          }),
        },
        {
          type: 'completed',
          sequence: '2',
          traceId: 't-1',
          finishReason: 'stop',
        },
      ]),
    );

    const requireRuntimeFn = vi.fn(async () => ({
      ok: true as const,
      scope: {
        signal: new AbortController().signal,
        viewKey: 'v1',
        features: { modelSettings: true, localAgents: false, agentManagement: false },
        client: {
          ai: {
            text: { streamTurn },
          },
        },
      },
    })) as unknown as RequireRuntimeFn;

    const outcome = await runTransferOrganizer({
      prompt: 'Clean up Draft Deck v3.pdf for MacBook Studio',
      peers: DEFAULT_PEERS,
      stagedItems: [],
      requireRuntimeFn,
    });

    expect(requireRuntimeFn).toHaveBeenCalledWith({
      feature: 'AI Transfer Organizer',
      slotId: TRANSFER_ORGANIZER_SLOT_ID,
    });
    const callArg = (requireRuntimeFn as ReturnType<typeof vi.fn>).mock.calls[0]?.[0];
    expect(callArg).not.toHaveProperty('action');

    expect(streamTurn).toHaveBeenCalledWith(
      expect.objectContaining({
        selection: { slotId: TRANSFER_ORGANIZER_SLOT_ID },
        maxTokens: TRANSFER_ORGANIZER_MAX_TOKENS,
      }),
    );
    expect(outcome.status).toBe('completed');
    if (outcome.status === 'completed') {
      expect(outcome.plan.recommendedPeerId).toBe('peer-macbook-studio');
      expect(outcome.plan.files[0]?.normalizedName).toBe('draft-deck-v3.pdf');
    }
  });

  it('returns connection-required quietly when Nimi Runtime is disconnected', async () => {
    const requireRuntimeFn: RequireRuntimeFn = vi.fn(async () => ({
      ok: false as const,
      reason: 'disconnected' as const,
      reasonCode: NIMI_CONNECTION_REQUIRED_REASON_CODE,
      prompted: true,
      slotId: TRANSFER_ORGANIZER_SLOT_ID,
    }));

    const outcome = await runTransferOrganizer({
      prompt: 'Organize my drops',
      peers: DEFAULT_PEERS,
      stagedItems: [],
      requireRuntimeFn,
    });

    expect(outcome.status).toBe('connection-required');
  });

  it('returns failed on stream failure events without faking output', async () => {
    const streamTurn = vi.fn(async () =>
      makeMockStream([
        {
          type: 'failed',
          sequence: '1',
          traceId: 't-err',
          reasonCode: 'MODEL_OVERLOADED',
          actionHint: 'Retry shortly',
        },
      ]),
    );

    const requireRuntimeFn = vi.fn(async () => ({
      ok: true as const,
      scope: {
        signal: new AbortController().signal,
        viewKey: 'v1',
        features: { modelSettings: true, localAgents: false, agentManagement: false },
        client: { ai: { text: { streamTurn } } },
      },
    })) as unknown as RequireRuntimeFn;

    const outcome = await runTransferOrganizer({
      prompt: 'Organize my drops',
      peers: DEFAULT_PEERS,
      stagedItems: [],
      requireRuntimeFn,
    });

    expect(outcome.status).toBe('failed');
    if (outcome.status === 'failed') {
      expect(outcome.message).toContain('MODEL_OVERLOADED');
    }
  });
});
