import type {
  NimiLocalAppTextMessage,
  NimiLocalAppTextTurnEvent,
  NimiLocalAppTextTurnInput,
} from '@nimiplatform/sdk/app';
import { normalizeTransferFilename } from '@/core/alias';
import type {
  OrganizedFilePlanItem,
  OrganizedTransferPlan,
} from '@/core/transfer-engine';
import type { PeerDevice, StagedDropItem } from '@/core/types';
import {
  isNimiConnectionRequiredResult,
  registerActiveNimiOperation,
  requireNimiRuntime,
  type NimiRequireRuntimeBlockedResult,
  type RequireRuntimeFn,
} from './runtime';

export const TRANSFER_ORGANIZER_SLOT_ID = 'transfer_organizer';
export const TRANSFER_ORGANIZER_MAX_TOKENS = 2048;

export type TransferOrganizerOutcome =
  | {
      readonly status: 'completed';
      readonly rawText: string;
      readonly plan: OrganizedTransferPlan;
    }
  | { readonly status: 'cancelled'; readonly partialText: string }
  | {
      readonly status: 'connection-required';
      readonly blocked: NimiRequireRuntimeBlockedResult;
    }
  | {
      readonly status: 'failed';
      readonly message: string;
      readonly partialText: string;
    };

export function buildTransferOrganizerMessages(options: {
  readonly prompt: string;
  readonly peers: readonly PeerDevice[];
  readonly stagedItems: readonly StagedDropItem[];
  readonly selectedPeerId?: string;
}): readonly NimiLocalAppTextMessage[] {
  const peerSummary = options.peers
    .map(
      (p) =>
        `- id="${p.id}" | model="${p.deviceModel}" | alias="${p.alias}" | type=${p.deviceType} | favorite=${p.favorite} | online=${p.online} | latency=${p.latencyMs}ms`,
    )
    .join('\n');

  const stagedSummary =
    options.stagedItems.length > 0
      ? options.stagedItems
          .map(
            (item) =>
              `- "${item.name}" (${item.kind}, ${item.sizeBytes} bytes, sha256=${item.sha256.slice(0, 12)})`,
          )
          .join('\n')
      : '(no files currently staged; infer filenames from the user request)';

  const systemText = [
    'You are the LocalSend AI Transfer Organizer.',
    'Organize the user drop into clean, cross-platform normalized filenames, pick the best target peer from the available LAN peers, decide if a 6-digit PIN is recommended, and write a concise transfer receipt note.',
    'Respond with ONLY a valid JSON object matching this exact schema:',
    '{',
    '  "bundleTitle": "short bundle title",',
    '  "recommendedPeerId": "one of the peer ids listed below",',
    '  "recommendedPeerLabel": "peer model name",',
    '  "routingReason": "concise reason why this peer fits",',
    '  "pinRecommended": false,',
    '  "receiptNote": "1-2 sentence transfer receipt note",',
    '  "files": [',
    '    { "originalName": "raw filename", "normalizedName": "clean-lowercase-filename.ext", "category": "docs|media|archive|code|notes", "note": "short note" }',
    '  ]',
    '}',
    'Return valid JSON only without extra commentary.',
  ].join('\n');

  const userText = [
    'Available Nearby LAN Peers:',
    peerSummary || '(none)',
    '',
    `Currently Selected Peer ID: ${options.selectedPeerId ?? 'none'}`,
    '',
    'Currently Staged Items:',
    stagedSummary,
    '',
    `User Transfer Request: ${options.prompt.trim().slice(0, 1600)}`,
  ].join('\n');

  return [
    { role: 'system', text: systemText },
    { role: 'user', text: userText },
  ];
}

function tryExtractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const candidates: string[] = [];

  const fenceMatch = trimmed.match(/```(?:json)?\s*\r?\n([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    candidates.push(fenceMatch[1].trim());
  }

  candidates.push(trimmed);

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Try next JSON extraction candidate.
    }
  }
  return null;
}

function matchTargetPeer(
  rawId: unknown,
  rawLabel: unknown,
  peers: readonly PeerDevice[],
  fallbackPeerId?: string,
): { readonly id: string; readonly label: string } {
  const idText = typeof rawId === 'string' ? rawId.trim().toLowerCase() : '';
  const labelText = typeof rawLabel === 'string' ? rawLabel.trim().toLowerCase() : '';

  const exactId = peers.find((p) => p.id.toLowerCase() === idText);
  if (exactId) return { id: exactId.id, label: exactId.deviceModel };

  const byLabel = peers.find(
    (p) =>
      (labelText &&
        (p.deviceModel.toLowerCase().includes(labelText) ||
          labelText.includes(p.deviceModel.toLowerCase()) ||
          p.alias.toLowerCase().includes(labelText))) ||
      (idText &&
        (p.deviceModel.toLowerCase().includes(idText) ||
          p.alias.toLowerCase().includes(idText))),
  );
  if (byLabel) return { id: byLabel.id, label: byLabel.deviceModel };

  const fallback =
    peers.find((p) => p.id === fallbackPeerId) ?? peers[0];
  if (fallback) return { id: fallback.id, label: fallback.deviceModel };
  return {
    id: idText || 'peer-local',
    label: typeof rawLabel === 'string' && rawLabel.trim() ? rawLabel.trim() : 'Nearby Peer',
  };
}

/**
 * Strictly parses structured JSON produced by the AI Transfer Organizer into a
 * validated `OrganizedTransferPlan`. Returns `null` for empty or malformed output
 * (never fakes success).
 */
export function parseTransferOrganizerResponse(
  rawText: string,
  peers: readonly PeerDevice[],
  fallbackPeerId?: string,
): OrganizedTransferPlan | null {
  const obj = tryExtractJsonObject(rawText);
  if (!obj) return null;

  const bundleTitle =
    typeof obj.bundleTitle === 'string' && obj.bundleTitle.trim()
      ? obj.bundleTitle.trim().slice(0, 96)
      : '';
  const receiptNote =
    typeof obj.receiptNote === 'string' && obj.receiptNote.trim()
      ? obj.receiptNote.trim().slice(0, 280)
      : '';

  if (!bundleTitle || !receiptNote) {
    return null;
  }

  if (!Array.isArray(obj.files) || obj.files.length === 0) {
    return null;
  }

  const files: OrganizedFilePlanItem[] = [];
  for (let i = 0; i < obj.files.length && files.length < 16; i += 1) {
    const entry = obj.files[i];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const rec = entry as Record<string, unknown>;
    const rawOriginal =
      typeof rec.originalName === 'string' ? rec.originalName.trim() : '';
    const rawNormalized =
      typeof rec.normalizedName === 'string' ? rec.normalizedName.trim() : '';
    if (!rawOriginal && !rawNormalized) continue;

    const normalizedName = normalizeTransferFilename(
      rawNormalized || rawOriginal,
      `drop-item-${files.length + 1}.txt`,
    );
    const category =
      typeof rec.category === 'string' && rec.category.trim()
        ? rec.category.trim().toLowerCase().slice(0, 24)
        : 'files';
    const note =
      typeof rec.note === 'string' && rec.note.trim()
        ? rec.note.trim().slice(0, 120)
        : undefined;

    files.push({
      originalName: rawOriginal || normalizedName,
      normalizedName,
      category,
      ...(note ? { note } : {}),
    });
  }

  if (files.length === 0) {
    return null;
  }

  const target = matchTargetPeer(
    obj.recommendedPeerId,
    obj.recommendedPeerLabel,
    peers,
    fallbackPeerId,
  );
  const routingReason =
    typeof obj.routingReason === 'string' && obj.routingReason.trim()
      ? obj.routingReason.trim().slice(0, 220)
      : `Best available LAN peer (${target.label}) for this drop.`;

  return {
    bundleTitle,
    recommendedPeerId: target.id,
    recommendedPeerLabel: target.label,
    routingReason,
    files,
    receiptNote,
    pinRecommended: Boolean(obj.pinRecommended),
  };
}

/**
 * Invokes the optional `transfer_organizer` (`text.generate`) model slot on demand.
 * Gates with `requireNimiRuntime({ feature: 'AI Transfer Organizer', slotId: 'transfer_organizer' })`
 * (omitting `action`) and streams text generation with `maxTokens: 2048`.
 */
export async function runTransferOrganizer(options: {
  readonly prompt: string;
  readonly peers: readonly PeerDevice[];
  readonly stagedItems: readonly StagedDropItem[];
  readonly selectedPeerId?: string;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}): Promise<TransferOrganizerOutcome> {
  const cleanPrompt = options.prompt.trim();
  if (!cleanPrompt) {
    return {
      status: 'failed',
      message: 'Enter a transfer description or click the sample chip first.',
      partialText: '',
    };
  }

  const requireFn = options.requireRuntimeFn ?? requireNimiRuntime;
  const runtime = await requireFn({
    feature: 'AI Transfer Organizer',
    slotId: TRANSFER_ORGANIZER_SLOT_ID,
    ...(options.signal ? { signal: options.signal } : {}),
  });

  if (isNimiConnectionRequiredResult(runtime) || !runtime.ok) {
    return { status: 'connection-required', blocked: runtime };
  }

  const { scope } = runtime;
  if (scope.signal.aborted || options.signal?.aborted) {
    return { status: 'cancelled', partialText: '' };
  }

  const messages = buildTransferOrganizerMessages({
    prompt: cleanPrompt,
    peers: options.peers,
    stagedItems: options.stagedItems,
    selectedPeerId: options.selectedPeerId,
  });

  let cancelled = false;
  let cancelStreamFn: (() => Promise<void>) | null = null;
  const triggerCancel = () => {
    if (cancelled) return;
    cancelled = true;
    void cancelStreamFn?.().catch(() => undefined);
  };

  const unregister = registerActiveNimiOperation(triggerCancel);
  options.signal?.addEventListener('abort', triggerCancel, { once: true });
  scope.signal.addEventListener('abort', triggerCancel, { once: true });

  let accumulated = '';
  try {
    const turnInput: NimiLocalAppTextTurnInput = {
      selection: { slotId: TRANSFER_ORGANIZER_SLOT_ID },
      messages: [...messages],
      maxTokens: TRANSFER_ORGANIZER_MAX_TOKENS,
      temperature: 0.3,
    };

    const stream = await scope.client.ai.text.streamTurn(turnInput);
    cancelStreamFn = () => stream.cancel();

    if (cancelled || scope.signal.aborted || options.signal?.aborted) {
      await stream.cancel().catch(() => undefined);
      return { status: 'cancelled', partialText: accumulated };
    }

    for await (const event of stream as AsyncIterable<NimiLocalAppTextTurnEvent>) {
      if (cancelled || scope.signal.aborted || options.signal?.aborted) {
        await stream.cancel().catch(() => undefined);
        return { status: 'cancelled', partialText: accumulated };
      }

      if (event.type === 'delta' && event.text) {
        accumulated += event.text;
        options.onDelta?.(event.text, accumulated);
      } else if (event.type === 'failed') {
        const hint = event.actionHint ? ` (${event.actionHint})` : '';
        return {
          status: 'failed',
          message: `${event.reasonCode || 'AI Transfer Organizer request failed'}${hint}`,
          partialText: accumulated,
        };
      } else if (event.type === 'completed') {
        const plan = parseTransferOrganizerResponse(
          accumulated,
          options.peers,
          options.selectedPeerId,
        );
        if (!plan) {
          return {
            status: 'failed',
            message:
              'Model response did not contain a valid organized transfer plan JSON.',
            partialText: accumulated,
          };
        }
        return {
          status: 'completed',
          rawText: accumulated.trim(),
          plan,
        };
      }
    }

    if (cancelled) {
      return { status: 'cancelled', partialText: accumulated };
    }

    const plan = parseTransferOrganizerResponse(
      accumulated,
      options.peers,
      options.selectedPeerId,
    );
    if (!plan) {
      return {
        status: 'failed',
        message:
          'Model finished without returning a valid organized transfer plan JSON.',
        partialText: accumulated,
      };
    }

    return {
      status: 'completed',
      rawText: accumulated.trim(),
      plan,
    };
  } catch (error) {
    if (cancelled || scope.signal.aborted || options.signal?.aborted) {
      return { status: 'cancelled', partialText: accumulated };
    }
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : String(error),
      partialText: accumulated,
    };
  } finally {
    unregister();
    options.signal?.removeEventListener('abort', triggerCancel);
    scope.signal?.removeEventListener('abort', triggerCancel);
  }
}
