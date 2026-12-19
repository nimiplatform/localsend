import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FolderArchive,
  Lock,
  Send,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import type { OrganizedTransferPlan } from '@/core/transfer-engine';
import type { PeerDevice, StagedDropItem } from '@/core/types';
import {
  runTransferOrganizer,
  TRANSFER_ORGANIZER_SLOT_ID,
} from '@/nimi/organizer';
import type { RequireRuntimeFn } from '@/nimi/runtime';

interface TransferOrganizerDrawerProps {
  readonly open: boolean;
  readonly peers: readonly PeerDevice[];
  readonly stagedItems: readonly StagedDropItem[];
  readonly selectedPeerId: string;
  readonly onClose: () => void;
  readonly onQueuePlan: (plan: OrganizedTransferPlan) => Promise<void>;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}

export const SAMPLE_ORGANIZER_PROMPT =
  'Organize "IMG_9042 Final (1).HEIC", "Client Contract Draft v3 FINAL.pdf", and "sprint notes 04-12.txt" for archival backup on NAS Archive with clean kebab-case filenames, PIN protection, and a clear handoff receipt note.';

export const TransferOrganizerDrawer: React.FC<TransferOrganizerDrawerProps> = ({
  open,
  peers,
  stagedItems,
  selectedPeerId,
  onClose,
  onQueuePlan,
  requireRuntimeFn,
}) => {
  const [prompt, setPrompt] = useState('');
  const [running, setRunning] = useState(false);
  const [queueing, setQueueing] = useState(false);
  const [streamedText, setStreamedText] = useState('');
  const [plan, setPlan] = useState<OrganizedTransferPlan | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [queuedNotice, setQueuedNotice] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  if (!open) return null;

  const handleApplySample = () => {
    setPrompt(SAMPLE_ORGANIZER_PROMPT);
    setErrorMessage(null);
  };

  const handleGenerate = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setRunning(true);
    setErrorMessage(null);
    setQueuedNotice(null);
    setStreamedText('');
    setPlan(null);

    const outcome = await runTransferOrganizer({
      prompt,
      peers,
      stagedItems,
      selectedPeerId,
      signal: controller.signal,
      onDelta: (_delta, accumulated) => {
        setStreamedText(accumulated);
      },
      requireRuntimeFn,
    });

    if (abortRef.current === controller) {
      abortRef.current = null;
    }
    setRunning(false);

    if (outcome.status === 'completed') {
      setPlan(outcome.plan);
      setStreamedText(outcome.rawText);
      setErrorMessage(null);
    } else if (outcome.status === 'failed') {
      setErrorMessage(outcome.message);
      if (outcome.partialText) {
        setStreamedText(outcome.partialText);
      }
    } else if (outcome.status === 'cancelled') {
      if (outcome.partialText) {
        setStreamedText(outcome.partialText);
      }
    } else if (outcome.status === 'connection-required') {
      // `<nimi-shell>` opens Nimi Center guidance cleanly; avoid redundant error banners.
      setErrorMessage(null);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRunning(false);
  };

  const handleQueueBundle = async () => {
    if (!plan || queueing) return;
    setQueueing(true);
    try {
      await onQueuePlan(plan);
      setQueuedNotice(
        `Queued "${plan.bundleTitle}" for ${plan.recommendedPeerLabel} with verified SHA-256 checksums.`,
      );
    } finally {
      setQueueing(false);
    }
  };

  return (
    <div
      data-testid="ls-ai-drawer"
      role="dialog"
      aria-label="AI Transfer Organizer"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-lg flex-col border-l shadow-2xl"
      style={{
        backgroundColor: 'var(--ls-surface)',
        borderColor: 'var(--ls-border-strong)',
      }}
    >
      {/* Drawer Header */}
      <div
        className="flex items-start justify-between gap-3 border-b px-5 py-4"
        style={{
          backgroundColor: 'var(--ls-surface-muted)',
          borderColor: 'var(--ls-border)',
        }}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4" style={{ color: 'var(--ls-teal)' }} />
            <h2 className="text-sm font-semibold">
              AI Transfer Organizer &amp; Routing Assistant
            </h2>
          </div>
          <p
            className="mt-1 text-xs"
            style={{ color: 'var(--ls-text-muted)' }}
          >
            Normalize filenames, route drops to the optimal LAN peer, and draft receipt notes on demand.
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <nimi-model-pill slot-id={TRANSFER_ORGANIZER_SLOT_ID} />
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            handleStop();
            onClose();
          }}
          aria-label="Close AI Transfer Organizer"
          className="rounded-lg p-1.5 transition-colors"
          style={{ color: 'var(--ls-text-muted)' }}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {/* Sample prompt chip */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="ls-ai-prompt-input"
              className="text-xs font-semibold"
            >
              Describe your transfer batch or routing goal
            </label>
            <button
              type="button"
              data-testid="ls-ai-sample-btn"
              onClick={handleApplySample}
              className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors"
              style={{
                backgroundColor: 'var(--ls-teal-soft)',
                borderColor: 'var(--ls-teal-border)',
                color: 'var(--ls-teal)',
              }}
            >
              Use sample prompt
            </button>
          </div>
          <textarea
            id="ls-ai-prompt-input"
            data-testid="ls-ai-input"
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g. Clean up these messy filenames and route them to NAS Archive with a handoff receipt note…"
            className="w-full resize-y rounded-xl border px-3 py-2.5 text-xs outline-none"
            style={{
              backgroundColor: 'var(--ls-surface-muted)',
              borderColor: 'var(--ls-border-strong)',
              color: 'var(--ls-text)',
            }}
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span
              className="text-[11px]"
              style={{ color: 'var(--ls-text-muted)' }}
            >
              Context: {peers.length} LAN peers · {stagedItems.length} staged item
              {stagedItems.length === 1 ? '' : 's'}
            </span>
            {running ? (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--ls-rose)' }}
              >
                <Square className="h-3.5 w-3.5" />
                Stop
              </button>
            ) : (
              <button
                type="button"
                data-testid="ls-ai-generate-btn"
                onClick={() => void handleGenerate()}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--ls-teal)' }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Organize Transfer
              </button>
            )}
          </div>
        </div>

        {/* Error banner */}
        {errorMessage && (
          <div
            data-testid="ls-ai-error"
            role="alert"
            className="flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs"
            style={{
              backgroundColor: 'var(--ls-rose-soft)',
              borderColor: 'var(--ls-rose)',
              color: 'var(--ls-rose)',
            }}
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Live streaming indicator */}
        {running && (
          <div
            className="rounded-xl border p-3 text-xs"
            style={{
              backgroundColor: 'var(--ls-surface-muted)',
              borderColor: 'var(--ls-teal-border)',
            }}
          >
            <div className="flex items-center gap-2 font-medium" style={{ color: 'var(--ls-teal)' }}>
              <Sparkles className="h-3.5 w-3.5 animate-pulse" />
              Analyzing LAN peers and normalizing transfer manifest…
            </div>
            {streamedText && (
              <pre
                className="mt-2 max-h-36 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px]"
                style={{ color: 'var(--ls-text-muted)' }}
              >
                {streamedText}
              </pre>
            )}
          </div>
        )}

        {/* Structured Transfer Plan Preview */}
        {plan && (
          <div
            className="space-y-3 rounded-2xl border p-4"
            style={{
              backgroundColor: 'var(--ls-surface-muted)',
              borderColor: 'var(--ls-teal-border)',
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <FolderArchive
                    className="h-4 w-4"
                    style={{ color: 'var(--ls-teal)' }}
                  />
                  <span>{plan.bundleTitle}</span>
                </div>
                <p
                  className="mt-1 text-xs"
                  style={{ color: 'var(--ls-text-muted)' }}
                >
                  Target Peer: <strong>{plan.recommendedPeerLabel}</strong> —{' '}
                  {plan.routingReason}
                </p>
              </div>
              {plan.pinRecommended && (
                <span
                  className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: 'var(--ls-amber-soft)',
                    color: 'var(--ls-amber)',
                  }}
                >
                  <Lock className="h-3 w-3" />
                  PIN Recommended
                </span>
              )}
            </div>

            {/* Normalized filenames */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--ls-text-muted)' }}>
                Normalized Filenames ({plan.files.length})
              </div>
              {plan.files.map((item, idx) => (
                <div
                  key={`${item.normalizedName}-${idx}`}
                  className="rounded-lg border px-2.5 py-2 text-xs"
                  style={{
                    backgroundColor: 'var(--ls-surface)',
                    borderColor: 'var(--ls-border)',
                  }}
                >
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                    <span
                      className="line-through opacity-70"
                      style={{ color: 'var(--ls-text-muted)' }}
                    >
                      {item.originalName}
                    </span>
                    <ArrowRight
                      className="h-3 w-3 shrink-0"
                      style={{ color: 'var(--ls-teal)' }}
                    />
                    <span
                      className="font-semibold"
                      style={{ color: 'var(--ls-teal)' }}
                    >
                      {item.normalizedName}
                    </span>
                    <span
                      className="ml-auto rounded px-1.5 py-0.5 font-sans text-[10px] uppercase"
                      style={{
                        backgroundColor: 'var(--ls-surface-muted)',
                        color: 'var(--ls-text-muted)',
                      }}
                    >
                      {item.category}
                    </span>
                  </div>
                  {item.note && (
                    <p
                      className="mt-1 text-[11px]"
                      style={{ color: 'var(--ls-text-muted)' }}
                    >
                      {item.note}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {/* Receipt note */}
            <div
              className="rounded-lg border px-3 py-2 text-xs"
              style={{
                backgroundColor: 'var(--ls-surface)',
                borderColor: 'var(--ls-border)',
              }}
            >
              <span
                className="block text-[10px] font-semibold uppercase"
                style={{ color: 'var(--ls-text-muted)' }}
              >
                Transfer Receipt Note
              </span>
              <p className="mt-0.5">{plan.receiptNote}</p>
            </div>

            {/* 1-click Queue Organized Transfer Bundle */}
            <button
              type="button"
              data-testid="ls-ai-save-btn"
              disabled={queueing}
              onClick={() => void handleQueueBundle()}
              className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white transition-opacity disabled:opacity-50"
              style={{ backgroundColor: 'var(--ls-teal)' }}
            >
              <Send className="h-3.5 w-3.5" />
              {queueing
                ? 'Computing SHA-256 & Queueing…'
                : 'Queue Organized Transfer Bundle'}
            </button>

            {queuedNotice && (
              <div
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--ls-emerald-soft)',
                  color: 'var(--ls-emerald)',
                }}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{queuedNotice}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
