# LocalSend — Zero-Cloud LAN Transfer & Encrypted Drop Studio

LocalSend is a local-first, zero-cloud file and text transfer studio inspired by the open-source LocalSend protocol (`TLS :53317`, multicast `224.0.0.167`). Inspect nearby LAN peers on an interactive discovery radar, compute real Web Crypto `SHA-256` checksums on local files and drops, manage Quick Save and 6-digit PIN receive rules, generate deterministic LAN pairing QR codes, export and import portable `.localsend.json` manifests, and optionally organize multi-file drops with the on-demand AI Transfer Organizer.

## First Steps

1. **Explore the LAN Peer Radar & Send Queue — 100% offline** — LocalSend opens immediately with your local device identity (quirky alias such as **Emerald Penguin**, TLS port `53317`, and SHA-256 certificate fingerprint) surrounded by nearby LAN peers (**MacBook Studio**, **Pixel 9 Pro**, **Living Room Tablet**, and **NAS Archive**). No sign-in or cloud relay is required.
2. **Stage Files or Quick Text Drops with Real `SHA-256` Checksums** — Click any device on the interactive radar to target it, drag and drop local files (or click to pick files) or compose a quick text/link drop. Every file and text drop is hashed locally in your browser with the Web Crypto API (`crypto.subtle.digest('SHA-256', ...)`) before entering the chunked transfer queue with live progress, throughput, and ETA telemetry.
3. **Configure Receive Mode, Pairing QR & Approval Inbox** — Switch to **Receive** to toggle **Quick Save** (`Off`, `Favorites Only`, or `On`), enable or edit the 6-digit PIN gate, display your deterministic LAN pairing QR matrix, approve or decline incoming transfer offers, and export or import `.localsend.json` transfer manifests.

## On-Demand AI Transfer Organizer (Nimi Runtime)

Click **AI Organizer** in the top bar whenever you want AI assistance cleaning up a batch of filenames, choosing the best nearby destination peer, and drafting a transfer receipt note:

- Uses the optional `transfer_organizer` (`text.generate`) model slot, selectable via the model pill inside the drawer.
- Accepts a natural-language description or pre-fills a realistic sample scenario, then proposes normalized cross-platform filenames, a recommended LAN peer route, PIN protection advice, and a drop receipt note.
- Click **Queue Organized Transfer Bundle** to compute its `SHA-256` manifest digest and stage the bundle directly into your Send/History queue.

If Nimi is not connected or no model is configured for `transfer_organizer`, requesting generation opens Nimi Center to guide connection or model selection while keeping all local peers, staged drops, receive preferences, and transfer history intact.

## Cross-App Transfer Integration

When connected to Nimi Runtime, LocalSend passively provides the read-only integration `io.github.nimiplatform.localsend.transfers.v1` with two operations:

- `transfers.list_peers` — Returns the local device alias/port and discovered nearby LAN peers (model, device type, IP, port, favorite flag, online state, and short certificate fingerprint) without exposing the 6-digit receive PIN.
- `transfers.list_history` — Returns recent send and receive transfer records with filenames, byte sizes, `SHA-256` digests, target peer aliases, and transfer status.

## Data Handling & Storage

- Device identity, quirky alias, receive preferences, peer roster, staged items, incoming inbox offers, and transfer history are stored locally in browser storage (`localStorage`).
- File `SHA-256` digests and pairing QR matrices are computed entirely on-device using standard browser Web Crypto APIs.
- LocalSend makes zero direct external network requests and collects zero telemetry. Only explicit, user-triggered invocations of **AI Organizer** send your prompt and peer/file summary to your configured Nimi Runtime model slot.

## Limitations

- This standalone local-first web studio runs inside the browser sandbox without raw UDP multicast (`224.0.0.167`) or native OS TLS socket servers (`:53317`). LAN peer discovery, chunked transfer telemetry, and incoming drop approvals are modeled locally in the workspace alongside real local file reading, real Web Crypto `SHA-256` hashing, and portable `.localsend.json` bundle exchange.

## Help & Upstream Project

- [Nimi fork](https://github.com/nimiplatform/localsend) · [Report an issue](https://github.com/nimiplatform/nimi/issues)
- Upstream LocalSend project (Apache-2.0 License): https://github.com/localsend/localsend
- Official LocalSend protocol documentation: https://github.com/localsend/protocol
