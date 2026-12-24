> **Independent Nimi adaptation** of [localsend/localsend](https://github.com/localsend/localsend)
>
> Nimi maintains this unofficial fork. No upstream endorsement is implied. [Report issues with this version to Nimi](https://github.com/nimiplatform/nimi/issues).
>
> Upstream maintainers are welcome to take over the integration. We honor requests to remove it even when the license allows continued use. [Adaptation policy](https://github.com/nimiplatform/nimi/blob/main/OPEN_SOURCE_ADAPTATIONS.md) · [ecosystem@nimi.ai](mailto:ecosystem@nimi.ai)

# LocalSend (Nimi v2 Standalone Adaptation)

Zero-cloud, local-first **LAN Transfer & Encrypted Drop Studio** adapted from upstream [localsend/localsend](https://github.com/localsend/localsend) (baseline commit `c9c3e3f`, Apache-2.0 License) for Nimi (`managed-web` + `web`).

## Features

- **LAN Peer Discovery Radar & Send Queue**: Quirky LocalSend device alias generator (*Emerald Penguin*, *Amber Alpaca*, etc.) + TLS `:53317` fingerprint header, interactive SVG radar displaying nearby peers (*MacBook Studio*, *Pixel 9 Pro*, *Living Room Tablet*, *NAS Archive*), drag-and-drop file picker + Quick Text/Link composer, real Web Crypto `SHA-256` checksum computation (`crypto.subtle.digest`), and chunked transfer progress/speed/ETA simulation.
- **Receive Mode, Pairing QR & `.localsend.json` Portability**: Quick Save (`Off` / `Favorites` / `On`), 6-digit PIN gate, deterministic SVG QR-code matrix generator for LAN pairing/WebRTC offer payloads, incoming transfer approval inbox, and `.localsend.json` manifest export/import.
- **On-Demand AI Transfer Organizer (`transfer_organizer`)**: Slide-over drawer hosting `<nimi-model-pill slot-id="transfer_organizer">` that normalizes filenames, recommends a target peer, drafts a receipt note, and stages the organized bundle into the Send/History queue in one click.
- **Cross-App Integration (`io.github.nimiplatform.localsend.transfers.v1`)**: Passively exposes read-only `transfers.list_peers` and `transfers.list_history` when connected to Nimi Runtime.

## Development

```bash
pnpm install
pnpm exec nimi-app sync
pnpm run dev:web        # http://127.0.0.1:4529
pnpm run typecheck
pnpm test
pnpm run build
pnpm run build:web
pnpm exec nimi-app check --json
pnpm exec nimi-app pack --target desktop-universal --json
```

## License & Attribution

Licensed under the **Apache License 2.0** — see [LICENSE](./LICENSE). Adapted from upstream [LocalSend](https://github.com/localsend/localsend) by Tien Nam Do and contributors.
