import type {
  IncomingOffer,
  LocalDeviceIdentity,
  LocalSendState,
  PeerDevice,
  TransferRecord,
} from './types';

export const DEFAULT_LOCAL_IDENTITY: LocalDeviceIdentity = {
  alias: 'Emerald Penguin',
  deviceModel: 'LocalSend Web Studio',
  deviceType: 'desktop',
  ip: '192.168.1.42',
  port: 53317,
  multicastGroup: '224.0.0.167',
  protocolVersion: '2.2',
  fingerprint:
    'a4f291c83e7b0d54c8291ab3f60d7e42b9510c3e7d8a6412ef34c910a8b7d652',
  pin: '482910',
  pinRequired: false,
  quickSave: 'favorites',
  saveFolderLabel: '~/Downloads/LocalSend',
};

export const DEFAULT_PEERS: readonly PeerDevice[] = [
  {
    id: 'peer-macbook-studio',
    alias: 'Amber Alpaca',
    deviceModel: 'MacBook Studio',
    deviceType: 'desktop',
    ip: '192.168.1.18',
    port: 53317,
    protocol: 'https',
    fingerprint:
      '7c31e8a290b4f51d62a93c47e185b0f4d29a7c63e8041b5f9d3a2c87e6401f29',
    online: true,
    favorite: true,
    latencyMs: 2,
    angleDeg: -42,
    radiusRatio: 0.62,
    lastSeenAt: '2026-04-12T09:42:00.000Z',
  },
  {
    id: 'peer-pixel-9-pro',
    alias: 'Cobalt Otter',
    deviceModel: 'Pixel 9 Pro',
    deviceType: 'mobile',
    ip: '192.168.1.27',
    port: 53317,
    protocol: 'https',
    fingerprint:
      '5e90b4d12f8c73a61e4b90d3f72a8c51b64e3d90f12a7c84e5b93d10a6f28c47',
    online: true,
    favorite: true,
    latencyMs: 4,
    angleDeg: 34,
    radiusRatio: 0.56,
    lastSeenAt: '2026-04-12T09:43:10.000Z',
  },
  {
    id: 'peer-living-room-tablet',
    alias: 'Jade Heron',
    deviceModel: 'Living Room Tablet',
    deviceType: 'tablet',
    ip: '192.168.1.33',
    port: 53317,
    protocol: 'https',
    fingerprint:
      '9b24c7e051d8a3f64c2e90b5d17a83f4e60c2b91d48a7f35c0e91b64a2d87f13',
    online: true,
    favorite: false,
    latencyMs: 6,
    angleDeg: 146,
    radiusRatio: 0.72,
    lastSeenAt: '2026-04-12T09:38:20.000Z',
  },
  {
    id: 'peer-nas-archive',
    alias: 'Silver Badger',
    deviceModel: 'NAS Archive',
    deviceType: 'server',
    ip: '192.168.1.100',
    port: 53317,
    protocol: 'https',
    fingerprint:
      '3d81f6a40c9e2b75a14d8c30f9e26b74c51a8d03e7f429b6a80c5d19e3f72a84',
    online: true,
    favorite: true,
    latencyMs: 1,
    angleDeg: -140,
    radiusRatio: 0.78,
    lastSeenAt: '2026-04-12T09:44:00.000Z',
  },
];

export const DEFAULT_TRANSFERS: readonly TransferRecord[] = [
  {
    id: 'tx-seed-1',
    direction: 'send',
    peerId: 'peer-macbook-studio',
    peerAlias: 'Amber Alpaca',
    peerModel: 'MacBook Studio',
    items: [
      {
        id: 'item-seed-1',
        name: 'q2-architecture-deck.pdf',
        kind: 'file',
        mimeType: 'application/pdf',
        sizeBytes: 4_820_992,
        sha256:
          '2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae',
        checksumStatus: 'verified',
        addedAt: '2026-04-12T09:12:00.000Z',
      },
    ],
    totalBytes: 4_820_992,
    transferredBytes: 4_820_992,
    progress: 100,
    speedMbps: 94.6,
    etaSeconds: 0,
    status: 'completed',
    pinProtected: false,
    note: 'Reviewed LAN architecture slides for Monday sync',
    source: 'manual',
    createdAt: '2026-04-12T09:12:00.000Z',
    completedAt: '2026-04-12T09:12:04.000Z',
  },
  {
    id: 'tx-seed-2',
    direction: 'receive',
    peerId: 'peer-pixel-9-pro',
    peerAlias: 'Cobalt Otter',
    peerModel: 'Pixel 9 Pro',
    items: [
      {
        id: 'item-seed-2',
        name: 'studio-whiteboard-2026-04-12.jpg',
        kind: 'file',
        mimeType: 'image/jpeg',
        sizeBytes: 2_394_112,
        sha256:
          '4e07408562bedb8b60ce05c1decfe3ad16b72230967de01f640b7e4729b49fce',
        checksumStatus: 'verified',
        addedAt: '2026-04-12T09:28:00.000Z',
      },
    ],
    totalBytes: 2_394_112,
    transferredBytes: 2_394_112,
    progress: 100,
    speedMbps: 68.4,
    etaSeconds: 0,
    status: 'completed',
    pinProtected: false,
    note: 'Auto-saved from Favorite device (Cobalt Otter)',
    source: 'incoming',
    createdAt: '2026-04-12T09:28:00.000Z',
    completedAt: '2026-04-12T09:28:03.000Z',
  },
];

export const DEFAULT_INCOMING_OFFERS: readonly IncomingOffer[] = [
  {
    id: 'offer-seed-1',
    fromPeerId: 'peer-pixel-9-pro',
    fromAlias: 'Cobalt Otter',
    fromModel: 'Pixel 9 Pro',
    fromDeviceType: 'mobile',
    fromIp: '192.168.1.27',
    fromFingerprint:
      '5e90b4d12f8c73a61e4b90d3f72a8c51b64e3d90f12a7c84e5b93d10a6f28c47',
    isFavorite: true,
    items: [
      {
        id: 'offer-item-1',
        name: 'field-recording-take04.wav',
        kind: 'file',
        mimeType: 'audio/wav',
        sizeBytes: 12_582_912,
        sha256:
          '6b86b273ff34fce19d6b804eff5a3f5747ada4eaa22f1d49c01e52ddb7875b4b',
        checksumStatus: 'verified',
        addedAt: '2026-04-12T09:41:00.000Z',
      },
      {
        id: 'offer-item-2',
        name: 'field-notes.txt',
        kind: 'text',
        mimeType: 'text/plain',
        sizeBytes: 642,
        textContent: 'Outdoor acoustic check complete. Ready to archive on workstation.',
        sha256:
          'd4735e3a265e16eee03f59718b9b5d03019c07d8b6c51f90da3a666eec13ab35',
        checksumStatus: 'verified',
        addedAt: '2026-04-12T09:41:00.000Z',
      },
    ],
    totalBytes: 12_583_554,
    requiresPin: false,
    note: 'Voice memo + quick field notes from Pixel 9 Pro',
    receivedAt: '2026-04-12T09:41:05.000Z',
    status: 'pending',
  },
  {
    id: 'offer-seed-2',
    fromPeerId: 'peer-living-room-tablet',
    fromAlias: 'Jade Heron',
    fromModel: 'Living Room Tablet',
    fromDeviceType: 'tablet',
    fromIp: '192.168.1.33',
    fromFingerprint:
      '9b24c7e051d8a3f64c2e90b5d17a83f4e60c2b91d48a7f35c0e91b64a2d87f13',
    isFavorite: false,
    items: [
      {
        id: 'offer-item-3',
        name: 'wireframe-sketches.png',
        kind: 'file',
        mimeType: 'image/png',
        sizeBytes: 3_145_728,
        sha256:
          'ef2d127de37b942baad06145e54b0c619a1f22327b2ebbcfbec78f5564afe39d',
        checksumStatus: 'verified',
        addedAt: '2026-04-12T09:43:00.000Z',
      },
    ],
    totalBytes: 3_145_728,
    requiresPin: true,
    note: 'Annotated stylus wireframe draft for review',
    receivedAt: '2026-04-12T09:43:12.000Z',
    status: 'pending',
  },
];

export function createInitialLocalSendState(): LocalSendState {
  return {
    version: 1,
    identity: { ...DEFAULT_LOCAL_IDENTITY },
    peers: DEFAULT_PEERS.map((peer) => ({ ...peer })),
    selectedPeerId: DEFAULT_PEERS[0]!.id,
    stagedItems: [],
    transfers: DEFAULT_TRANSFERS.map((tx) => ({
      ...tx,
      items: tx.items.map((item) => ({ ...item })),
    })),
    incomingOffers: DEFAULT_INCOMING_OFFERS.map((offer) => ({
      ...offer,
      items: offer.items.map((item) => ({ ...item })),
    })),
    theme: 'light',
  };
}
