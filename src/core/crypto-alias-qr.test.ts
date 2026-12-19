import { describe, expect, it } from 'vitest';
import {
  generateQuirkyAlias,
  isValidPin,
  normalizeTransferFilename,
} from './alias';
import {
  computeFileSha256,
  computeSha256Hex,
  deriveDeviceFingerprint,
  formatBytes,
  formatChecksumBadge,
  formatFingerprintShort,
  generateSixDigitPin,
} from './crypto';
import { generateDeterministicQrMatrix } from './qr';

describe('Web Crypto SHA-256 & fingerprint utilities', () => {
  it('computes exact NIST SHA-256 vectors via crypto.subtle.digest', async () => {
    const abcHash = await computeSha256Hex('abc');
    expect(abcHash).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );

    const emptyHash = await computeSha256Hex('');
    expect(emptyHash).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });

  it('computes real SHA-256 digest from Blob/File bytes', async () => {
    const blob = new Blob(['localsend-zero-cloud'], { type: 'text/plain' });
    const blobDigest = await computeFileSha256(blob);
    const strDigest = await computeSha256Hex('localsend-zero-cloud');
    expect(blobDigest).toBe(strDigest);
    expect(blobDigest).toMatch(/^[0-9a-f]{64}$/);
  });

  it('derives deterministic device fingerprints and formats badges', async () => {
    const fp1 = await deriveDeviceFingerprint('emerald-penguin-53317');
    const fp2 = await deriveDeviceFingerprint('emerald-penguin-53317');
    expect(fp1).toBe(fp2);
    expect(formatFingerprintShort(fp1)).toMatch(
      /^[0-9A-F]{4}:[0-9A-F]{4}:[0-9A-F]{4}:[0-9A-F]{4}$/,
    );
    expect(formatChecksumBadge(fp1)).toBe(`${fp1.slice(0, 8)}…${fp1.slice(-8)}`);
  });

  it('generates valid 6-digit PINs and formats byte counts', () => {
    for (let i = 0; i < 10; i += 1) {
      const pin = generateSixDigitPin();
      expect(isValidPin(pin)).toBe(true);
    }
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.00 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.00 MB');
  });
});

describe('Quirky alias generator, PIN & filename normalization', () => {
  it('generates two-word LocalSend aliases and avoids repeating the current alias', () => {
    const next = generateQuirkyAlias('Emerald Penguin');
    expect(next.split(' ').length).toBe(2);
    expect(next).not.toBe('Emerald Penguin');
  });

  it('validates 6-digit numeric PINs strictly', () => {
    expect(isValidPin('482910')).toBe(true);
    expect(isValidPin('000001')).toBe(true);
    expect(isValidPin('12345')).toBe(false);
    expect(isValidPin('12345a')).toBe(false);
    expect(isValidPin('1234567')).toBe(false);
  });

  it('normalizes messy cross-platform filenames cleanly', () => {
    expect(normalizeTransferFilename('IMG_9042 Final (1).HEIC')).toBe(
      'img_9042-final-1.heic',
    );
    expect(normalizeTransferFilename('Client: Contract / Draft?.PDF')).toBe(
      'client-contract-draft.pdf',
    );
    expect(normalizeTransferFilename('   ', 'fallback.txt')).toBe('fallback.txt');
  });
});

describe('Deterministic SVG QR matrix generator', () => {
  it('produces identical matrices for identical payloads and changes on payload mutation', () => {
    const uri1 = 'localsend://pair?alias=Emerald+Penguin&port=53317&pin=open';
    const uri2 = 'localsend://pair?alias=Amber+Alpaca&port=53317&pin=required';
    const qrA = generateDeterministicQrMatrix(uri1);
    const qrB = generateDeterministicQrMatrix(uri1);
    const qrC = generateDeterministicQrMatrix(uri2);

    expect(qrA.size).toBe(29);
    expect(qrA.payloadHash).toBe(qrB.payloadHash);
    expect(qrA.modules).toEqual(qrB.modules);
    expect(qrA.payloadHash).not.toBe(qrC.payloadHash);

    // Top-left 7x7 finder pattern outer ring and inner 3x3 square must be dark
    expect(qrA.modules[0]![0]).toBe(true);
    expect(qrA.modules[3]![3]).toBe(true);
    expect(qrA.modules[1]![1]).toBe(false);
    // Quiet separator around finder must be light
    expect(qrA.modules[7]![0]).toBe(false);
    // Top-right & bottom-left finder centers must be dark
    expect(qrA.modules[3]![qrA.size - 4]).toBe(true);
    expect(qrA.modules[qrA.size - 4]![3]).toBe(true);
  });
});
