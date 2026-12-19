import {
  getNimiShell,
  requireNimiRuntime,
  waitForNimiShell,
  type NimiAppScope,
  type NimiRequireRuntimeResult,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import type {
  NimiAppIntegrationProvider,
  NimiIntegrationProviderOperation,
} from '@nimiplatform/sdk/app';
import { formatFingerprintShort } from '@/core/crypto';
import { loadLocalSendState } from '@/core/storage';
import type { LocalSendState } from '@/core/types';

export const LOCALSEND_INTEGRATION_ID =
  'io.github.nimiplatform.localsend.transfers.v1';
export const LOCALSEND_INTEGRATION_DISPLAY_NAME =
  'LocalSend · LAN Peers & Transfer History';
export const TRANSFERS_LIST_PEERS_OP = 'transfers.list_peers';
export const TRANSFERS_LIST_HISTORY_OP = 'transfers.list_history';

export interface PeerSummaryOutput {
  readonly id: string;
  readonly alias: string;
  readonly deviceModel: string;
  readonly deviceType: string;
  readonly ip: string;
  readonly port: number;
  readonly protocol: 'https' | 'http';
  readonly shortFingerprint: string;
  readonly online: boolean;
  readonly favorite: boolean;
  readonly latencyMs: number;
}

export interface TransfersListPeersOutput {
  readonly localDevice: {
    readonly alias: string;
    readonly deviceModel: string;
    readonly ip: string;
    readonly port: number;
    readonly protocolVersion: string;
    readonly quickSave: string;
    readonly pinRequired: boolean;
    readonly shortFingerprint: string;
  };
  readonly onlineCount: number;
  readonly peers: readonly PeerSummaryOutput[];
}

export interface TransferHistorySummaryItem {
  readonly id: string;
  readonly direction: 'send' | 'receive';
  readonly peerId: string;
  readonly peerAlias: string;
  readonly peerModel: string;
  readonly status: string;
  readonly itemCount: number;
  readonly totalBytes: number;
  readonly filenames: readonly string[];
  readonly sha256Digests: readonly string[];
  readonly note: string;
  readonly source: 'manual' | 'incoming' | 'ai-bundle';
  readonly createdAt: string;
  readonly completedAt: string | null;
}

export interface TransfersListHistoryOutput {
  readonly totalCount: number;
  readonly transfers: readonly TransferHistorySummaryItem[];
}

const LIST_PEERS_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    onlineOnly: { type: 'boolean' },
    favoritesOnly: { type: 'boolean' },
  },
});

const LIST_PEERS_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    localDevice: {
      type: 'object',
      additionalProperties: false,
      properties: {
        alias: { type: 'string' },
        deviceModel: { type: 'string' },
        ip: { type: 'string' },
        port: { type: 'integer' },
        protocolVersion: { type: 'string' },
        quickSave: { type: 'string' },
        pinRequired: { type: 'boolean' },
        shortFingerprint: { type: 'string' },
      },
      required: [
        'alias',
        'deviceModel',
        'ip',
        'port',
        'protocolVersion',
        'quickSave',
        'pinRequired',
        'shortFingerprint',
      ],
    },
    onlineCount: { type: 'integer' },
    peers: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: { type: 'string' },
          alias: { type: 'string' },
          deviceModel: { type: 'string' },
          deviceType: { type: 'string' },
          ip: { type: 'string' },
          port: { type: 'integer' },
          protocol: { type: 'string' },
          shortFingerprint: { type: 'string' },
          online: { type: 'boolean' },
          favorite: { type: 'boolean' },
          latencyMs: { type: 'number' },
        },
        required: [
          'id',
          'alias',
          'deviceModel',
          'deviceType',
          'ip',
          'port',
          'protocol',
          'shortFingerprint',
          'online',
          'favorite',
          'latencyMs',
        ],
      },
    },
  },
  required: ['localDevice', 'onlineCount', 'peers'],
});

const LIST_HISTORY_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    direction: { type: 'string', enum: ['send', 'receive'] },
    limit: { type: 'integer', minimum: 1, maximum: 50 },
  },
});

const LIST_HISTORY_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    totalCount: { type: 'integer' },
    transfers: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: { type: 'string' },
          direction: { type: 'string' },
          peerId: { type: 'string' },
          peerAlias: { type: 'string' },
          peerModel: { type: 'string' },
          status: { type: 'string' },
          itemCount: { type: 'integer' },
          totalBytes: { type: 'integer' },
          filenames: { type: 'array', items: { type: 'string' } },
          sha256Digests: { type: 'array', items: { type: 'string' } },
          note: { type: 'string' },
          source: { type: 'string' },
          createdAt: { type: 'string' },
          completedAt: { type: ['string', 'null'] },
        },
        required: [
          'id',
          'direction',
          'peerId',
          'peerAlias',
          'peerModel',
          'status',
          'itemCount',
          'totalBytes',
          'filenames',
          'sha256Digests',
          'note',
          'source',
          'createdAt',
          'completedAt',
        ],
      },
    },
  },
  required: ['totalCount', 'transfers'],
});

export const LOCALSEND_INTEGRATION_OPERATIONS: readonly NimiIntegrationProviderOperation[] =
  Object.freeze([
    {
      name: TRANSFERS_LIST_PEERS_OP,
      displayName: 'List discovered LocalSend LAN peers',
      description:
        'Returns local device identity metadata (without exposing the 6-digit PIN) and nearby LAN peers visible on the LocalSend radar.',
      inputSchemaJson: LIST_PEERS_INPUT_SCHEMA,
      outputSchemaJson: LIST_PEERS_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
    {
      name: TRANSFERS_LIST_HISTORY_OP,
      displayName: 'List LocalSend transfer history',
      description:
        'Returns recent sent and received LocalSend drops with filenames, byte totals, SHA-256 digests, target peers, and status.',
      inputSchemaJson: LIST_HISTORY_INPUT_SCHEMA,
      outputSchemaJson: LIST_HISTORY_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
  ]);

export interface LocalSendStateReader {
  readonly readState: () => LocalSendState;
}

export function selectPeersOutput(
  state: LocalSendState,
  params: {
    readonly onlineOnly?: boolean;
    readonly favoritesOnly?: boolean;
  } = {},
): TransfersListPeersOutput {
  const filtered = state.peers.filter((peer) => {
    if (params.onlineOnly && !peer.online) return false;
    if (params.favoritesOnly && !peer.favorite) return false;
    return true;
  });

  return {
    localDevice: {
      alias: state.identity.alias,
      deviceModel: state.identity.deviceModel,
      ip: state.identity.ip,
      port: state.identity.port,
      protocolVersion: state.identity.protocolVersion,
      quickSave: state.identity.quickSave,
      pinRequired: state.identity.pinRequired,
      shortFingerprint: formatFingerprintShort(state.identity.fingerprint),
    },
    onlineCount: state.peers.filter((p) => p.online).length,
    peers: filtered.map((peer) => ({
      id: peer.id,
      alias: peer.alias,
      deviceModel: peer.deviceModel,
      deviceType: peer.deviceType,
      ip: peer.ip,
      port: peer.port,
      protocol: peer.protocol,
      shortFingerprint: formatFingerprintShort(peer.fingerprint),
      online: peer.online,
      favorite: peer.favorite,
      latencyMs: peer.latencyMs,
    })),
  };
}

export function selectTransferHistoryOutput(
  state: LocalSendState,
  params: {
    readonly direction?: 'send' | 'receive';
    readonly limit?: number;
  } = {},
): TransfersListHistoryOutput {
  const direction =
    params.direction === 'send' || params.direction === 'receive'
      ? params.direction
      : undefined;
  const limit =
    typeof params.limit === 'number' && Number.isFinite(params.limit)
      ? Math.max(1, Math.min(50, Math.floor(params.limit)))
      : 20;

  const matching = direction
    ? state.transfers.filter((tx) => tx.direction === direction)
    : state.transfers;

  return {
    totalCount: matching.length,
    transfers: matching.slice(0, limit).map((tx) => ({
      id: tx.id,
      direction: tx.direction,
      peerId: tx.peerId,
      peerAlias: tx.peerAlias,
      peerModel: tx.peerModel,
      status: tx.status,
      itemCount: tx.items.length,
      totalBytes: tx.totalBytes,
      filenames: tx.items.map((item) => item.name),
      sha256Digests: tx.items.map((item) => item.sha256),
      note: tx.note ?? '',
      source: tx.source,
      createdAt: tx.createdAt,
      completedAt: tx.completedAt ?? null,
    })),
  };
}

export function dispatchLocalSendIntegrationOperation(
  reader: LocalSendStateReader,
  operation: string,
  inputJson: string,
): TransfersListPeersOutput | TransfersListHistoryOutput {
  let parsedInput: Record<string, unknown> = {};
  if (inputJson && inputJson.trim()) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(inputJson);
    } catch {
      throw new Error('LOCALSEND_INVALID_INPUT');
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('LOCALSEND_INVALID_INPUT');
    }
    parsedInput = parsed as Record<string, unknown>;
  }

  if (operation === TRANSFERS_LIST_PEERS_OP) {
    return selectPeersOutput(reader.readState(), {
      onlineOnly:
        typeof parsedInput.onlineOnly === 'boolean'
          ? parsedInput.onlineOnly
          : undefined,
      favoritesOnly:
        typeof parsedInput.favoritesOnly === 'boolean'
          ? parsedInput.favoritesOnly
          : undefined,
    });
  }

  if (operation === TRANSFERS_LIST_HISTORY_OP) {
    const dir =
      parsedInput.direction === 'send' || parsedInput.direction === 'receive'
        ? parsedInput.direction
        : undefined;
    return selectTransferHistoryOutput(reader.readState(), {
      direction: dir,
      limit: typeof parsedInput.limit === 'number' ? parsedInput.limit : undefined,
    });
  }

  throw new Error('LOCALSEND_UNSUPPORTED_OPERATION');
}

/**
 * Resolves the integration provider directly from `scope.client.integration`
 * without importing runtime code from `@nimiplatform/sdk`.
 */
export function resolveLocalSendIntegrationProvider(
  scope: NimiAppScope,
): NimiAppIntegrationProvider | null {
  const candidate = (
    scope.client as { integration?: Partial<NimiAppIntegrationProvider> }
  ).integration;
  if (
    candidate &&
    typeof candidate.registerProvider === 'function' &&
    typeof candidate.unregisterProvider === 'function' &&
    typeof candidate.pollProvider === 'function' &&
    typeof candidate.completeProvider === 'function'
  ) {
    return candidate as NimiAppIntegrationProvider;
  }
  return null;
}

/**
 * On-demand runtime helper for integration readiness; intentionally omits `action`.
 */
export async function requireLocalSendIntegrationRuntime(
  options: {
    readonly silent?: boolean;
    readonly signal?: AbortSignal;
  } = {},
): Promise<NimiRequireRuntimeResult> {
  return requireNimiRuntime({
    feature: 'LocalSend Transfers Integration',
    ...(options.silent !== undefined ? { silent: options.silent } : {}),
    ...(options.signal ? { signal: options.signal } : {}),
  });
}

export async function serveLocalSendTransfersIntegrationScope(
  provider: NimiAppIntegrationProvider,
  reader: LocalSendStateReader,
  signal: AbortSignal,
): Promise<void> {
  const target = await provider.registerProvider({
    integrationId: LOCALSEND_INTEGRATION_ID,
    displayName: LOCALSEND_INTEGRATION_DISPLAY_NAME,
    skill:
      'List discovered LocalSend LAN peers and inspect verified LocalSend transfer history with SHA-256 digests.',
    operations: [...LOCALSEND_INTEGRATION_OPERATIONS],
  });

  try {
    while (!signal.aborted) {
      let batch;
      try {
        batch = await provider.pollProvider({ waitMs: 25_000 });
      } catch {
        if (signal.aborted) break;
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }

      for (const call of batch.calls) {
        if (signal.aborted) return;
        let resultJson = '';
        let errorCode = '';
        try {
          if (call.targetRef !== target.targetRef) {
            throw new Error('LOCALSEND_TARGET_MISMATCH');
          }
          const payload = dispatchLocalSendIntegrationOperation(
            reader,
            call.operation,
            call.inputJson,
          );
          resultJson = JSON.stringify(payload);
        } catch (cause) {
          resultJson = '';
          errorCode =
            cause instanceof Error && /^LOCALSEND_[A-Z_]+$/u.test(cause.message)
              ? cause.message
              : 'LOCALSEND_OPERATION_FAILED';
        }

        if (!signal.aborted) {
          await provider
            .completeProvider({
              callId: call.callId,
              resultJson,
              errorCode,
            })
            .catch(() => undefined);
        }
      }
    }
  } finally {
    await provider
      .unregisterProvider({ targetRef: target.targetRef })
      .catch(() => undefined);
  }
}

/**
 * Passively binds to `<nimi-shell>` and registers `io.github.nimiplatform.localsend.transfers.v1`
 * whenever a connected Runtime scope provides `scope.client.integration`.
 */
export function attachLocalSendTransfersIntegrationProvider(
  options: {
    readonly shell?: NimiShellElement | null;
    readonly reader?: LocalSendStateReader;
  } = {},
): () => void {
  const reader: LocalSendStateReader = options.reader ?? {
    readState: () => loadLocalSendState(),
  };

  let disposed = false;
  let activeController: AbortController | null = null;
  let activeScopeRef: NimiAppScope | null = null;
  let boundShell: NimiShellElement | null = null;

  const stopCurrent = (): void => {
    activeController?.abort();
    activeController = null;
    activeScopeRef = null;
  };

  const startForScope = (scope: NimiAppScope | null | undefined): void => {
    if (disposed) return;
    if (!scope || scope.signal.aborted) {
      stopCurrent();
      return;
    }
    if (activeScopeRef === scope) return;
    stopCurrent();

    const provider = resolveLocalSendIntegrationProvider(scope);
    if (!provider) return;

    const controller = new AbortController();
    activeController = controller;
    activeScopeRef = scope;

    const onScopeAbort = () => controller.abort();
    scope.signal.addEventListener('abort', onScopeAbort, { once: true });

    void serveLocalSendTransfersIntegrationScope(
      provider,
      reader,
      controller.signal,
    )
      .catch(() => {
        // Provider unavailable or integration.provide not active on this session.
      })
      .finally(() => {
        scope.signal.removeEventListener('abort', onScopeAbort);
        if (activeController === controller) {
          activeController = null;
          activeScopeRef = null;
        }
      });
  };

  const onScopeChange = (event: Event): void => {
    const detail = (event as CustomEvent<{ scope?: NimiAppScope | null }>).detail;
    startForScope(detail?.scope ?? null);
  };

  const onDisconnected = (): void => {
    stopCurrent();
  };

  const onRevoked = (): void => {
    stopCurrent();
  };

  const bind = (shell: NimiShellElement): void => {
    if (disposed || boundShell === shell) return;
    boundShell = shell;
    shell.addEventListener('nimi:scope-change', onScopeChange);
    shell.addEventListener('nimi:disconnected', onDisconnected);
    shell.addEventListener('nimi:revoked', onRevoked);
    startForScope(shell.scope);
  };

  const immediate = options.shell ?? getNimiShell();
  if (immediate) {
    bind(immediate);
  } else if (typeof document !== 'undefined') {
    void waitForNimiShell({ timeoutMs: 15_000 })
      .then((shell) => bind(shell))
      .catch(() => undefined);
  }

  return () => {
    disposed = true;
    stopCurrent();
    if (boundShell) {
      boundShell.removeEventListener('nimi:scope-change', onScopeChange);
      boundShell.removeEventListener('nimi:disconnected', onDisconnected);
      boundShell.removeEventListener('nimi:revoked', onRevoked);
      boundShell = null;
    }
  };
}
