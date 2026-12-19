import { createInitialLocalSendState } from './seed';
import type { LocalSendState } from './types';

export const LOCALSEND_STORAGE_KEY = 'localsend.nimi.studio.v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function loadLocalSendState(): LocalSendState {
  const fallback = createInitialLocalSendState();
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback;
  }

  try {
    const raw = window.localStorage.getItem(LOCALSEND_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== 1) {
      return fallback;
    }

    const identity = isRecord(parsed.identity)
      ? {
          ...fallback.identity,
          ...(parsed.identity as Partial<LocalSendState['identity']>),
        }
      : fallback.identity;

    const peers =
      Array.isArray(parsed.peers) && parsed.peers.length > 0
        ? (parsed.peers as LocalSendState['peers'])
        : fallback.peers;

    const selectedPeerId =
      typeof parsed.selectedPeerId === 'string' &&
      peers.some((p) => p.id === parsed.selectedPeerId)
        ? parsed.selectedPeerId
        : peers[0]!.id;

    const stagedItems = Array.isArray(parsed.stagedItems)
      ? (parsed.stagedItems as LocalSendState['stagedItems'])
      : fallback.stagedItems;

    const transfers = Array.isArray(parsed.transfers)
      ? (parsed.transfers as LocalSendState['transfers'])
      : fallback.transfers;

    const incomingOffers = Array.isArray(parsed.incomingOffers)
      ? (parsed.incomingOffers as LocalSendState['incomingOffers'])
      : fallback.incomingOffers;

    const theme = parsed.theme === 'dark' ? 'dark' : 'light';

    return {
      version: 1,
      identity,
      peers,
      selectedPeerId,
      stagedItems,
      transfers,
      incomingOffers,
      theme,
    };
  } catch {
    return fallback;
  }
}

export function saveLocalSendState(state: LocalSendState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(LOCALSEND_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in constrained environments.
  }
}
