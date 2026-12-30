# Build 223 — GIF and expression keyboard

Base: build/222-glass-chat-header.

- Existing provider integration is direct device-to-KLIPY. Opening the catalog and sending a reference are deliberate actions, with no repeated dialog. The Data & Cache setting discloses that KLIPY receives network address and search terms.
- GIF auto-download defaults to ON; this is the existing device-local Data & Cache preference. OFF prevents automatic full GIF loading in chat and permits an explicit load. Local encrypted attachment thumbnails remain on the existing normal thumbnail path. Stickers are independent from the GIF preference. Animation playback remains a separate setting.
- Visible external messages resolve encrypted slugs using short batches, coalescing identical simultaneous lookups. Mounted rows retain only their live metadata; no persistent provider response/file cache or proxy is added. A failed request does not automatically loop; an explicit retry remains available. A previously sent external reference is still provider-dependent.
- Search uses the existing debounce, cancels superseded work and paginates within the panel. Provider attribution remains visible. Sandbox configuration and provider limits remain unchanged.
- Keyboard handoff uses the existing viewport owners to resize the compact slot rather than opening unrelated overlays. A new session in the panel starts on Emoji; sending a GIF/sticker retains the active panel, collapsing full to compact. The separate back action can still close the panel.
- Browser regressions use a deterministic provider fixture; physical iOS/Android keyboard behavior and live KLIPY must be verified on a real device. See scripts/regression223-gif-picker.cjs.
