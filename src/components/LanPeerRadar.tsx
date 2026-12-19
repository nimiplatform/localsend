import React from 'react';
import {
  HardDrive,
  Laptop,
  Radio,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Star,
  Tablet,
  Wifi,
} from 'lucide-react';
import { formatFingerprintShort } from '@/core/crypto';
import type { DeviceType, LocalDeviceIdentity, PeerDevice } from '@/core/types';

interface LanPeerRadarProps {
  readonly identity: LocalDeviceIdentity;
  readonly peers: readonly PeerDevice[];
  readonly selectedPeerId: string;
  readonly scanning: boolean;
  readonly onSelectPeer: (peerId: string) => void;
  readonly onToggleFavorite: (peerId: string) => void;
  readonly onRescan: () => void;
}

function getPeerCoordinates(peer: PeerDevice): { x: number; y: number } {
  const cx = 180;
  const cy = 180;
  const maxRadius = 132;
  const r = Math.max(58, Math.min(maxRadius, peer.radiusRatio * maxRadius));
  const rad = (peer.angleDeg * Math.PI) / 180;
  return {
    x: Number((cx + Math.cos(rad) * r).toFixed(1)),
    y: Number((cy + Math.sin(rad) * r).toFixed(1)),
  };
}

function DeviceIcon({
  type,
  className = 'h-4 w-4',
}: {
  readonly type: DeviceType;
  readonly className?: string;
}) {
  switch (type) {
    case 'mobile':
      return <Smartphone className={className} />;
    case 'tablet':
      return <Tablet className={className} />;
    case 'server':
      return <HardDrive className={className} />;
    default:
      return <Laptop className={className} />;
  }
}

export const LanPeerRadar: React.FC<LanPeerRadarProps> = ({
  identity,
  peers,
  selectedPeerId,
  scanning,
  onSelectPeer,
  onToggleFavorite,
  onRescan,
}) => {
  const selectedPeer =
    peers.find((peer) => peer.id === selectedPeerId) ?? peers[0] ?? null;

  return (
    <section
      className="flex flex-col rounded-2xl border p-4 shadow-xs"
      style={{
        backgroundColor: 'var(--ls-surface)',
        borderColor: 'var(--ls-border)',
      }}
      aria-label="LAN Peer Discovery Radar"
    >
      {/* Radar header */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Radio
              className="h-4 w-4"
              style={{ color: 'var(--ls-teal)' }}
            />
            <h2 className="text-sm font-semibold tracking-tight">
              LAN Peer Discovery Radar
            </h2>
          </div>
          <p
            className="mt-0.5 text-xs"
            style={{ color: 'var(--ls-text-muted)' }}
          >
            Multicast {identity.multicastGroup} · TLS :{identity.port} ·{' '}
            {peers.filter((p) => p.online).length} nearby devices
          </p>
        </div>
        <button
          type="button"
          onClick={onRescan}
          className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors"
          style={{
            backgroundColor: 'var(--ls-surface-muted)',
            borderColor: 'var(--ls-border)',
            color: 'var(--ls-text)',
          }}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`}
            style={{ color: 'var(--ls-teal)' }}
          />
          {scanning ? 'Scanning…' : 'Scan LAN'}
        </button>
      </div>

      {/* Interactive SVG Radar */}
      <div
        className="relative flex items-center justify-center overflow-hidden rounded-xl border p-2"
        style={{
          backgroundColor: 'var(--ls-radar-bg)',
          borderColor: 'var(--ls-border)',
        }}
      >
        <svg
          data-testid="ls-radar-svg"
          viewBox="0 0 360 360"
          className="h-72 w-full max-w-[340px] select-none"
          role="img"
          aria-label="Interactive LocalSend LAN Peer Discovery Radar"
        >
          <defs>
            <radialGradient id="ls-sweep-grad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--ls-teal)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--ls-teal)" stopOpacity="0.02" />
            </radialGradient>
          </defs>

          {/* Concentric range rings */}
          <circle
            cx="180"
            cy="180"
            r="148"
            fill="none"
            stroke="var(--ls-radar-ring)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
          <circle
            cx="180"
            cy="180"
            r="106"
            fill="none"
            stroke="var(--ls-radar-ring)"
            strokeWidth="1"
          />
          <circle
            cx="180"
            cy="180"
            r="64"
            fill="none"
            stroke="var(--ls-radar-ring)"
            strokeWidth="1"
          />

          {/* Crosshair axes */}
          <line
            x1="180"
            y1="26"
            x2="180"
            y2="334"
            stroke="var(--ls-radar-ring)"
            strokeWidth="0.8"
            opacity="0.7"
          />
          <line
            x1="26"
            y1="180"
            x2="334"
            y2="180"
            stroke="var(--ls-radar-ring)"
            strokeWidth="0.8"
            opacity="0.7"
          />

          {/* Rotating radar sweep sector */}
          <path
            d="M 180 180 L 180 32 A 148 148 0 0 1 284 76 Z"
            fill="url(#ls-sweep-grad)"
            className="ls-radar-sweep"
          />

          {/* Pulsing center beacon */}
          <circle
            cx="180"
            cy="180"
            r="26"
            fill="none"
            stroke="var(--ls-teal)"
            strokeWidth="1.5"
            className="ls-radar-pulse"
          />

          {/* Signal links to every peer (highlighted for active target) */}
          {peers.map((peer) => {
            const pos = getPeerCoordinates(peer);
            const isSelected = peer.id === selectedPeerId;
            return (
              <line
                key={`link-${peer.id}`}
                x1="180"
                y1="180"
                x2={pos.x}
                y2={pos.y}
                stroke={isSelected ? 'var(--ls-teal)' : 'var(--ls-radar-ring)'}
                strokeWidth={isSelected ? 2.4 : 1.1}
                strokeDasharray={isSelected ? '6 3' : '2 4'}
                opacity={isSelected ? 0.95 : 0.65}
              />
            );
          })}

          {/* Center local device hub */}
          <g aria-label={`This device: ${identity.alias}`}>
            <circle
              cx="180"
              cy="180"
              r="22"
              fill="var(--ls-teal)"
              opacity="0.16"
            />
            <circle
              cx="180"
              cy="180"
              r="14"
              fill="var(--ls-teal)"
              stroke="var(--ls-surface)"
              strokeWidth="2.5"
            />
            <circle cx="180" cy="180" r="4.5" fill="#ffffff" />
            <text
              x="180"
              y="214"
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="var(--ls-text)"
            >
              {identity.alias}
            </text>
          </g>

          {/* Interactive Peer Nodes */}
          {peers.map((peer) => {
            const pos = getPeerCoordinates(peer);
            const isSelected = peer.id === selectedPeerId;
            return (
              <g
                key={peer.id}
                role="button"
                tabIndex={0}
                data-testid={`ls-radar-peer-${peer.id}`}
                aria-label={`Select target peer ${peer.deviceModel} (${peer.alias})`}
                aria-pressed={isSelected}
                onClick={() => onSelectPeer(peer.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelectPeer(peer.id);
                  }
                }}
                style={{ cursor: 'pointer' }}
              >
                {isSelected && (
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r="23"
                    fill="var(--ls-teal)"
                    opacity="0.18"
                  />
                )}
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={isSelected ? 17 : 14}
                  fill={isSelected ? 'var(--ls-teal)' : 'var(--ls-surface)'}
                  stroke={isSelected ? 'var(--ls-teal-bright)' : 'var(--ls-teal)'}
                  strokeWidth={isSelected ? 2.5 : 1.75}
                />
                {/* Online status dot */}
                <circle
                  cx={pos.x + 11}
                  cy={pos.y - 11}
                  r="4"
                  fill={peer.online ? 'var(--ls-emerald)' : 'var(--ls-text-muted)'}
                  stroke="var(--ls-surface)"
                  strokeWidth="1.5"
                />
                {/* Short glyph inside node */}
                <text
                  x={pos.x}
                  y={pos.y + 3.5}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="700"
                  fill={isSelected ? '#ffffff' : 'var(--ls-teal)'}
                >
                  {peer.deviceType === 'mobile'
                    ? 'PH'
                    : peer.deviceType === 'tablet'
                      ? 'TB'
                      : peer.deviceType === 'server'
                        ? 'NS'
                        : 'PC'}
                </text>
                {/* Peer label */}
                <text
                  x={pos.x}
                  y={pos.y + 29}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight={isSelected ? '700' : '600'}
                  fill="var(--ls-text)"
                >
                  {peer.deviceModel}
                </text>
                <text
                  x={pos.x}
                  y={pos.y + 40}
                  textAnchor="middle"
                  fontSize="8.5"
                  fill="var(--ls-text-muted)"
                >
                  {peer.alias} · {peer.latencyMs}ms
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Nearby peer quick list */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {peers.map((peer) => {
          const isSelected = peer.id === selectedPeerId;
          return (
            <div
              key={peer.id}
              className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-all"
              style={{
                backgroundColor: isSelected
                  ? 'var(--ls-teal-soft)'
                  : 'var(--ls-surface-muted)',
                borderColor: isSelected
                  ? 'var(--ls-teal-border)'
                  : 'var(--ls-border)',
              }}
            >
              <button
                type="button"
                onClick={() => onSelectPeer(peer.id)}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
              >
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                  style={{
                    backgroundColor: isSelected
                      ? 'var(--ls-teal)'
                      : 'var(--ls-surface)',
                    color: isSelected ? '#ffffff' : 'var(--ls-teal)',
                  }}
                >
                  <DeviceIcon type={peer.deviceType} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold">
                    {peer.deviceModel}
                  </div>
                  <div
                    className="truncate text-[11px]"
                    style={{ color: 'var(--ls-text-muted)' }}
                  >
                    {peer.alias} · {peer.ip}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onToggleFavorite(peer.id)}
                aria-label={
                  peer.favorite
                    ? `Remove ${peer.deviceModel} from favorites`
                    : `Mark ${peer.deviceModel} as favorite`
                }
                className="rounded-md p-1 transition-colors"
                style={{
                  color: peer.favorite
                    ? 'var(--ls-amber)'
                    : 'var(--ls-text-muted)',
                }}
              >
                <Star
                  className="h-3.5 w-3.5"
                  fill={peer.favorite ? 'currentColor' : 'none'}
                />
              </button>
            </div>
          );
        })}
      </div>

      {/* Selected peer TLS fingerprint footer */}
      {selectedPeer && (
        <div
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
          style={{
            backgroundColor: 'var(--ls-surface-muted)',
            borderColor: 'var(--ls-border)',
          }}
        >
          <div className="flex items-center gap-1.5">
            <ShieldCheck
              className="h-3.5 w-3.5"
              style={{ color: 'var(--ls-emerald)' }}
            />
            <span className="font-medium">Target: {selectedPeer.deviceModel}</span>
            <span style={{ color: 'var(--ls-text-muted)' }}>
              ({selectedPeer.protocol.toUpperCase()} {selectedPeer.ip}:{selectedPeer.port})
            </span>
          </div>
          <div
            className="flex items-center gap-1 font-mono text-[11px]"
            style={{ color: 'var(--ls-text-muted)' }}
          >
            <Wifi className="h-3 w-3" style={{ color: 'var(--ls-teal)' }} />
            <span>{formatFingerprintShort(selectedPeer.fingerprint)}</span>
          </div>
        </div>
      )}
    </section>
  );
};
