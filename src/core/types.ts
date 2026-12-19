export type DeviceType = 'desktop' | 'mobile' | 'tablet' | 'server' | 'web';

export type QuickSaveMode = 'off' | 'favorites' | 'on';

export type ThemePreference = 'light' | 'dark';

export interface LocalDeviceIdentity {
  readonly alias: string;
  readonly deviceModel: string;
  readonly deviceType: DeviceType;
  readonly ip: string;
  readonly port: number;
  readonly multicastGroup: string;
  readonly protocolVersion: string;
  readonly fingerprint: string;
  readonly pin: string;
  readonly pinRequired: boolean;
  readonly quickSave: QuickSaveMode;
  readonly saveFolderLabel: string;
}

export interface PeerDevice {
  readonly id: string;
  readonly alias: string;
  readonly deviceModel: string;
  readonly deviceType: DeviceType;
  readonly ip: string;
  readonly port: number;
  readonly protocol: 'https' | 'http';
  readonly fingerprint: string;
  readonly online: boolean;
  readonly favorite: boolean;
  readonly latencyMs: number;
  readonly angleDeg: number;
  readonly radiusRatio: number;
  readonly lastSeenAt: string;
}

export type DropItemKind = 'file' | 'text' | 'link';

export interface StagedDropItem {
  readonly id: string;
  readonly name: string;
  readonly originalName?: string;
  readonly kind: DropItemKind;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly textContent?: string;
  readonly sha256: string;
  readonly checksumStatus: 'hashing' | 'verified';
  readonly addedAt: string;
}

export type TransferStatus =
  | 'queued'
  | 'transferring'
  | 'completed'
  | 'declined'
  | 'cancelled';

export interface TransferRecord {
  readonly id: string;
  readonly direction: 'send' | 'receive';
  readonly peerId: string;
  readonly peerAlias: string;
  readonly peerModel: string;
  readonly items: readonly StagedDropItem[];
  readonly totalBytes: number;
  readonly transferredBytes: number;
  readonly progress: number;
  readonly speedMbps: number;
  readonly etaSeconds: number;
  readonly status: TransferStatus;
  readonly pinProtected: boolean;
  readonly note?: string;
  readonly source: 'manual' | 'incoming' | 'ai-bundle';
  readonly createdAt: string;
  readonly completedAt?: string;
}

export interface IncomingOffer {
  readonly id: string;
  readonly fromPeerId: string;
  readonly fromAlias: string;
  readonly fromModel: string;
  readonly fromDeviceType: DeviceType;
  readonly fromIp: string;
  readonly fromFingerprint: string;
  readonly isFavorite: boolean;
  readonly items: readonly StagedDropItem[];
  readonly totalBytes: number;
  readonly requiresPin: boolean;
  readonly note: string;
  readonly receivedAt: string;
  readonly status: 'pending' | 'accepted' | 'declined';
}

export interface LocalSendState {
  readonly version: 1;
  readonly identity: LocalDeviceIdentity;
  readonly peers: readonly PeerDevice[];
  readonly selectedPeerId: string;
  readonly stagedItems: readonly StagedDropItem[];
  readonly transfers: readonly TransferRecord[];
  readonly incomingOffers: readonly IncomingOffer[];
  readonly theme: ThemePreference;
}

export interface PairingManifestBundle {
  readonly schema: 'localsend.nimi.bundle.v1';
  readonly exportedAt: string;
  readonly pairingUri: string;
  readonly webrtcOfferSummary: {
    readonly iceCandidateHint: string;
    readonly dtlsFingerprint: string;
    readonly protocolVersion: string;
  };
  readonly device: Omit<LocalDeviceIdentity, 'pin'> & {
    readonly pinProtected: boolean;
  };
  readonly peers: readonly PeerDevice[];
  readonly transfers: readonly TransferRecord[];
}
