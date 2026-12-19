import { describe, expect, it, vi } from 'vitest';
import type { NimiAppIntegrationProvider } from '@nimiplatform/sdk/app';
import { createInitialLocalSendState } from '@/core/seed';
import {
  attachPassiveNimiLifecycle,
  registerActiveNimiOperation,
  type NimiShellElement,
} from './runtime';
import {
  dispatchLocalSendIntegrationOperation,
  LOCALSEND_INTEGRATION_ID,
  LOCALSEND_INTEGRATION_OPERATIONS,
  serveLocalSendTransfersIntegrationScope,
  TRANSFERS_LIST_HISTORY_OP,
  TRANSFERS_LIST_PEERS_OP,
} from './transfers-provider';

describe('LocalSend integration provider & passive Nimi lifecycle', () => {
  it('declares integration ID and read-only operations with retryPolicy none and supportsCancel false', () => {
    expect(LOCALSEND_INTEGRATION_ID).toBe(
      'io.github.nimiplatform.localsend.transfers.v1',
    );
    expect(LOCALSEND_INTEGRATION_OPERATIONS.map((op) => op.name)).toEqual([
      TRANSFERS_LIST_PEERS_OP,
      TRANSFERS_LIST_HISTORY_OP,
    ]);
    for (const op of LOCALSEND_INTEGRATION_OPERATIONS) {
      expect(op.effect).toBe('read');
      expect(op.retryPolicy).toBe('none');
      expect(op.supportsCancel).toBe(false);
    }
  });

  it('dispatches transfers.list_peers without leaking the 6-digit PIN', () => {
    const state = createInitialLocalSendState();
    const output = dispatchLocalSendIntegrationOperation(
      { readState: () => state },
      TRANSFERS_LIST_PEERS_OP,
      JSON.stringify({ favoritesOnly: true }),
    );

    const serialized = JSON.stringify(output);
    expect(serialized).not.toContain(state.identity.pin);
    expect('peers' in output).toBe(true);
    if ('peers' in output) {
      expect(output.localDevice.alias).toBe('Emerald Penguin');
      expect(output.peers.every((p) => p.favorite)).toBe(true);
      expect(output.peers.length).toBe(3);
    }
  });

  it('dispatches transfers.list_history with direction filtering and SHA-256 digests', () => {
    const state = createInitialLocalSendState();
    const output = dispatchLocalSendIntegrationOperation(
      { readState: () => state },
      TRANSFERS_LIST_HISTORY_OP,
      JSON.stringify({ direction: 'send', limit: 5 }),
    );

    expect('transfers' in output).toBe(true);
    if ('transfers' in output) {
      expect(output.totalCount).toBe(1);
      expect(output.transfers[0]?.direction).toBe('send');
      expect(output.transfers[0]?.sha256Digests[0]).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('registers, polls, completes calls, and unregisters cleanly on abort', async () => {
    const state = createInitialLocalSendState();
    const controller = new AbortController();
    const completedCalls: { callId: string; resultJson: string; errorCode: string }[] = [];

    let pollCount = 0;
    const provider: NimiAppIntegrationProvider = {
      registerProvider: vi.fn(async () => ({ targetRef: 'target-ls-1' })) as unknown as NimiAppIntegrationProvider['registerProvider'],
      unregisterProvider: vi.fn(async () => ({ unregistered: true })) as unknown as NimiAppIntegrationProvider['unregisterProvider'],
      pollProvider: vi.fn(async () => {
        pollCount += 1;
        if (pollCount === 1) {
          return {
            calls: [
              {
                callId: 'call-1',
                targetRef: 'target-ls-1',
                operation: TRANSFERS_LIST_PEERS_OP,
                inputJson: '{}',
              },
              {
                callId: 'call-2',
                targetRef: 'target-ls-1',
                operation: 'transfers.unknown',
                inputJson: '{}',
              },
            ],
          };
        }
        controller.abort();
        return { calls: [] };
      }) as unknown as NimiAppIntegrationProvider['pollProvider'],
      completeProvider: vi.fn(async (input) => {
        completedCalls.push(input);
        return { accepted: true };
      }) as unknown as NimiAppIntegrationProvider['completeProvider'],
    };

    await serveLocalSendTransfersIntegrationScope(
      provider,
      { readState: () => state },
      controller.signal,
    );

    expect(provider.registerProvider).toHaveBeenCalledTimes(1);
    expect(completedCalls).toHaveLength(2);
    expect(completedCalls[0]?.errorCode).toBe('');
    expect(JSON.parse(completedCalls[0]!.resultJson).onlineCount).toBe(4);
    expect(completedCalls[1]?.errorCode).toBe('LOCALSEND_UNSUPPORTED_OPERATION');
    expect(provider.unregisterProvider).toHaveBeenCalledWith({
      targetRef: 'target-ls-1',
    });
  });

  it('aborts active AI work on transient disconnect while retaining local state', () => {
    const fakeShell = document.createElement('div') as unknown as NimiShellElement;
    const cancelSpy = vi.fn();
    const onTransient = vi.fn();
    const onCleared = vi.fn();

    registerActiveNimiOperation(cancelSpy);
    const detach = attachPassiveNimiLifecycle({
      shell: fakeShell,
      onTransientDisconnect: onTransient,
      onAccountSessionCleared: onCleared,
    });

    fakeShell.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: { scope: null, retained: true, reason: 'transient-disconnect' },
      }),
    );

    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(onTransient).toHaveBeenCalledTimes(1);
    expect(onCleared).not.toHaveBeenCalled();

    detach();
  });
});
