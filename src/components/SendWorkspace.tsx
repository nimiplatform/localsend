import React, { useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Copy,
  FileText,
  Hash,
  Link2,
  Lock,
  Send,
  Sparkles,
  Trash2,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import {
  formatBytes,
  formatChecksumBadge,
} from '@/core/crypto';
import type {
  LocalDeviceIdentity,
  PeerDevice,
  StagedDropItem,
  TransferRecord,
} from '@/core/types';
import { LanPeerRadar } from './LanPeerRadar';

interface SendWorkspaceProps {
  readonly identity: LocalDeviceIdentity;
  readonly peers: readonly PeerDevice[];
  readonly selectedPeerId: string;
  readonly stagedItems: readonly StagedDropItem[];
  readonly transfers: readonly TransferRecord[];
  readonly scanning: boolean;
  readonly hashingCount: number;
  readonly onSelectPeer: (peerId: string) => void;
  readonly onToggleFavorite: (peerId: string) => void;
  readonly onRescan: () => void;
  readonly onStageFiles: (files: FileList | readonly File[]) => Promise<void>;
  readonly onStageTextDrop: (content: string, title?: string) => Promise<void>;
  readonly onRemoveStagedItem: (id: string) => void;
  readonly onClearStaged: () => void;
  readonly onSendStaged: (options: {
    readonly note: string;
    readonly pinProtected: boolean;
  }) => void;
  readonly onCancelTransfer: (transferId: string) => void;
}

export const SendWorkspace: React.FC<SendWorkspaceProps> = ({
  identity,
  peers,
  selectedPeerId,
  stagedItems,
  transfers,
  scanning,
  hashingCount,
  onSelectPeer,
  onToggleFavorite,
  onRescan,
  onStageFiles,
  onStageTextDrop,
  onRemoveStagedItem,
  onClearStaged,
  onSendStaged,
  onCancelTransfer,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [quickText, setQuickText] = useState('');
  const [quickTitle, setQuickTitle] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [pinProtected, setPinProtected] = useState(false);
  const [copiedHashId, setCopiedHashId] = useState<string | null>(null);

  const selectedPeer =
    peers.find((peer) => peer.id === selectedPeerId) ?? peers[0] ?? null;

  const stagedBytes = stagedItems.reduce((sum, item) => sum + item.sizeBytes, 0);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      void onStageFiles(files);
    }
    event.target.value = '';
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      void onStageFiles(event.dataTransfer.files);
    }
  };

  const handleAddQuickDrop = async () => {
    if (!quickText.trim()) return;
    await onStageTextDrop(quickText, quickTitle);
    setQuickText('');
    setQuickTitle('');
  };

  const handleSendClick = () => {
    if (!selectedPeer || stagedItems.length === 0) return;
    onSendStaged({ note: transferNote, pinProtected });
    setTransferNote('');
  };

  const handleCopySha = (id: string, sha256: string) => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(sha256).catch(() => undefined);
    }
    setCopiedHashId(id);
    window.setTimeout(() => {
      setCopiedHashId((current) => (current === id ? null : current));
    }, 1500);
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: Interactive LAN Peer Radar */}
      <div className="lg:col-span-5">
        <LanPeerRadar
          identity={identity}
          peers={peers}
          selectedPeerId={selectedPeerId}
          scanning={scanning}
          onSelectPeer={onSelectPeer}
          onToggleFavorite={onToggleFavorite}
          onRescan={onRescan}
        />
      </div>

      {/* Right: Drop Composer + Live Queue & History */}
      <div className="flex flex-col gap-5 lg:col-span-7">
        {/* Drop Composer Card */}
        <section
          className="rounded-2xl border p-4 shadow-xs"
          style={{
            backgroundColor: 'var(--ls-surface)',
            borderColor: 'var(--ls-border)',
          }}
          aria-label="Encrypted Drop Composer"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                Encrypted Drop Composer
              </h2>
              <p
                className="text-xs"
                style={{ color: 'var(--ls-text-muted)' }}
              >
                Every local file and text drop is hashed on-device with Web Crypto SHA-256.
              </p>
            </div>
            {stagedItems.length > 0 && (
              <button
                type="button"
                onClick={onClearStaged}
                className="text-xs font-medium transition-colors"
                style={{ color: 'var(--ls-text-muted)' }}
              >
                Clear ({stagedItems.length})
              </button>
            )}
          </div>

          {/* Drag-and-drop real local file picker */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors"
            style={{
              backgroundColor: dragging
                ? 'var(--ls-teal-soft)'
                : 'var(--ls-surface-muted)',
              borderColor: dragging
                ? 'var(--ls-teal)'
                : 'var(--ls-border-strong)',
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={handleFileChange}
              className="hidden"
              aria-label="Pick local files to transfer"
            />
            <UploadCloud
              className="h-7 w-7"
              style={{ color: 'var(--ls-teal)' }}
            />
            <p className="mt-2 text-xs font-semibold">
              Drop local files here or click to browse
            </p>
            <p
              className="mt-0.5 text-[11px]"
              style={{ color: 'var(--ls-text-muted)' }}
            >
              Real SHA-256 digest verified locally via crypto.subtle.digest · Zero cloud upload
            </p>
            {hashingCount > 0 && (
              <span
                className="mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                style={{
                  backgroundColor: 'var(--ls-teal-soft)',
                  color: 'var(--ls-teal)',
                }}
              >
                <Hash className="h-3 w-3 animate-pulse" />
                Hashing {hashingCount} file{hashingCount > 1 ? 's' : ''}…
              </span>
            )}
          </div>

          {/* Quick Text / Link Drop Composer */}
          <div
            className="mt-3 rounded-xl border p-3"
            style={{
              backgroundColor: 'var(--ls-surface-muted)',
              borderColor: 'var(--ls-border)',
            }}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                <Link2 className="h-3.5 w-3.5" style={{ color: 'var(--ls-teal)' }} />
                Quick Text / Link Drop
              </span>
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Optional filename (e.g. notes.txt)"
                aria-label="Quick drop optional filename"
                className="w-44 rounded-lg border px-2 py-1 text-xs outline-none"
                style={{
                  backgroundColor: 'var(--ls-surface)',
                  borderColor: 'var(--ls-border)',
                  color: 'var(--ls-text)',
                }}
              />
            </div>
            <div className="flex gap-2">
              <textarea
                rows={2}
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                placeholder="Paste a LAN URL, snippet, or note to hash and stage…"
                aria-label="Quick text or link drop content"
                className="min-w-0 flex-1 resize-none rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                style={{
                  backgroundColor: 'var(--ls-surface)',
                  borderColor: 'var(--ls-border)',
                  color: 'var(--ls-text)',
                }}
              />
              <button
                type="button"
                onClick={() => void handleAddQuickDrop()}
                disabled={!quickText.trim()}
                className="self-end rounded-lg px-3 py-2 text-xs font-semibold text-white transition-opacity disabled:opacity-45"
                style={{ backgroundColor: 'var(--ls-teal)' }}
              >
                Stage Drop
              </button>
            </div>
          </div>

          {/* Staged Items with real SHA-256 Checksums */}
          {stagedItems.length > 0 && (
            <div className="mt-3 space-y-2">
              {stagedItems.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2"
                  style={{
                    backgroundColor: 'var(--ls-surface-muted)',
                    borderColor: 'var(--ls-border)',
                  }}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <FileText
                      className="h-4 w-4 shrink-0"
                      style={{ color: 'var(--ls-teal)' }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold">
                        {item.name}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px]">
                        <span style={{ color: 'var(--ls-text-muted)' }}>
                          {formatBytes(item.sizeBytes)} · {item.kind.toUpperCase()}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopySha(item.id, item.sha256)}
                          title={`SHA-256: ${item.sha256}`}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px]"
                          style={{
                            backgroundColor: 'var(--ls-emerald-soft)',
                            color: 'var(--ls-emerald)',
                          }}
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          SHA-256 {formatChecksumBadge(item.sha256)}
                          <Copy className="h-2.5 w-2.5 opacity-75" />
                          {copiedHashId === item.id && <span>Copied</span>}
                        </button>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveStagedItem(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="rounded-md p-1 transition-colors"
                    style={{ color: 'var(--ls-text-muted)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Send Action Footer */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3" style={{ borderColor: 'var(--ls-border)' }}>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <input
                type="text"
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
                placeholder="Optional transfer receipt note…"
                aria-label="Transfer receipt note"
                className="min-w-[180px] flex-1 rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                style={{
                  backgroundColor: 'var(--ls-surface-muted)',
                  borderColor: 'var(--ls-border)',
                  color: 'var(--ls-text)',
                }}
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={pinProtected}
                  onChange={(e) => setPinProtected(e.target.checked)}
                />
                <Lock className="h-3.5 w-3.5" style={{ color: 'var(--ls-amber)' }} />
                <span>Require PIN</span>
              </label>
            </div>

            <button
              type="button"
              onClick={handleSendClick}
              disabled={!selectedPeer || stagedItems.length === 0}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-xs transition-opacity disabled:opacity-45"
              style={{ backgroundColor: 'var(--ls-teal)' }}
            >
              <Send className="h-3.5 w-3.5" />
              {selectedPeer
                ? `Send to ${selectedPeer.deviceModel}${stagedItems.length > 0 ? ` (${formatBytes(stagedBytes)})` : ''}`
                : 'Select Peer'}
            </button>
          </div>
        </section>

        {/* Live Transfer Queue & History */}
        <section
          className="rounded-2xl border p-4 shadow-xs"
          style={{
            backgroundColor: 'var(--ls-surface)',
            borderColor: 'var(--ls-border)',
          }}
          aria-label="Transfer Queue and History"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                Transfer Queue &amp; Verified History
              </h2>
              <p
                className="text-xs"
                style={{ color: 'var(--ls-text-muted)' }}
              >
                Chunked TLS transfer telemetry and SHA-256 verified drop receipts.
              </p>
            </div>
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--ls-surface-muted)',
                color: 'var(--ls-text-muted)',
              }}
            >
              {transfers.length} total
            </span>
          </div>

          <div className="space-y-2.5">
            {transfers.map((tx) => {
              const isActive =
                tx.status === 'queued' || tx.status === 'transferring';
              return (
                <article
                  key={tx.id}
                  className="rounded-xl border p-3"
                  style={{
                    backgroundColor: 'var(--ls-surface-muted)',
                    borderColor: isActive
                      ? 'var(--ls-teal-border)'
                      : 'var(--ls-border)',
                  }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase"
                          style={{
                            backgroundColor:
                              tx.direction === 'send'
                                ? 'var(--ls-teal-soft)'
                                : 'var(--ls-emerald-soft)',
                            color:
                              tx.direction === 'send'
                                ? 'var(--ls-teal)'
                                : 'var(--ls-emerald)',
                          }}
                        >
                          {tx.direction === 'send' ? (
                            <ArrowUpRight className="h-3 w-3" />
                          ) : (
                            <ArrowDownLeft className="h-3 w-3" />
                          )}
                          {tx.direction}
                        </span>
                        <span className="text-xs font-semibold">
                          {tx.peerModel}
                        </span>
                        <span
                          className="text-[11px]"
                          style={{ color: 'var(--ls-text-muted)' }}
                        >
                          ({tx.peerAlias})
                        </span>
                        {tx.source === 'ai-bundle' && (
                          <span
                            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                            style={{
                              backgroundColor: 'var(--ls-teal-soft)',
                              color: 'var(--ls-teal)',
                            }}
                          >
                            <Sparkles className="h-2.5 w-2.5" />
                            AI Bundle
                          </span>
                        )}
                        {tx.pinProtected && (
                          <span
                            className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                            style={{
                              backgroundColor: 'var(--ls-amber-soft)',
                              color: 'var(--ls-amber)',
                            }}
                          >
                            <Lock className="h-2.5 w-2.5" />
                            PIN
                          </span>
                        )}
                      </div>

                      <div
                        className="mt-1 text-xs"
                        style={{ color: 'var(--ls-text)' }}
                      >
                        {tx.items.map((item) => item.name).join(', ')}
                      </div>

                      {tx.note && (
                        <p
                          className="mt-0.5 text-[11px]"
                          style={{ color: 'var(--ls-text-muted)' }}
                        >
                          {tx.note}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-1 text-right">
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase"
                        style={{
                          backgroundColor:
                            tx.status === 'completed'
                              ? 'var(--ls-emerald-soft)'
                              : tx.status === 'cancelled'
                                ? 'var(--ls-rose-soft)'
                                : 'var(--ls-teal-soft)',
                          color:
                            tx.status === 'completed'
                              ? 'var(--ls-emerald)'
                              : tx.status === 'cancelled'
                                ? 'var(--ls-rose)'
                                : 'var(--ls-teal)',
                        }}
                      >
                        {tx.status === 'transferring'
                          ? `${tx.progress}%`
                          : tx.status}
                      </span>
                      <span
                        className="font-mono text-[10px]"
                        style={{ color: 'var(--ls-text-muted)' }}
                      >
                        {formatBytes(tx.totalBytes)} · {tx.speedMbps} MB/s
                        {isActive && tx.etaSeconds > 0
                          ? ` · ETA ${tx.etaSeconds}s`
                          : ''}
                      </span>
                    </div>
                  </div>

                  {/* Live chunked progress bar */}
                  {isActive && (
                    <div className="mt-2.5 flex items-center gap-2">
                      <div
                        className="h-1.5 flex-1 overflow-hidden rounded-full"
                        style={{ backgroundColor: 'var(--ls-border)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.max(6, tx.progress)}%`,
                            backgroundColor: 'var(--ls-teal)',
                          }}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => onCancelTransfer(tx.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium"
                        style={{ color: 'var(--ls-rose)' }}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                    </div>
                  )}

                  {/* Verified SHA-256 footer */}
                  {tx.items[0]?.sha256 && (
                    <div
                      className="mt-2 flex items-center justify-between gap-2 border-t pt-1.5 font-mono text-[10px]"
                      style={{
                        borderColor: 'var(--ls-border)',
                        color: 'var(--ls-text-muted)',
                      }}
                    >
                      <span>
                        SHA-256: {formatChecksumBadge(tx.items[0].sha256)}
                        {tx.items.length > 1
                          ? ` (+${tx.items.length - 1} more)`
                          : ''}
                      </span>
                      <span>{tx.items.length} item{tx.items.length > 1 ? 's' : ''}</span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
