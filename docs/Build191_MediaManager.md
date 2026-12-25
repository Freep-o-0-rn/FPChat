# Build 191 — Media Manager (experimental)

Based on 190.1. `FPMediaManager177.libraryPage` is the shared catalog access path. Existing `FPNetwork171` and encrypted media reader remain responsible for transport. `FPRoomMedia191` owns only the room-information UI and thumbnail lifetimes. Server catalog queries attached media with room membership, hidden/deleted-message filters and composite keyset cursors. No plaintext captions are stored. Voice/checklist tabs navigate to the original message rather than duplicating their interactive owners. The media UI uses 60-item pages, rather than infinite scrolling, to bound mounted thumbnails. Viewer uses a bounded 180-item window; count is a window count, ellipses indicate additional pages. Existing legacy device-ID authentication is unchanged. Direct blob authorization is not redesigned in this release. Double-click and a touch double-tap path use the existing photo interaction; physical double-tap acceptance is outstanding. Original-download means the stored media blob, which may have been compressed during sending. No general document/file or link index is included. Full regression and real mobile testing are required.

Browser tests: `npm run test:191:browser`; CI runs independent 1000/5000/10000-media fixtures plus scroll and photo regressions. Results must be inspected before promotion.

Gallery navigation retains the stage/overlay DOM for the same viewer, and rebinds the affected slots. A new photo resets zoom; metadata hydration keeps the active photo node. The encrypted on-disk cache remains shared, while decrypted URL lifetime is viewer-scoped.

## Browser acceptance — 11.12.2026

Tested commit `9c2507022d9a8988d583c473277f450edfd41507`, actual Node/Express/SQLite and Linux Chromium via [GitHub Actions](https://github.com/Freep-o-0-rn/FPChat/actions/runs/48778596215). All nine jobs passed: three catalog sizes and six targeted existing suites (photo zoom, loading, media cache, native scroll, history, header/keyboard). Catalog fixtures of 1000/5000/10000 records returned 948/4748/9498 visible photo/video entries after excluding audio and hidden/deleted messages, in 16/80/159 pages, without duplicates. This was a synthetic metadata/thumbnail workload, not 10000 different video downloads. Full historical browser run separately [here](https://github.com/Freep-o-0-rn/FPChat/actions/runs/48778882056), not yet completed at time of report. Physical mobile/Safari acceptance is pending. No production deployment or main merge.

## Build 191.1

The media grid uses five columns on mobile and desktop. The viewer, pagination, API and gestures are unchanged. The browser test checks computed grid columns at desktop and mobile viewport sizes.

## Build 191.2

The existing swipe-fix.js recognizer admits a scoped room-media navigation gesture through FPGesture135. It cancels a left-edge touchstart before native navigation, claims rightward horizontal motion, and closes only the room media panel on completion. The chat DOM, room context and scroll owner remain intact. Viewer gestures retain priority. Existing popstate handling is the system Back fallback. Chromium synthetic touch tests verify the application path, not native iOS history behavior.

## Build 191.3

Pinned-message screen and nested confirmation/action overlays participate in the existing edge-back recognizer. FPPinsScreen115 exposes only its top surface and existing close operations. System Back closes one level. An edge touch reserved for navigation cannot schedule the pin long-press menu. A stale pin refresh cannot mutate a replacement view. No scroll-owner changes. Physical iOS system gesture testing is outstanding.
