# FPChat 221 — stickers, GIF and expression panel

Base: stable 220.2 (`fix/220.2-draft-composer`). This feature uses the existing room context, text/media sending, media history, encryption, forwarding permission, draft and navigation owners. It does not deploy or replace the old chat runtime.

## Implemented
- Independent back control and unread badge; a glass identity panel, avatar on the right. Chat info, refresh and menu retain their handlers.
- GIF/sticker/emoji picker: remembered tab/scroll, compact and expanded modes, keyboard switch, header gesture, Back/Escape, message draft retained. Emoji insertion, recents, categories, limited initial emoji vocabulary, skin-tone selector for supported gestures.
- GIF: direct KLIPY search, trending, pagination, categories, recent/favorites, independently managed personal GIFs; opt-in for external network requests. Original GIF and animated WebP accepted for uploads; video-to-GIF conversion (up to 4 sec, 256px, 10 fps).
- Stickers: registered accounts can create their own sets and assets. Guests can view/send accessible sets, add existing sets to device-local collection, but cannot create/upload. Titles, covers, tags, recent/favorites, shares by link and catalog search/sort. Desktop drag order and mobile up/down fallback.
- Mini editor: local border-connected color segmentation, alpha smoothing, eraser/restore, rotate, numeric crop, undo. No external image-processing service; transparency and unconstrained aspect ratio. Manipulation is static-image only; uploaded animation bytes are preserved.
- Chat rendering: no standard message bubble, compact timestamp/receipts, encrypted image attachment with a versioned caption marker; standard media/reply/reactions/forward/delete/pin path. Create sticker from accessible photo, save a received sticker/GIF when forwarding is allowed, open an accessible set/favorite. Existing download and original media path remains.
- Public catalog: private, link-only, moderated public. Initial public release and updates require approval; immutable approved snapshots. Approval/rejection/removal, reports and audit, account staff step-up required; own moderation denied. Revoked/deleted packs stop new library access; earlier chat attachments independent of library.
- File headers, dimensions, size, animations' structure/bounds/frame and duration budgets, account quotas, session checks; existing encrypted chat transport remains. No arbitrary SVG.
- Animation lazy display, stop/revoke URLs offscreen/room exit, existing thumbnail path; no external GIF proxy, re-host or cache. Existing message cache is reused. Personal reusable library uses authenticated server storage, not end-to-end encryption at rest.
- Existing settings, themes and build/version labels.

## KLIPY sandbox
Set the following server environment variables (e.g. local ignored .env):
- `FPCHAT_KLIPY_CLIENT_KEY` — browser-safe integration key provided by the provider.
- `FPCHAT_KLIPY_SANDBOX=1` — configuration/status indicator for this test key.

Never commit credentials or use a server secret as the browser key. The configured key is deliberately returned to the client: provider's documented direct API integration must use a public client credential. See [getting started](https://docs.klipy.com/getting-started) and current provider integration terms. Search and media requests go directly from the device to KLIPY. Provider can see query terms, a generated provider customer ID, and network address. Only the encrypted slug crosses the chat server; the receiving user must explicitly load it. Provider availability may change, unlike locally sent encrypted media. Local GIFs remain independent. Sandbox not for production. This build does not claim provider approval for a production integration.

## Verification
`npm run test:221` invokes the moderation unit, actual Chromium browser suite and existing 220.2 regressions. Use the project's normal Playwright browser or `BROWSER_EXECUTABLE_PATH`.
- New module moderation tests: private/link/public states, staff gate, stale review, immutable release, revoke, reports and audit.
- Browser tests: account vs guest, cross-account ACL, upload, subscription, static editor + GIF encoder, panel/full/back, send encrypted sticker while preserving draft; KLIPY response mocked for network-contract test. Real sandbox request attempted, returned Failed to fetch in this environment.
- Past targeted suites 220.2, 220.1, 220, 214, 219, 207, 209, 216, 217, 210-security-server, 216.1, 191-media-browser, 193.1-push-open-browser and build-label passed.

## Acceptance gaps
- Physical iOS/Android/PWA/device QA, live production or sandbox service validation, full performance benchmarks and exhaustive prior-version regression still required.
- The initial editor is not AI cutout; animated video/background/multi-frame editing beyond preserving imported animation or short video conversion is not implemented.
- Initial emoji set/search is partial; standard tone choice on supported gesture entries only. No custom/animated emoji.
- External GIF favorites/recents and picker preference are device-local; user-owned sets and marks are server-account scoped. Library synchronization occurs when refreshed/reopened, not a separate live socket protocol. GIF provider previews require network; no provider caching.
- Older clients show the versioned marker as an ordinary caption or text. No forced migration of existing encrypted messages.
- No new server-side image decoding or malware scanner; header/structure checks are not equivalent to complete binary validation. The reusable personal library is access-controlled, not E2EE. The existing encrypted chat attachments and message text remain encrypted.
- Production approval and any provider-required policy/content-filtering/analytics integration need verification using the real provider account and current agreement before rollout.
