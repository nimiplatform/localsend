export const LOCALSEND_ADJECTIVES = [
  'Emerald',
  'Amber',
  'Cobalt',
  'Jade',
  'Coral',
  'Clever',
  'Bright',
  'Mystic',
  'Silver',
  'Tidy',
  'Swift',
  'Quiet',
  'Breezy',
  'Solar',
  'Crisp',
  'Velvet',
  'Nordic',
  'Teal',
  'Wise',
  'Kind',
] as const;

export const LOCALSEND_CREATURES_AND_FRUITS = [
  'Penguin',
  'Alpaca',
  'Otter',
  'Heron',
  'Badger',
  'Fox',
  'Mango',
  'Kiwi',
  'Avocado',
  'Finch',
  'Lynx',
  'Citrus',
  'Puffin',
  'Walrus',
  'Lemon',
  'Gecko',
  'Kestrel',
  'Quokka',
  'Papaya',
  'Panda',
] as const;

/**
 * Generates an authentic quirky two-word LocalSend device alias
 * such as "Emerald Penguin" or "Amber Alpaca".
 */
export function generateQuirkyAlias(excludeAlias?: string): string {
  const randomUint = (): number => {
    if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
      const arr = new Uint32Array(1);
      globalThis.crypto.getRandomValues(arr);
      return arr[0] ?? 0;
    }
    return Math.floor(Math.random() * 0xffffffff);
  };

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const adj =
      LOCALSEND_ADJECTIVES[randomUint() % LOCALSEND_ADJECTIVES.length] ?? 'Emerald';
    const noun =
      LOCALSEND_CREATURES_AND_FRUITS[
        randomUint() % LOCALSEND_CREATURES_AND_FRUITS.length
      ] ?? 'Penguin';
    const candidate = `${adj} ${noun}`;
    if (!excludeAlias || candidate !== excludeAlias) {
      return candidate;
    }
  }
  return excludeAlias === 'Emerald Penguin' ? 'Amber Alpaca' : 'Emerald Penguin';
}

/**
 * Validates that a LocalSend receive PIN consists of exactly 6 ASCII digits.
 */
export function isValidPin(pin: string): boolean {
  return /^\d{6}$/.test(pin.trim());
}

/**
 * Normalizes a filename for clean, cross-platform LAN transfer (Windows/macOS/Linux/Android/iOS).
 */
export function normalizeTransferFilename(rawName: string, fallback = 'transfer-drop.txt'): string {
  const trimmed = rawName.trim();
  if (!trimmed) return fallback;

  // Separate extension if present and sensible
  const lastDot = trimmed.lastIndexOf('.');
  const hasExt = lastDot > 0 && lastDot < trimmed.length - 1 && trimmed.length - lastDot <= 12;
  const stemRaw = hasExt ? trimmed.slice(0, lastDot) : trimmed;
  const extRaw = hasExt ? trimmed.slice(lastDot + 1) : '';

  const stem = stemRaw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-._]+|[-._]+$/g, '')
    .toLowerCase()
    .slice(0, 72);

  const ext = extRaw
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 10);

  if (!stem) return fallback;
  return ext ? `${stem}.${ext}` : stem;
}
