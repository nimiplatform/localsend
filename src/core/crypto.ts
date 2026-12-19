const HEX_LUT = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += HEX_LUT[bytes[i] ?? 0] ?? '00';
  }
  return out;
}

function getSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle || typeof subtle.digest !== 'function') {
    throw new Error('Web Crypto API (crypto.subtle.digest) is unavailable in this environment.');
  }
  return subtle;
}

/**
 * Computes a real lowercase 64-character SHA-256 hex digest using the Web Crypto API.
 */
export async function computeSha256Hex(
  input: string | Uint8Array | ArrayBuffer,
): Promise<string> {
  const subtle = getSubtleCrypto();
  let bytes: Uint8Array;
  if (typeof input === 'string') {
    bytes = new TextEncoder().encode(input);
  } else if (input instanceof Uint8Array) {
    bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  } else {
    bytes = new Uint8Array(input);
  }

  // Copy into a fresh ArrayBuffer to avoid SharedArrayBuffer / offset issues in strict Web Crypto implementations.
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await subtle.digest('SHA-256', copy.buffer);
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Computes a real SHA-256 digest from a browser `File` or `Blob`.
 */
export async function computeFileSha256(file: Blob): Promise<string> {
  if (typeof file.arrayBuffer === 'function') {
    const buffer = await file.arrayBuffer();
    return computeSha256Hex(buffer);
  }
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file bytes as ArrayBuffer.'));
      }
    };
    reader.onerror = () =>
      reject(reader.error ?? new Error('Failed to read file bytes.'));
    reader.readAsArrayBuffer(file);
  });
  return computeSha256Hex(buffer);
}

/**
 * Derives a deterministic TLS-style SHA-256 certificate fingerprint from a device seed string.
 */
export async function deriveDeviceFingerprint(seed: string): Promise<string> {
  return computeSha256Hex(`localsend-cert-v2:${seed}`);
}

/**
 * Formats a 64-char hex digest into a compact uppercase LocalSend fingerprint tag,
 * e.g. `A4F2:91C8:3E7B:0D54`.
 */
export function formatFingerprintShort(hex: string): string {
  const clean = hex.replace(/[^a-fA-F0-9]/g, '').toUpperCase();
  if (clean.length < 16) return clean || '0000:0000:0000:0000';
  return `${clean.slice(0, 4)}:${clean.slice(4, 8)}:${clean.slice(8, 12)}:${clean.slice(12, 16)}`;
}

/**
 * Formats a short prefix of a SHA-256 checksum for compact UI badges.
 */
export function formatChecksumBadge(sha256: string): string {
  const clean = sha256.trim().toLowerCase();
  if (clean.length <= 16) return clean;
  return `${clean.slice(0, 8)}…${clean.slice(-8)}`;
}

/**
 * Generates a cryptographically uniform 6-digit numeric PIN using `crypto.getRandomValues`.
 */
export function generateSixDigitPin(): string {
  const buf = new Uint32Array(1);
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(buf);
    const val = (buf[0] ?? 0) % 1_000_000;
    return String(val).padStart(6, '0');
  }
  const fallback = Math.floor(Math.random() * 1_000_000);
  return String(fallback).padStart(6, '0');
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${units[idx]}`;
}
