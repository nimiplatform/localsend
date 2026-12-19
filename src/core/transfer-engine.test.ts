import { describe, expect, it } from 'vitest';
import { createInitialLocalSendState } from './seed';
import {
  acceptIncomingOffer,
  advanceTransferChunk,
  buildPairingUri,
  cancelTransferRecord,
  createOutboundTransfer,
  createStagedTextDrop,
  declineIncomingOffer,
  exportLocalSendBundle,
  mergeImportedBundle,
  parseLocalSendBundle,
  queueAiOrganizedBundle,
  shouldAutoAcceptOffer,
} from './transfer-engine';

describe('LocalSend transfer queue state machine & pairing bundle', () => {
  it('serializes pairing URI without leaking the raw 6-digit PIN', () => {
    const state = createInitialLocalSendState();
    const uri = buildPairingUri(state.identity);
    expect(uri).toContain('localsend://pair?');
    expect(uri).toContain('alias=Emerald+Penguin');
    expect(uri).toContain('port=53317');
    expect(uri).not.toContain(state.identity.pin);
  });

  it('stages text/link drops with verified Web Crypto SHA-256 digests', async () => {
    const linkDrop = await createStagedTextDrop('https://localsend.org/protocol');
    expect(linkDrop.kind).toBe('link');
    expect(linkDrop.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(linkDrop.checksumStatus).toBe('verified');

    const noteDrop = await createStagedTextDrop('Meet at studio B', 'Studio Note.txt');
    expect(noteDrop.kind).toBe('text');
    expect(noteDrop.name).toBe('studio-note.txt');
  });

  it('transitions outbound transfers queued -> transferring -> completed and supports cancellation', async () => {
    const state = createInitialLocalSendState();
    const item = await createStagedTextDrop('Transfer payload bytes for chunk simulation');
    const tx0 = createOutboundTransfer({
      peer: state.peers[0]!,
      items: [{ ...item, sizeBytes: 1_000_000 }],
      note: 'Chunk test',
    });
    expect(tx0.status).toBe('queued');
    expect(tx0.progress).toBe(0);

    const tx1 = advanceTransferChunk(tx0, { chunkRatio: 0.4 });
    expect(tx1.status).toBe('transferring');
    expect(tx1.progress).toBe(40);
    expect(tx1.transferredBytes).toBe(400_000);

    const tx2 = advanceTransferChunk(tx1, { chunkRatio: 0.4 });
    expect(tx2.status).toBe('transferring');
    expect(tx2.progress).toBe(80);

    const tx3 = advanceTransferChunk(tx2, { chunkRatio: 0.4 });
    expect(tx3.status).toBe('completed');
    expect(tx3.progress).toBe(100);
    expect(tx3.etaSeconds).toBe(0);
    expect(tx3.completedAt).toBeTruthy();

    const cancelled = cancelTransferRecord(tx1);
    expect(cancelled.status).toBe('cancelled');
    expect(advanceTransferChunk(cancelled)).toEqual(cancelled);
  });

  it('enforces Quick Save policy and 6-digit PIN gate on incoming offers', () => {
    const state = createInitialLocalSendState();
    const favOffer = state.incomingOffers[0]!; // Cobalt Otter (favorite, no PIN)
    const pinOffer = state.incomingOffers[1]!; // Jade Heron (non-favorite, requires PIN)

    expect(shouldAutoAcceptOffer(state.identity, favOffer)).toBe(true);
    expect(shouldAutoAcceptOffer(state.identity, pinOffer)).toBe(false);

    const rejectedBadPin = acceptIncomingOffer(state, pinOffer.id, '111111');
    expect(rejectedBadPin.ok).toBe(false);

    const acceptedGoodPin = acceptIncomingOffer(state, pinOffer.id, state.identity.pin);
    expect(acceptedGoodPin.ok).toBe(true);
    if (acceptedGoodPin.ok) {
      expect(acceptedGoodPin.state.transfers.length).toBe(state.transfers.length + 1);
      expect(acceptedGoodPin.transfer.direction).toBe('receive');
      expect(acceptedGoodPin.transfer.pinProtected).toBe(true);
    }

    const declined = declineIncomingOffer(state, favOffer.id);
    expect(declined.incomingOffers.find((o) => o.id === favOffer.id)?.status).toBe('declined');
  });

  it('exports and imports .localsend.json manifests fail-closed without raw PINs', () => {
    const state = createInitialLocalSendState();
    const exported = exportLocalSendBundle(state);
    const json = JSON.stringify(exported);

    expect(exported.schema).toBe('localsend.nimi.bundle.v1');
    expect('pin' in exported.device).toBe(false);
    expect(json).not.toContain(state.identity.pin);

    const parsed = parseLocalSendBundle(json);
    expect(parsed.ok).toBe(true);

    expect(parseLocalSendBundle('{broken').ok).toBe(false);
    expect(parseLocalSendBundle('{"schema":"other"}').ok).toBe(false);

    if (parsed.ok) {
      const importedWithExtra = {
        ...parsed.bundle,
        peers: [
          ...parsed.bundle.peers,
          {
            ...state.peers[0]!,
            id: 'peer-extra-studio',
            alias: 'Breezy Lynx',
            deviceModel: 'Workshop Linux PC',
          },
        ],
      };
      const merged = mergeImportedBundle(state, importedWithExtra);
      expect(merged.peers.length).toBe(state.peers.length + 1);
      expect(merged.transfers.length).toBe(state.transfers.length);
    }
  });

  it('queues AI-organized transfer bundles with SHA-256 digests and routes to target peer', async () => {
    const state = createInitialLocalSendState();
    const { state: nextState, transfer } = await queueAiOrganizedBundle(state, {
      bundleTitle: 'Archive Snapshot Pack',
      recommendedPeerId: 'peer-nas-archive',
      recommendedPeerLabel: 'NAS Archive',
      routingReason: 'High-capacity LAN archive server with 1ms latency.',
      pinRecommended: true,
      receiptNote: 'Archived verified Q2 assets with normalized filenames.',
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
    });

    expect(nextState.selectedPeerId).toBe('peer-nas-archive');
    expect(nextState.transfers.length).toBe(state.transfers.length + 1);
    expect(transfer.source).toBe('ai-bundle');
    expect(transfer.pinProtected).toBe(true);
    expect(transfer.items.length).toBe(3); // 2 files + generated receipt file
    for (const item of transfer.items) {
      expect(item.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });
});
