# Build 189.1 — Checklist (experimental branch)

Checklist is a native message type (`checklist` in the wire/DB contract). The title is the encrypted message body; individual item text is separately AES-GCM encrypted by the existing room key. The server stores only encrypted text, stable IDs, item order, access mode, completion metadata and revision. Completion actor is obtained from the existing participant record, never from the request. Metadata is not end-to-end encrypted.

- personal: author marks, adds, edits, removes, reorders.
- shared: all participants mark/unmark; author manages content.
- public: all participants mark/unmark and manage content.
- Only author changes access mode, including after publication.
- All write routes use existing participant/room/block admission. Revision conflicts return 409; the UI reloads and asks the user to repeat the action rather than silently overwrite.
- Existing message deletion removes checklist data through SQLite triggers. Existing message pin flow is intended to remain reusable; verify UI.
- Checklist state is read for mounted messages, refreshed on WS invalidation and reconnect. No permanent client-side checklist item cache or parallel message history.
- Limits: 100 items, 96 KiB serialized item state; UI text input max 1000 characters. Creation requires a title and at least one item. Empty list after deletion is allowed.

## Validation before merging
Run `node scripts/regression189-checklists.cjs`, existing regression suite, and two-client browser tests for creation, editing after publication, permission modes, deletion/pin, reconnection, simultaneous revision conflicts, mobile attachment/dialog behavior, history eviction, and block/closed-room handling. This branch is experimental; full integration and physical-device testing are not claimed.
