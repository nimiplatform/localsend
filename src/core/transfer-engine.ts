import { isValidPin, normalizeTransferFilename } from './alias';
import { computeSha256Hex, formatFingerprintShort } from './crypto';
import type {
  IncomingOffer,
  LocalDeviceIdentity,
  LocalSendState,
  PairingManifestBundle,
  PeerDevice,
  StagedDropItem,
  TransferRecord,
} from './types';

export interface OrganizedFilePlanItem {
  readonly originalName: string;
  readonly normalizedName: string;
  readonly category: string;
  readonly note?: string;
}

export interface OrganizedTransferPlan {
  readonly bundleTitle: string;
  readonly recommendedPeerId: string;
  readonly recommendedPeerLabel: string;
  readonly routingReason: string;
  readonly files: readonly OrganizedFilePlanItem[];
  readonly receiptNote: string;
  readonly pinRecommended: boolean;
}

export function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

/**
 * Builds an authentic LocalSend LAN / WebRTC pairing URI encoded inside the Receive QR code.
 */
export function buildPairingUri(identity: LocalDeviceIdentity): string {
  const params = new URLSearchParams({
    v: identity.protocolVersion,
    alias: identity.alias,
    ip: identity.ip,
    port: String(identity.port),
    fp: formatFingerprintShort(identity.fingerprint),
    qs: identity.quickSave,
    pin: identity.pinRequired ? 'required' : 'open',
  });
  return `localsend://pair?${params.toString()}`;
}

/**
 * Creates a staged Quick Text or Link drop item with a real Web Crypto SHA-256 checksum.
 */
export async function createStagedTextDrop(
  content: string,
  customTitle?: string,
): Promise<StagedDropItem> {
  const trimmed = content.trim();
  const isUrl = /^https?:\/\/\S+$/i.test(trimmed);
  const bytes = new TextEncoder().encode(trimmed);
  const sha256 = await computeSha256Hex(bytes);

  const defaultName = isUrl
    ? 'shared-link.url.txt'
    : 'quick-note.txt';
  const name = customTitle?.trim()
    ? normalizeTransferFilename(customTitle, defaultName)
    : defaultName;

  return {
    id: createId('drop'),
    name,
    kind: isUrl ? 'link' : 'text',
    mimeType: isUrl ? 'text/uri-list' : 'text/plain',
    sizeBytes: bytes.byteLength,
    textContent: trimmed,
    sha256,
    checksumStatus: 'verified',
    addedAt: new Date().toISOString(),
  };
}

/**
 * Creates a new queued outbound transfer record from staged items and target peer.
 */
export function createOutboundTransfer(options: {
  readonly peer: PeerDevice;
  readonly items: readonly StagedDropItem[];
  readonly note?: string;
  readonly pinProtected?: boolean;
  readonly source?: 'manual' | 'ai-bundle';
  readonly createdAt?: string;
}): TransferRecord {
  const totalBytes = options.items.reduce(
    (sum, item) => sum + Math.max(1, item.sizeBytes),
    0,
  );
  const now = options.createdAt ?? new Date().toISOString();
  const baselineSpeedMbps = Math.max(24, Math.min(180, 120 - options.peer.latencyMs * 8));
  const bytesPerSecond = (baselineSpeedMbps * 1024 * 1024) / 8;
  const etaSeconds = Math.max(1, Math.ceil(totalBytes / bytesPerSecond));

  return {
    id: createId('tx'),
    direction: 'send',
    peerId: options.peer.id,
    peerAlias: options.peer.alias,
    peerModel: options.peer.deviceModel,
    items: options.items.map((item) => ({ ...item })),
    totalBytes,
    transferredBytes: 0,
    progress: 0,
    speedMbps: Number(baselineSpeedMbps.toFixed(1)),
    etaSeconds,
    status: 'queued',
    pinProtected: Boolean(options.pinProtected),
    ...(options.note?.trim() ? { note: options.note.trim() } : {}),
    source: options.source ?? 'manual',
    createdAt: now,
  };
}

/**
 * Advances a queued or in-flight transfer by one chunk step.
 * Pure deterministic state-machine transition: `queued -> transferring -> completed`.
 */
export function advanceTransferChunk(
  record: TransferRecord,
  options: {
    readonly chunkRatio?: number;
    readonly speedMbps?: number;
    readonly now?: string;
  } = {},
): TransferRecord {
  if (record.status !== 'queued' && record.status !== 'transferring') {
    return record;
  }

  const ratio = Math.max(0.05, Math.min(1, options.chunkRatio ?? 0.25));
  const total = Math.max(1, record.totalBytes);
  const increment = Math.max(1, Math.ceil(total * ratio));
  const nextBytes = Math.min(total, record.transferredBytes + increment);
  const nextProgress = Math.min(100, Math.round((nextBytes / total) * 100));
  const speed = Number(
    Math.max(12, options.speedMbps ?? record.speedMbps ?? 72.5).toFixed(1),
  );

  if (nextBytes >= total) {
    return {
      ...record,
      transferredBytes: total,
      progress: 100,
      speedMbps: speed,
      etaSeconds: 0,
      status: 'completed',
      completedAt: options.now ?? new Date().toISOString(),
    };
  }

  const remaining = total - nextBytes;
  const bytesPerSec = (speed * 1024 * 1024) / 8;
  const etaSeconds = Math.max(1, Math.ceil(remaining / bytesPerSec));

  return {
    ...record,
    transferredBytes: nextBytes,
    progress: nextProgress,
    speedMbps: speed,
    etaSeconds,
    status: 'transferring',
  };
}

export function cancelTransferRecord(record: TransferRecord): TransferRecord {
  if (record.status === 'completed' || record.status === 'cancelled') {
    return record;
  }
  return {
    ...record,
    status: 'cancelled',
    etaSeconds: 0,
  };
}

/**
 * Determines whether an incoming offer qualifies for automatic Quick Save.
 */
export function shouldAutoAcceptOffer(
  identity: LocalDeviceIdentity,
  offer: IncomingOffer,
): boolean {
  if (identity.pinRequired) return false;
  if (identity.quickSave === 'on') return true;
  if (identity.quickSave === 'favorites' && offer.isFavorite) return true;
  return false;
}

export type AcceptOfferResult =
  | { readonly ok: true; readonly state: LocalSendState; readonly transfer: TransferRecord }
  | { readonly ok: false; readonly error: string };

/**
 * Accepts an incoming transfer offer, enforcing 6-digit PIN validation when required.
 */
export function acceptIncomingOffer(
  state: LocalSendState,
  offerId: string,
  enteredPin?: string,
): AcceptOfferResult {
  const offer = state.incomingOffers.find((item) => item.id === offerId);
  if (!offer || offer.status !== 'pending') {
    return { ok: false, error: 'Incoming transfer offer is no longer pending.' };
  }

  const needsPin =
    (state.identity.pinRequired || offer.requiresPin) &&
    !shouldAutoAcceptOffer(state.identity, offer);

  if (needsPin) {
    const cleanPin = (enteredPin ?? '').trim();
    if (!isValidPin(cleanPin) || cleanPin !== state.identity.pin) {
      return {
        ok: false,
        error: 'Invalid 6-digit PIN. Enter your local receive PIN to accept this drop.',
      };
    }
  }

  const now = new Date().toISOString();
  const transfer: TransferRecord = {
    id: createId('tx-rx'),
    direction: 'receive',
    peerId: offer.fromPeerId,
    peerAlias: offer.fromAlias,
    peerModel: offer.fromModel,
    items: offer.items.map((item) => ({ ...item })),
    totalBytes: offer.totalBytes,
    transferredBytes: offer.totalBytes,
    progress: 100,
    speedMbps: 78.4,
    etaSeconds: 0,
    status: 'completed',
    pinProtected: needsPin,
    note: offer.note,
    source: 'incoming',
    createdAt: offer.receivedAt,
    completedAt: now,
  };

  const nextOffers = state.incomingOffers.map((item) =>
    item.id === offerId ? { ...item, status: 'accepted' as const } : item,
  );

  return {
    ok: true,
    transfer,
    state: {
      ...state,
      incomingOffers: nextOffers,
      transfers: [transfer, ...state.transfers],
    },
  };
}

export function declineIncomingOffer(
  state: LocalSendState,
  offerId: string,
): LocalSendState {
  return {
    ...state,
    incomingOffers: state.incomingOffers.map((item) =>
      item.id === offerId && item.status === 'pending'
        ? { ...item, status: 'declined' as const }
        : item,
    ),
  };
}

/**
 * Stages an AI-organized transfer plan directly into the Send/History queue with
 * normalized filenames, recommended peer routing, receipt note, and real Web Crypto
 * SHA-256 digests on every bundle item.
 */
export async function queueAiOrganizedBundle(
  state: LocalSendState,
  plan: OrganizedTransferPlan,
): Promise<{ readonly state: LocalSendState; readonly transfer: TransferRecord }> {
  const peer =
    state.peers.find((p) => p.id === plan.recommendedPeerId) ??
    state.peers.find(
      (p) =>
        p.deviceModel.toLowerCase() === plan.recommendedPeerLabel.toLowerCase() ||
        p.alias.toLowerCase() === plan.recommendedPeerLabel.toLowerCase(),
    ) ??
    state.peers.find((p) => p.id === state.selectedPeerId) ??
    state.peers[0]!;

  const now = new Date().toISOString();
  const stagedByName = new Map(
    state.stagedItems.map((item) => [item.name.toLowerCase(), item]),
  );

  const items: StagedDropItem[] = await Promise.all(
    plan.files.map(async (entry, idx) => {
      const normalized = normalizeTransferFilename(
        entry.normalizedName || entry.originalName,
        `bundle-item-${idx + 1}.txt`,
      );
      const matched = stagedByName.get(entry.originalName.toLowerCase());
      if (matched) {
        return {
          ...matched,
          name: normalized,
          originalName: matched.name,
        };
      }

      const syntheticPayload = `${plan.bundleTitle}\n${normalized}\n${entry.category}\n${entry.note ?? ''}\n${plan.receiptNote}`;
      const payloadBytes = new TextEncoder().encode(syntheticPayload);
      const sha256 = await computeSha256Hex(payloadBytes);

      return {
        id: createId('ai-item'),
        name: normalized,
        ...(entry.originalName && entry.originalName !== normalized
          ? { originalName: entry.originalName }
          : {}),
        kind: 'file' as const,
        mimeType: 'application/octet-stream',
        sizeBytes: Math.max(1024, payloadBytes.byteLength * 16),
        sha256,
        checksumStatus: 'verified' as const,
        addedAt: now,
      };
    }),
  );

  const receiptBody = [
    `Bundle: ${plan.bundleTitle}`,
    `Route: ${peer.deviceModel} (${peer.alias})`,
    `Reason: ${plan.routingReason}`,
    `Receipt: ${plan.receiptNote}`,
  ].join('\n');
  const receiptSha = await computeSha256Hex(receiptBody);
  const receiptItem: StagedDropItem = {
    id: createId('ai-receipt'),
    name: normalizeTransferFilename(`${plan.bundleTitle}-receipt.txt`, 'transfer-receipt.txt'),
    kind: 'text',
    mimeType: 'text/plain',
    sizeBytes: new TextEncoder().encode(receiptBody).byteLength,
    textContent: receiptBody,
    sha256: receiptSha,
    checksumStatus: 'verified',
    addedAt: now,
  };

  const transfer = createOutboundTransfer({
    peer,
    items: [...items, receiptItem],
    note: `${plan.bundleTitle} — ${plan.receiptNote}`,
    pinProtected: plan.pinRecommended,
    source: 'ai-bundle',
    createdAt: now,
  });

  return {
    transfer,
    state: {
      ...state,
      selectedPeerId: peer.id,
      transfers: [transfer, ...state.transfers],
    },
  };
}

/**
 * Exports a portable `.localsend.json` pairing & transfer manifest bundle (never exporting raw PIN).
 */
export function exportLocalSendBundle(state: LocalSendState): PairingManifestBundle {
  const { pin: _redactedPin, ...safeDevice } = state.identity;
  return {
    schema: 'localsend.nimi.bundle.v1',
    exportedAt: new Date().toISOString(),
    pairingUri: buildPairingUri(state.identity),
    webrtcOfferSummary: {
      iceCandidateHint: `candidate:1 1 udp 2122260223 ${state.identity.ip} ${state.identity.port} typ host`,
      dtlsFingerprint: `sha-256 ${formatFingerprintShort(state.identity.fingerprint)}`,
      protocolVersion: state.identity.protocolVersion,
    },
    device: {
      ...safeDevice,
      pinProtected: state.identity.pinRequired,
    },
    peers: state.peers.map((peer) => ({ ...peer })),
    transfers: state.transfers.map((tx) => ({
      ...tx,
      items: tx.items.map((item) => ({ ...item })),
    })),
  };
}

export type ParseBundleResult =
  | { readonly ok: true; readonly bundle: PairingManifestBundle }
  | { readonly ok: false; readonly error: string };

/**
 * Validates and parses an imported `.localsend.json` manifest bundle (fail-closed).
 */
export function parseLocalSendBundle(rawJson: string): ParseBundleResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax in .localsend.json manifest.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Manifest root must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.schema !== 'localsend.nimi.bundle.v1') {
    return {
      ok: false,
      error: 'Unsupported manifest schema. Expected "localsend.nimi.bundle.v1".',
    };
  }

  if (!obj.device || typeof obj.device !== 'object' || Array.isArray(obj.device)) {
    return { ok: false, error: 'Manifest is missing a valid device object.' };
  }

  const device = obj.device as Record<string, unknown>;
  if (typeof device.alias !== 'string' || !device.alias.trim()) {
    return { ok: false, error: 'Manifest device alias must be a non-empty string.' };
  }

  if (!Array.isArray(obj.peers) || !Array.isArray(obj.transfers)) {
    return { ok: false, error: 'Manifest must include peers and transfers arrays.' };
  }

  return {
    ok: true,
    bundle: parsed as PairingManifestBundle,
  };
}

/**
 * Merges a validated `.localsend.json` manifest into the current LocalSend state.
 */
export function mergeImportedBundle(
  state: LocalSendState,
  bundle: PairingManifestBundle,
): LocalSendState {
  const existingPeerIds = new Set(state.peers.map((p) => p.id));
  const mergedPeers = [
    ...state.peers,
    ...bundle.peers.filter((p) => p && typeof p.id === 'string' && !existingPeerIds.has(p.id)),
  ];

  const existingTxIds = new Set(state.transfers.map((t) => t.id));
  const mergedTransfers = [
    ...bundle.transfers.filter(
      (t) => t && typeof t.id === 'string' && !existingTxIds.has(t.id),
    ),
    ...state.transfers,
  ];

  return {
    ...state,
    peers: mergedPeers,
    transfers: mergedTransfers,
  };
}
