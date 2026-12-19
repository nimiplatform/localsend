import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Moon,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { generateQuirkyAlias } from '@/core/alias';
import {
  computeFileSha256,
  computeSha256Hex,
  formatFingerprintShort,
} from '@/core/crypto';
import { loadLocalSendState, saveLocalSendState } from '@/core/storage';
import {
  acceptIncomingOffer,
  advanceTransferChunk,
  cancelTransferRecord,
  createId,
  createOutboundTransfer,
  createStagedTextDrop,
  declineIncomingOffer,
  mergeImportedBundle,
  parseLocalSendBundle,
  queueAiOrganizedBundle,
  type OrganizedTransferPlan,
} from '@/core/transfer-engine';
import type {
  IncomingOffer,
  LocalDeviceIdentity,
  LocalSendState,
  StagedDropItem,
} from '@/core/types';
import {
  attachPassiveNimiLifecycle,
  type RequireRuntimeFn,
} from '@/nimi/runtime';
import { attachLocalSendTransfersIntegrationProvider } from '@/nimi/transfers-provider';
import { LocalSendLogo } from './components/LocalSendLogo';
import { ReceiveWorkspace } from './components/ReceiveWorkspace';
import { SendWorkspace } from './components/SendWorkspace';
import { TransferOrganizerDrawer } from './components/TransferOrganizerDrawer';

export interface AppProps {
  readonly requireRuntimeFn?: RequireRuntimeFn;
}

type ActiveTab = 'send' | 'receive';

export const App: React.FC<AppProps> = ({ requireRuntimeFn }) => {
  const [state, setState] = useState<LocalSendState>(() => loadLocalSendState());
  const [activeTab, setActiveTab] = useState<ActiveTab>('send');
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [hashingCount, setHashingCount] = useState(0);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Persist locally on every change (100% offline-ready).
  useEffect(() => {
    saveLocalSendState(state);
  }, [state]);

  // Apply light/dark surface class cleanly.
  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('ls-dark');
    } else {
      root.classList.remove('ls-dark');
    }
  }, [state.theme]);

  // Passively attach Nimi lifecycle + cross-app integration provider (NEVER calls requireNimiRuntime on boot).
  useEffect(() => {
    const detachLifecycle = attachPassiveNimiLifecycle();
    const detachIntegration = attachLocalSendTransfersIntegrationProvider({
      reader: {
        readState: () => stateRef.current,
      },
    });
    return () => {
      detachLifecycle();
      detachIntegration();
    };
  }, []);

  // Live chunked transfer queue ticker for queued/transferring outbound drops.
  const hasActiveTransfers = state.transfers.some(
    (tx) => tx.status === 'queued' || tx.status === 'transferring',
  );
  useEffect(() => {
    if (!hasActiveTransfers) return;
    const timer = window.setInterval(() => {
      setState((prev) => ({
        ...prev,
        transfers: prev.transfers.map((tx) =>
          tx.status === 'queued' || tx.status === 'transferring'
            ? advanceTransferChunk(tx, { chunkRatio: 0.34 })
            : tx,
        ),
      }));
    }, 450);
    return () => window.clearInterval(timer);
  }, [hasActiveTransfers]);

  const pendingIncomingCount = state.incomingOffers.filter(
    (offer) => offer.status === 'pending',
  ).length;

  const handleSelectPeer = (peerId: string) => {
    setState((prev) => ({ ...prev, selectedPeerId: peerId }));
  };

  const handleToggleFavorite = (peerId: string) => {
    setState((prev) => ({
      ...prev,
      peers: prev.peers.map((peer) =>
        peer.id === peerId ? { ...peer, favorite: !peer.favorite } : peer,
      ),
    }));
  };

  const handleRescan = () => {
    setScanning(true);
    window.setTimeout(() => {
      setState((prev) => ({
        ...prev,
        peers: prev.peers.map((peer) => ({
          ...peer,
          online: true,
          lastSeenAt: new Date().toISOString(),
        })),
      }));
      setScanning(false);
    }, 550);
  };

  const handleRegenerateAlias = () => {
    setState((prev) => ({
      ...prev,
      identity: {
        ...prev.identity,
        alias: generateQuirkyAlias(prev.identity.alias),
      },
    }));
  };

  const handleUpdateIdentity = (patch: Partial<LocalDeviceIdentity>) => {
    setState((prev) => ({
      ...prev,
      identity: {
        ...prev.identity,
        ...patch,
      },
    }));
  };

  const handleStageFiles = async (files: FileList | readonly File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    setHashingCount((c) => c + fileArray.length);
    try {
      const staged: StagedDropItem[] = await Promise.all(
        fileArray.map(async (file) => {
          const sha256 = await computeFileSha256(file);
          return {
            id: createId('file'),
            name: file.name,
            kind: 'file' as const,
            mimeType: file.type || 'application/octet-stream',
            sizeBytes: file.size,
            sha256,
            checksumStatus: 'verified' as const,
            addedAt: new Date().toISOString(),
          };
        }),
      );
      setState((prev) => ({
        ...prev,
        stagedItems: [...staged, ...prev.stagedItems],
      }));
    } finally {
      setHashingCount((c) => Math.max(0, c - fileArray.length));
    }
  };

  const handleStageTextDrop = async (content: string, title?: string) => {
    const item = await createStagedTextDrop(content, title);
    setState((prev) => ({
      ...prev,
      stagedItems: [item, ...prev.stagedItems],
    }));
  };

  const handleRemoveStagedItem = (id: string) => {
    setState((prev) => ({
      ...prev,
      stagedItems: prev.stagedItems.filter((item) => item.id !== id),
    }));
  };

  const handleClearStaged = () => {
    setState((prev) => ({ ...prev, stagedItems: [] }));
  };

  const handleSendStaged = (options: {
    readonly note: string;
    readonly pinProtected: boolean;
  }) => {
    setState((prev) => {
      const peer =
        prev.peers.find((p) => p.id === prev.selectedPeerId) ?? prev.peers[0];
      if (!peer || prev.stagedItems.length === 0) return prev;
      const transfer = createOutboundTransfer({
        peer,
        items: prev.stagedItems,
        note: options.note,
        pinProtected: options.pinProtected,
        source: 'manual',
      });
      return {
        ...prev,
        stagedItems: [],
        transfers: [transfer, ...prev.transfers],
      };
    });
  };

  const handleCancelTransfer = (transferId: string) => {
    setState((prev) => ({
      ...prev,
      transfers: prev.transfers.map((tx) =>
        tx.id === transferId ? cancelTransferRecord(tx) : tx,
      ),
    }));
  };

  const handleAcceptOffer = (offerId: string, pin?: string): string | null => {
    const result = acceptIncomingOffer(stateRef.current, offerId, pin);
    if (!result.ok) {
      return result.error;
    }
    setState(result.state);
    return null;
  };

  const handleDeclineOffer = (offerId: string) => {
    setState((prev) => declineIncomingOffer(prev, offerId));
  };

  const handleSimulateIncomingDrop = () => {
    void (async () => {
      const sender = stateRef.current.peers[0];
      if (!sender) return;
      const sampleBody = `LAN drop snapshot at ${new Date().toISOString()}`;
      const sha256 = await computeSha256Hex(sampleBody);
      const offer: IncomingOffer = {
        id: createId('offer'),
        fromPeerId: sender.id,
        fromAlias: sender.alias,
        fromModel: sender.deviceModel,
        fromDeviceType: sender.deviceType,
        fromIp: sender.ip,
        fromFingerprint: sender.fingerprint,
        isFavorite: sender.favorite,
        items: [
          {
            id: createId('rx-item'),
            name: `lan-drop-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.txt`,
            kind: 'text',
            mimeType: 'text/plain',
            sizeBytes: new TextEncoder().encode(sampleBody).byteLength,
            textContent: sampleBody,
            sha256,
            checksumStatus: 'verified',
            addedAt: new Date().toISOString(),
          },
        ],
        totalBytes: new TextEncoder().encode(sampleBody).byteLength,
        requiresPin: stateRef.current.identity.pinRequired,
        note: `Direct LAN drop from ${sender.deviceModel}`,
        receivedAt: new Date().toISOString(),
        status: 'pending',
      };

      setState((prev) => ({
        ...prev,
        incomingOffers: [offer, ...prev.incomingOffers],
      }));
    })();
  };

  const handleImportBundleJson = (
    rawJson: string,
  ): { readonly ok: boolean; readonly message: string } => {
    const parsed = parseLocalSendBundle(rawJson);
    if (!parsed.ok) {
      return { ok: false, message: parsed.error };
    }
    setState((prev) => mergeImportedBundle(prev, parsed.bundle));
    return {
      ok: true,
      message: `Imported bundle from ${parsed.bundle.device.alias} (${parsed.bundle.peers.length} peers, ${parsed.bundle.transfers.length} transfers).`,
    };
  };

  const handleQueueAiPlan = async (plan: OrganizedTransferPlan) => {
    const next = await queueAiOrganizedBundle(stateRef.current, plan);
    setState(next.state);
    setActiveTab('send');
  };

  const toggleTheme = () => {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  };

  return (
    <div
      className="flex min-h-screen flex-col"
      style={{
        backgroundColor: 'var(--ls-bg)',
        color: 'var(--ls-text)',
      }}
    >
      {/* Top Product Header (zero permanent Nimi chrome) */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'var(--ls-surface)',
          borderColor: 'var(--ls-border)',
        }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand + Local Quirky Alias & Fingerprint */}
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'var(--ls-teal-soft)',
                color: 'var(--ls-teal)',
              }}
            >
              <LocalSendLogo size={26} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight">LocalSend</h1>
                <button
                  type="button"
                  onClick={handleRegenerateAlias}
                  title="Click to cycle quirky LocalSend device alias"
                  className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors"
                  style={{
                    backgroundColor: 'var(--ls-teal-soft)',
                    borderColor: 'var(--ls-teal-border)',
                    color: 'var(--ls-teal)',
                  }}
                >
                  <span>{state.identity.alias}</span>
                  <RefreshCw className="h-2.5 w-2.5 opacity-75" />
                </button>
              </div>
              <div
                className="flex items-center gap-2 text-[11px]"
                style={{ color: 'var(--ls-text-muted)' }}
              >
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck
                    className="h-3 w-3"
                    style={{ color: 'var(--ls-emerald)' }}
                  />
                  TLS :{state.identity.port}
                </span>
                <span className="font-mono">
                  {formatFingerprintShort(state.identity.fingerprint)}
                </span>
              </div>
            </div>
          </div>

          {/* Mode Navigation Tabs */}
          <nav
            aria-label="LocalSend Workspace Views"
            className="flex items-center gap-1 rounded-xl p-1"
            style={{ backgroundColor: 'var(--ls-surface-muted)' }}
          >
            <button
              type="button"
              data-testid="ls-nav-send"
              aria-current={activeTab === 'send' ? 'page' : undefined}
              onClick={() => setActiveTab('send')}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors"
              style={{
                backgroundColor:
                  activeTab === 'send' ? 'var(--ls-teal)' : 'transparent',
                color:
                  activeTab === 'send' ? '#ffffff' : 'var(--ls-text-muted)',
              }}
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
            <button
              type="button"
              data-testid="ls-nav-receive"
              aria-current={activeTab === 'receive' ? 'page' : undefined}
              onClick={() => setActiveTab('receive')}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors"
              style={{
                backgroundColor:
                  activeTab === 'receive' ? 'var(--ls-teal)' : 'transparent',
                color:
                  activeTab === 'receive' ? '#ffffff' : 'var(--ls-text-muted)',
              }}
            >
              <Download className="h-3.5 w-3.5" />
              Receive
              {pendingIncomingCount > 0 && (
                <span
                  className="rounded-full px-1.5 py-0.2 text-[10px] font-bold"
                  style={{
                    backgroundColor:
                      activeTab === 'receive'
                        ? 'rgba(255,255,255,0.22)'
                        : 'var(--ls-teal-soft)',
                    color:
                      activeTab === 'receive' ? '#ffffff' : 'var(--ls-teal)',
                  }}
                >
                  {pendingIncomingCount}
                </span>
              )}
            </button>
          </nav>

          {/* Right Utilities: Transfer History Counter + Theme Toggle + AI Organizer */}
          <div className="flex items-center gap-2">
            <div
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs"
              style={{
                backgroundColor: 'var(--ls-surface-muted)',
                borderColor: 'var(--ls-border)',
              }}
            >
              <span style={{ color: 'var(--ls-text-muted)' }}>Transfers</span>
              <span
                data-testid="ls-transfer-count"
                className="font-mono font-bold"
                style={{ color: 'var(--ls-teal)' }}
              >
                {state.transfers.length}
              </span>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                state.theme === 'dark'
                  ? 'Switch to light theme'
                  : 'Switch to dark theme'
              }
              className="rounded-xl border p-2 transition-colors"
              style={{
                backgroundColor: 'var(--ls-surface-muted)',
                borderColor: 'var(--ls-border)',
                color: 'var(--ls-text)',
              }}
            >
              {state.theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              data-testid="ls-open-ai-btn"
              onClick={() => setAiDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95"
              style={{ backgroundColor: 'var(--ls-teal)' }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              AI Organizer
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6">
        {activeTab === 'send' ? (
          <SendWorkspace
            identity={state.identity}
            peers={state.peers}
            selectedPeerId={state.selectedPeerId}
            stagedItems={state.stagedItems}
            transfers={state.transfers}
            scanning={scanning}
            hashingCount={hashingCount}
            onSelectPeer={handleSelectPeer}
            onToggleFavorite={handleToggleFavorite}
            onRescan={handleRescan}
            onStageFiles={handleStageFiles}
            onStageTextDrop={handleStageTextDrop}
            onRemoveStagedItem={handleRemoveStagedItem}
            onClearStaged={handleClearStaged}
            onSendStaged={handleSendStaged}
            onCancelTransfer={handleCancelTransfer}
          />
        ) : (
          <ReceiveWorkspace
            state={state}
            onUpdateIdentity={handleUpdateIdentity}
            onRegenerateAlias={handleRegenerateAlias}
            onAcceptOffer={handleAcceptOffer}
            onDeclineOffer={handleDeclineOffer}
            onSimulateIncomingDrop={handleSimulateIncomingDrop}
            onImportBundleJson={handleImportBundleJson}
          />
        )}
      </main>

      {/* On-Demand Slide-Over AI Transfer Organizer Drawer */}
      <TransferOrganizerDrawer
        open={aiDrawerOpen}
        peers={state.peers}
        stagedItems={state.stagedItems}
        selectedPeerId={state.selectedPeerId}
        onClose={() => setAiDrawerOpen(false)}
        onQueuePlan={handleQueueAiPlan}
        requireRuntimeFn={requireRuntimeFn}
      />
    </div>
  );
};

export default App;
