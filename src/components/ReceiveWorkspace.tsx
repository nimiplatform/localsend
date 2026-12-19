import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Inbox,
  KeyRound,
  QrCode,
  RefreshCw,
  Shield,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import { isValidPin } from '@/core/alias';
import {
  formatBytes,
  formatChecksumBadge,
  formatFingerprintShort,
  generateSixDigitPin,
} from '@/core/crypto';
import { generateDeterministicQrMatrix } from '@/core/qr';
import {
  buildPairingUri,
  exportLocalSendBundle,
  shouldAutoAcceptOffer,
} from '@/core/transfer-engine';
import type {
  IncomingOffer,
  LocalDeviceIdentity,
  LocalSendState,
  QuickSaveMode,
} from '@/core/types';

interface ReceiveWorkspaceProps {
  readonly state: LocalSendState;
  readonly onUpdateIdentity: (patch: Partial<LocalDeviceIdentity>) => void;
  readonly onRegenerateAlias: () => void;
  readonly onAcceptOffer: (offerId: string, pin?: string) => string | null;
  readonly onDeclineOffer: (offerId: string) => void;
  readonly onSimulateIncomingDrop: () => void;
  readonly onImportBundleJson: (rawJson: string) => { readonly ok: boolean; readonly message: string };
}

export const ReceiveWorkspace: React.FC<ReceiveWorkspaceProps> = ({
  state,
  onUpdateIdentity,
  onRegenerateAlias,
  onAcceptOffer,
  onDeclineOffer,
  onSimulateIncomingDrop,
  onImportBundleJson,
}) => {
  const { identity, incomingOffers } = state;
  const [pinDraft, setPinDraft] = useState(identity.pin);
  const [pinError, setPinError] = useState<string | null>(null);
  const [copiedPairing, setCopiedPairing] = useState(false);
  const [offerPins, setOfferPins] = useState<Record<string, string>>({});
  const [offerErrors, setOfferErrors] = useState<Record<string, string>>({});
  const [bundleNotice, setBundleNotice] = useState<{
    readonly ok: boolean;
    readonly message: string;
  } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const pairingUri = useMemo(() => buildPairingUri(identity), [identity]);
  const qrMatrix = useMemo(
    () => generateDeterministicQrMatrix(pairingUri),
    [pairingUri],
  );

  const pendingOffers = incomingOffers.filter((offer) => offer.status === 'pending');

  const handleApplyPin = () => {
    const clean = pinDraft.trim();
    if (!isValidPin(clean)) {
      setPinError('PIN must be exactly 6 numeric digits.');
      return;
    }
    setPinError(null);
    onUpdateIdentity({ pin: clean });
  };

  const handleRandomPin = () => {
    const nextPin = generateSixDigitPin();
    setPinDraft(nextPin);
    setPinError(null);
    onUpdateIdentity({ pin: nextPin });
  };

  const handleCopyPairing = () => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(pairingUri).catch(() => undefined);
    }
    setCopiedPairing(true);
    window.setTimeout(() => setCopiedPairing(false), 1600);
  };

  const handleAcceptClick = (offer: IncomingOffer) => {
    const err = onAcceptOffer(offer.id, offerPins[offer.id]);
    if (err) {
      setOfferErrors((prev) => ({ ...prev, [offer.id]: err }));
    } else {
      setOfferErrors((prev) => {
        const next = { ...prev };
        delete next[offer.id];
        return next;
      });
    }
  };

  const handleExportManifest = () => {
    const bundle = exportLocalSendBundle(state);
    const json = JSON.stringify(bundle, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${identity.alias.toLowerCase().replace(/\s+/g, '-')}.localsend.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setBundleNotice({
      ok: true,
      message: `Exported ${bundle.peers.length} peers and ${bundle.transfers.length} transfers to .localsend.json.`,
    });
  };

  const handleImportFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const text = await file.text();
    const result = onImportBundleJson(text);
    setBundleNotice(result);
  };

  const totalQrDim = qrMatrix.size + qrMatrix.quietZone * 2;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: Receive Mode, PIN Gate & Deterministic Pairing QR */}
      <div className="flex flex-col gap-5 lg:col-span-5">
        <section
          className="rounded-2xl border p-4 shadow-xs"
          style={{
            backgroundColor: 'var(--ls-surface)',
            borderColor: 'var(--ls-border)',
          }}
          aria-label="Receive Mode and Pairing QR"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <QrCode className="h-4 w-4" style={{ color: 'var(--ls-teal)' }} />
                <h2 className="text-sm font-semibold tracking-tight">
                  Receive Mode &amp; LAN Pairing QR
                </h2>
              </div>
              <p
                className="mt-0.5 text-xs"
                style={{ color: 'var(--ls-text-muted)' }}
              >
                Listening as <strong>{identity.alias}</strong> on {identity.ip}:{identity.port}
              </p>
            </div>
            <button
              type="button"
              onClick={onRegenerateAlias}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium"
              style={{
                backgroundColor: 'var(--ls-surface-muted)',
                borderColor: 'var(--ls-border)',
              }}
            >
              <RefreshCw className="h-3 w-3" style={{ color: 'var(--ls-teal)' }} />
              New Alias
            </button>
          </div>

          {/* Deterministic SVG QR Code Matrix */}
          <div className="mt-4 flex flex-col items-center">
            <div
              className="rounded-2xl border p-3 shadow-xs"
              style={{
                backgroundColor: '#ffffff',
                borderColor: 'var(--ls-border-strong)',
              }}
            >
              <svg
                data-testid="ls-pairing-qr-svg"
                viewBox={`0 0 ${totalQrDim} ${totalQrDim}`}
                className="h-44 w-44"
                role="img"
                aria-label={`Deterministic LAN pairing QR code for ${identity.alias}`}
              >
                <rect width={totalQrDim} height={totalQrDim} fill="#ffffff" />
                {qrMatrix.modules.map((row, rIdx) =>
                  row.map((dark, cIdx) =>
                    dark ? (
                      <rect
                        key={`${rIdx}-${cIdx}`}
                        x={cIdx + qrMatrix.quietZone}
                        y={rIdx + qrMatrix.quietZone}
                        width={1}
                        height={1}
                        fill="#0f2422"
                      />
                    ) : null,
                  ),
                )}
              </svg>
            </div>

            <div className="mt-3 flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-[11px]"
              style={{
                backgroundColor: 'var(--ls-surface-muted)',
                borderColor: 'var(--ls-border)',
              }}
            >
              <code className="min-w-0 flex-1 truncate font-mono">
                {pairingUri}
              </code>
              <button
                type="button"
                onClick={handleCopyPairing}
                className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-white"
                style={{ backgroundColor: 'var(--ls-teal)' }}
              >
                {copiedPairing ? (
                  <>
                    <Check className="h-3 w-3" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy URI
                  </>
                )}
              </button>
            </div>

            <div
              className="mt-2 flex w-full items-center justify-between text-[11px]"
              style={{ color: 'var(--ls-text-muted)' }}
            >
              <span>DTLS Fingerprint</span>
              <span className="font-mono">
                {formatFingerprintShort(identity.fingerprint)}
              </span>
            </div>
          </div>

          {/* Quick Save segmented selector */}
          <div className="mt-4 border-t pt-4" style={{ borderColor: 'var(--ls-border)' }}>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold">Quick Save Policy</span>
              <span
                className="text-[11px]"
                style={{ color: 'var(--ls-text-muted)' }}
              >
                Save to {identity.saveFolderLabel}
              </span>
            </div>
            <div
              className="grid grid-cols-3 gap-1.5 rounded-xl p-1"
              style={{ backgroundColor: 'var(--ls-surface-muted)' }}
            >
              {(
                [
                  { id: 'off', label: 'Off' },
                  { id: 'favorites', label: 'Favorites' },
                  { id: 'on', label: 'Always On' },
                ] as readonly { id: QuickSaveMode; label: string }[]
              ).map((option) => {
                const active = identity.quickSave === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdateIdentity({ quickSave: option.id })}
                    className="rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--ls-teal)' : 'transparent',
                      color: active ? '#ffffff' : 'var(--ls-text-muted)',
                    }}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6-Digit PIN Gate */}
          <div className="mt-4 border-t pt-4" style={{ borderColor: 'var(--ls-border)' }}>
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={identity.pinRequired}
                  onChange={(e) =>
                    onUpdateIdentity({ pinRequired: e.target.checked })
                  }
                />
                <KeyRound className="h-3.5 w-3.5" style={{ color: 'var(--ls-amber)' }} />
                <span>Require 6-Digit PIN Gate</span>
              </label>
              <button
                type="button"
                onClick={handleRandomPin}
                className="text-[11px] font-medium"
                style={{ color: 'var(--ls-teal)' }}
              >
                Randomize PIN
              </button>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pinDraft}
                onChange={(e) =>
                  setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                aria-label="6-digit receive PIN"
                className="w-32 rounded-lg border px-3 py-1.5 font-mono text-sm tracking-widest outline-none"
                style={{
                  backgroundColor: 'var(--ls-surface-muted)',
                  borderColor: 'var(--ls-border)',
                  color: 'var(--ls-text)',
                }}
              />
              <button
                type="button"
                onClick={handleApplyPin}
                className="rounded-lg border px-3 py-1.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--ls-surface-muted)',
                  borderColor: 'var(--ls-border-strong)',
                }}
              >
                Save PIN
              </button>
            </div>
            {pinError && (
              <p className="mt-1.5 text-xs" style={{ color: 'var(--ls-rose)' }}>
                {pinError}
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Right: Incoming Approval Inbox & .localsend.json Manifest Portability */}
      <div className="flex flex-col gap-5 lg:col-span-7">
        {/* Incoming Transfer Approval Inbox */}
        <section
          className="rounded-2xl border p-4 shadow-xs"
          style={{
            backgroundColor: 'var(--ls-surface)',
            borderColor: 'var(--ls-border)',
          }}
          aria-label="Incoming Transfer Approval Inbox"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Inbox className="h-4 w-4" style={{ color: 'var(--ls-teal)' }} />
                <h2 className="text-sm font-semibold tracking-tight">
                  Incoming Transfer Approval Inbox
                </h2>
              </div>
              <p
                className="mt-0.5 text-xs"
                style={{ color: 'var(--ls-text-muted)' }}
              >
                Verify sender fingerprint and SHA-256 digests before saving to your device.
              </p>
            </div>
            <button
              type="button"
              onClick={onSimulateIncomingDrop}
              className="rounded-lg border px-2.5 py-1.5 text-xs font-medium"
              style={{
                backgroundColor: 'var(--ls-surface-muted)',
                borderColor: 'var(--ls-border)',
              }}
            >
              Simulate Incoming Drop
            </button>
          </div>

          {pendingOffers.length === 0 ? (
            <div
              className="rounded-xl border border-dashed px-4 py-8 text-center text-xs"
              style={{
                borderColor: 'var(--ls-border-strong)',
                color: 'var(--ls-text-muted)',
              }}
            >
              No pending incoming drops. Waiting on multicast {identity.multicastGroup}:{identity.port}.
            </div>
          ) : (
            <div className="space-y-3">
              {pendingOffers.map((offer) => {
                const autoSaveEligible = shouldAutoAcceptOffer(identity, offer);
                const needsPin =
                  (identity.pinRequired || offer.requiresPin) &&
                  !autoSaveEligible;

                return (
                  <article
                    key={offer.id}
                    className="rounded-xl border p-3.5"
                    style={{
                      backgroundColor: 'var(--ls-surface-muted)',
                      borderColor: 'var(--ls-border)',
                    }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold">
                            {offer.fromModel}
                          </span>
                          <span
                            className="text-xs"
                            style={{ color: 'var(--ls-text-muted)' }}
                          >
                            ({offer.fromAlias} · {offer.fromIp})
                          </span>
                          {offer.isFavorite && (
                            <span
                              className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                              style={{
                                backgroundColor: 'var(--ls-amber-soft)',
                                color: 'var(--ls-amber)',
                              }}
                            >
                              Favorite
                            </span>
                          )}
                          {autoSaveEligible && (
                            <span
                              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                              style={{
                                backgroundColor: 'var(--ls-emerald-soft)',
                                color: 'var(--ls-emerald)',
                              }}
                            >
                              <Shield className="h-2.5 w-2.5" />
                              Quick Save Ready
                            </span>
                          )}
                        </div>
                        <p
                          className="mt-1 text-xs"
                          style={{ color: 'var(--ls-text-muted)' }}
                        >
                          {offer.note}
                        </p>
                      </div>
                      <span
                        className="font-mono text-[10px]"
                        style={{ color: 'var(--ls-text-muted)' }}
                      >
                        {formatFingerprintShort(offer.fromFingerprint)}
                      </span>
                    </div>

                    <div className="mt-2.5 space-y-1">
                      {offer.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
                          style={{
                            backgroundColor: 'var(--ls-surface)',
                            borderColor: 'var(--ls-border)',
                          }}
                        >
                          <span className="font-medium">{item.name}</span>
                          <span
                            className="font-mono text-[10px]"
                            style={{ color: 'var(--ls-text-muted)' }}
                          >
                            {formatBytes(item.sizeBytes)} · SHA-256{' '}
                            {formatChecksumBadge(item.sha256)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      {needsPin ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={offerPins[offer.id] ?? ''}
                            onChange={(e) =>
                              setOfferPins((prev) => ({
                                ...prev,
                                [offer.id]: e.target.value
                                  .replace(/\D/g, '')
                                  .slice(0, 6),
                              }))
                            }
                            placeholder={`PIN (${identity.pin})`}
                            aria-label={`Enter 6-digit PIN for ${offer.fromModel}`}
                            className="w-32 rounded-lg border px-2.5 py-1.5 font-mono text-xs outline-none"
                            style={{
                              backgroundColor: 'var(--ls-surface)',
                              borderColor: 'var(--ls-border-strong)',
                              color: 'var(--ls-text)',
                            }}
                          />
                          <span
                            className="text-[11px]"
                            style={{ color: 'var(--ls-amber)' }}
                          >
                            PIN required
                          </span>
                        </div>
                      ) : (
                        <span
                          className="text-[11px]"
                          style={{ color: 'var(--ls-text-muted)' }}
                        >
                          Total: {formatBytes(offer.totalBytes)}
                        </span>
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onDeclineOffer(offer.id)}
                          className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium"
                          style={{
                            backgroundColor: 'var(--ls-surface)',
                            borderColor: 'var(--ls-border)',
                            color: 'var(--ls-rose)',
                          }}
                        >
                          <X className="h-3.5 w-3.5" />
                          Decline
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAcceptClick(offer)}
                          className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                          style={{ backgroundColor: 'var(--ls-teal)' }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Accept Drop
                        </button>
                      </div>
                    </div>

                    {offerErrors[offer.id] && (
                      <p
                        className="mt-2 flex items-center gap-1 text-xs"
                        style={{ color: 'var(--ls-rose)' }}
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        {offerErrors[offer.id]}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* .localsend.json Manifest Export & Import */}
        <section
          className="rounded-2xl border p-4 shadow-xs"
          style={{
            backgroundColor: 'var(--ls-surface)',
            borderColor: 'var(--ls-border)',
          }}
          aria-label="LocalSend Pairing Bundle Portability"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                Transfer Manifest &amp; Pairing Bundle (`.localsend.json`)
              </h2>
              <p
                className="mt-0.5 text-xs"
                style={{ color: 'var(--ls-text-muted)' }}
              >
                Export or import trusted LAN peers, WebRTC offer hints, and verified transfer history without exposing your 6-digit PIN.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={importInputRef}
                type="file"
                accept=".json,.localsend.json,application/json"
                onChange={(e) => void handleImportFile(e)}
                className="hidden"
                aria-label="Import .localsend.json bundle"
              />
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--ls-surface-muted)',
                  borderColor: 'var(--ls-border-strong)',
                }}
              >
                <Upload className="h-3.5 w-3.5" style={{ color: 'var(--ls-teal)' }} />
                Import Bundle
              </button>
              <button
                type="button"
                onClick={handleExportManifest}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--ls-teal)' }}
              >
                <Download className="h-3.5 w-3.5" />
                Export `.localsend.json`
              </button>
            </div>
          </div>

          {bundleNotice && (
            <div
              className="mt-3 rounded-xl border px-3 py-2 text-xs"
              style={{
                backgroundColor: bundleNotice.ok
                  ? 'var(--ls-emerald-soft)'
                  : 'var(--ls-rose-soft)',
                borderColor: bundleNotice.ok
                  ? 'var(--ls-teal-border)'
                  : 'var(--ls-rose)',
                color: bundleNotice.ok ? 'var(--ls-emerald)' : 'var(--ls-rose)',
              }}
            >
              {bundleNotice.message}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
