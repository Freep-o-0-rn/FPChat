# Build 190 — Scroll Stability (experimental)

Existing FPScroll173 remains sole writer. The position worker uses input intent, a quiet-period fallback (180ms), local snapshots and a 400ms server debounce; it does not use a second scroll writer. ResizeObserver watches mounted message rows and viewport, MutationObserver tracks direct child membership. During native movement no observer compensation is applied. History prepend retains the existing explicit anchor restoration. Server ordering uses a safe integer logical wall-clock version and a deterministic writer tie-break; legacy unversioned writes cannot overwrite versioned state. Local snapshots contain metadata only. Cross-tab ordering is deterministic, but real simultaneous-tab, clock-change, touch inertia and Safari acceptance remain mandatory. No full integration test has been run. Deleted anchor uses surviving neighboring mounted rows for visual compensation; reopening an unavailable persisted anchor may fall back to the server's returned history window. No changes to authentication or message encryption. Existing unread-first behavior is now fallback for rooms without a valid saved position.

## Validation

`npm run test:190:scroll` runs the actual position worker with a deterministic geometry/network fixture containing 1000 rows. 25 assertions passed in an isolated JavaScript runtime. Browser tests on real Node/SQLite/Chromium and physical iOS/Android are still outstanding. The fixture does not measure FPS or RAM. Existing release-specific gates may reject a new build number; this branch does not relax those gates.

Additional isolated geometry checks: 16 page transitions over 1000 variable-height messages, max 300 mounted rows, zero modeled pixel drift. The exact upsert SQL was also executed in an isolated SQLite database: six ordering assertions passed, including delayed and unversioned writes. The real Express/SQLite server and browser were not started.

## Build 190.1

The live mode is updated after explicit owner writes and unclassified position changes without persisting them. Geometry changes during input are compensated at settle before saving. History and deletion capture the live position before DOM mutation. Browser regression results are recorded by CI; physical device behavior is not certified.

Full Chromium acceptance for 190.1: [Build190_1_BrowserAcceptance.md](./Build190_1_BrowserAcceptance.md).
