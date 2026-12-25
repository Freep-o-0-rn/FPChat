# Build 192.2 — List reorder

One shared pointer-capture handle implementation inside FPChecklist189; the existing FPGesture135 arbitrates touch/pen. Reorder rows locally while dragging; capture the draft on release or send one existing revision-checked PATCH move for published lists. Cancel on pointercancel, lost capture, layer/room replacement, Escape or blur. Failed published moves roll back the optimistic DOM if still current; revision conflicts use existing refresh. Only the handle disables touch panning. Long draft dialogs scroll locally, chat auto-scroll requests existing FPScroll173.write (no new chat scroll writer). Keyboard arrows on the handle are an accessibility alternative. Database, encryption, permissions and scroll controller unchanged. Physical mobile touch remains an acceptance test.

## Build 192.3

The previous native Chromium touch test reached the actual handle and obtained pointer capture but subsequently received pointercancel. The chat stylesheet's `.chat-view .messages .msg *` pan-y selector had higher specificity than the original handle rule. The fix overrides pan-y only for the handle in a message. The control order is edit / handle / delete, with themed red delete background and border; draft order is input / handle / delete. Normal chat panning is retained. Tests assert the computed touch-action and control order before real touch input.
