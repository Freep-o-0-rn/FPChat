/* Build 111: stable isolated multiple-message selection layer.
   Uses the existing Build 108 delete API; does not replace message transport,
   unread/read, lazy history, scroll coordinator or swipe/reply logic. */
(() => {
  const ROOT = '.message-context-root';
  const MENU = '.message-context-menu';
  const COPY = '.message-context-copy';
  const MESSAGE = '#messages .bubble-wrap.msg:not(.system-event-wrap),.fp-g230-feed .fp-g230-message[data-message230]:not([data-deleted230])';
  const MESSAGE_LOCAL = '.bubble-wrap.msg:not(.system-event-wrap),.fp-g230-message[data-message230]:not([data-deleted230]):not(.message-context-copy)';
  const VIEW='.chat-view,.fp-g230-shell[data-group-chat230]';
  const feed=()=>document.querySelector('#messages,.fp-g230-feed');
  const MODE_CLASS = 'fp-message-selection-open';
  const VIEW_CLASS = 'fp-selection-mode';
  const EDGE_BACK_PX = 32;
  const EDGE_BACK_TRIGGER_PX = 78;
  const MOVE_CANCEL_PX = 12;

  let selection = null;
  let touchGesture = null;
  let suppressClickUntil = 0;

  function numericId(value) {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  }

  function currentRoomId() {
    try { const group=window.FPGroups230?.activeId();if(group)return 'group230:'+group;return String(typeof state !== 'undefined' ? state?.roomId || '' : ''); } catch { return ''; }
  }

  function currentDeviceId(roomId = currentRoomId()) {
    if (!roomId || typeof STORAGE === 'undefined') return '';
    try { return String(STORAGE.get(STORAGE.roomState(roomId))?.deviceId || '').trim(); } catch { return ''; }
  }

  function messageId(el) {
    return numericId(el?.dataset?.message230 || el?.dataset?.messageId || el?.dataset?.id);
  }

  function messageElement(id) {
    if (!id) return null;
    return [...document.querySelectorAll(MESSAGE)].find((el) => messageId(el) === Number(id)) || null;
  }

  function isSelectableMessage(el) {
    return Boolean(
      el?.matches?.(MESSAGE_LOCAL) &&
      feed()?.contains(el) &&
      messageId(el)
    );
  }

  function closeContext(root = document.querySelector(ROOT)) {
    const backdrop = root?.querySelector('.message-context-backdrop');
    if (backdrop) {
      backdrop.click();
      return;
    }
    root?.remove();
    document.body.classList.remove('message-context-open');
  }

  function createActionButton() {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'message-context-action fp-message-select-action';
    button.dataset.fpMessageAction = 'select';
    button.innerHTML = '<span class="message-context-action-icon" aria-hidden="true">✓</span><span>Выбрать</span>';
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const root = button.closest(ROOT);
      const clone = root?.querySelector(COPY);
      const id = messageId(clone);
      if (!id || !clone || clone.classList.contains('system-event-wrap')) return;
      const mine = clone.classList.contains('mine');
      closeContext(root);
      requestAnimationFrame(() => startSelection(id, mine));
    });
    return button;
  }

  function decorateContext(root) {
    if (!(root instanceof Element) || selection || root.dataset.fpGroup230) return;
    const menu = root.querySelector(MENU);
    const clone = root.querySelector(COPY);
    if (!menu || !clone || !messageId(clone) || clone.classList.contains('system-event-wrap')) return;

    let select = menu.querySelector('[data-fp-message-action="select"]');
    if (!select) {
      select = createActionButton();
      menu.appendChild(select);
    }

    const remove = menu.querySelector('[data-fp-message-action="delete"]');
    if (remove && select.nextElementSibling !== remove) menu.insertBefore(select, remove);
  }

  function syncMessageVisual(el) {
    if (!selection || !isSelectableMessage(el)) return;
    const id = messageId(el);
    const selected = Boolean(id && selection.ids.has(id));
    el.classList.toggle('message-selection-selected', selected);
    el.querySelector(':scope > .message-selection-check')?.classList.toggle('selected', selected);
  }

  function ensureCheck(el) {
    if (!isSelectableMessage(el)) return;
    let check = el.querySelector(':scope > .message-selection-check');
    if (!check) {
      check = document.createElement('span');
      check.className = 'message-selection-check';
      check.setAttribute('aria-hidden', 'true');
      check.innerHTML = '<span class="message-selection-check-mark">✓</span>';
      el.appendChild(check);
    }
    syncMessageVisual(el);
  }

  function decorateMessages(root = document) {
    if (!selection) return;
    if (root instanceof Element && isSelectableMessage(root)) ensureCheck(root);
    root.querySelectorAll?.(MESSAGE_LOCAL).forEach((el) => { if (isSelectableMessage(el)) ensureCheck(el); });
  }

  function selectionCountLabel(count) {
    return `Выбрано ${count}`;
  }

  function ensureTopBar() {
    if (!selection) return null;
    const header = document.querySelector('.chat-view .chat-header,.fp-g230-shell[data-group-chat230] .chat-header');
    if (!header) return null;
    let bar = header.querySelector(':scope > .message-selection-topbar');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'message-selection-topbar';
      bar.innerHTML = '<button type="button" class="message-selection-close" aria-label="Отменить выбор">×</button><div class="message-selection-count">Выбрано 0</div><button type="button" class="message-selection-cancel">Отмена</button>';
      header.appendChild(bar);
      bar.querySelector('.message-selection-close')?.addEventListener('click', exitSelection);
      bar.querySelector('.message-selection-cancel')?.addEventListener('click', exitSelection);
    }
    return bar;
  }

  function ensureBottomBar() {
    if (!selection) return null;
    const form = document.querySelector('#sendForm,#groupSendForm230');
    const host = form?.parentElement;
    if (!form || !host) return null;
    let bar = host.querySelector(':scope > .message-selection-bottombar');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'message-selection-bottombar';
      bar.innerHTML = '<button type="button" class="message-selection-delete" aria-label="Удалить выбранные сообщения"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l1 2h4v2H4V5h4l1-2Zm-2 6h10l-1 12H8L7 9Zm3 2v7h2v-7h-2Zm4 0v7h2v-7h-2Z"/></svg><span>Удалить</span></button>';
      if(window.FPForward214){
        const forward=document.createElement('button');forward.type='button';forward.className='message-selection-forward214';
        forward.innerHTML=window.FPForward214.svg('forward')+'<span>Переслать</span>';
        forward.onclick=async()=>{
          if(!selection||selection.busy)return;
          const current=selection,id=current.roomId,ids=[...current.ids];
          if(!ids.length||ids.some(mid=>!window.FPForward214.canForward(id,mid,messageElement(mid))))return;
          forward.disabled=true;const ok=await window.FPForward214.eligible(id,ids);
          if(selection!==current)return;
          if(!ok||ids.length!==current.ids.size||!ids.every(mid=>current.ids.has(mid))){
            forward.disabled=false;
            const status=bar.querySelector('.fp-forward215-selection-status')||document.createElement('small');
            status.className='fp-forward215-selection-status';status.setAttribute('role','status');status.textContent='Некоторые сообщения нельзя пересылать.';bar.append(status);return;
          }
          exitSelection();void window.FPForward214.pick(id,ids);
        };
        bar.prepend(forward);
      }
      host.insertBefore(bar, form);
      bar.querySelector('.message-selection-delete')?.addEventListener('click', openBulkDeleteDialog);
    }
    return bar;
  }

  function groupOf(roomId){return roomId.startsWith('group230:')?roomId.slice('group230:'.length):null;}
  function groupCanDelete(current){
    const group=groupOf(current.roomId);
    return !!group&&current.ids.size>0&&[...current.ids].every(id=>window.FPGroups230?.canDeleteSelected(group,id));
  }
  function updateBars() {
    if (!selection) return;
    const count = selection.ids.size;
    const top = ensureTopBar();
    const bottom = ensureBottomBar();
    const countEl = top?.querySelector('.message-selection-count');
    const label = selectionCountLabel(count);
    if (countEl && countEl.textContent !== label) countEl.textContent = label;
    const deleteButton = bottom?.querySelector('.message-selection-delete');
    const disabled = count === 0 || selection.busy;
    if(deleteButton)deleteButton.disabled=disabled||Boolean(groupOf(selection.roomId)&&!groupCanDelete(selection));
    const forward=bottom?.querySelector('.message-selection-forward214');
    if(forward)forward.disabled=disabled||[...selection.ids].some(mid=>!window.FPForward214.canForward(selection.roomId,mid,messageElement(mid)));
  }

  function updateAllVisuals() {
    if (!selection) return;
    decorateMessages(document);
    document.querySelectorAll(MESSAGE).forEach(syncMessageVisual);
    updateBars();
  }

  function startSelection(id, mine) {
    const roomId = currentRoomId();
    const numeric = numericId(id);
    const original = messageElement(numeric);
    if (!roomId || !numeric || !original) return;
    if (selection) exitSelection();

    selection = {
      roomId,
      ids: new Set([numeric]),
      mineById: new Map([[numeric, Boolean(mine)]]),
      busy: false
    };

    document.body.classList.add(MODE_CLASS);
    document.querySelector(VIEW)?.classList.add(VIEW_CLASS);
    updateAllVisuals();
  }

  function closeBulkDeleteDialog() {
    document.querySelector('.message-selection-delete-overlay')?.remove();
  }

  function removeSelectionUi() {
    document.body.classList.remove(MODE_CLASS);
    document.querySelector(VIEW)?.classList.remove(VIEW_CLASS);
    document.querySelectorAll('.message-selection-topbar,.message-selection-bottombar').forEach((el) => el.remove());
    document.querySelectorAll('.message-selection-check').forEach((el) => el.remove());
    document.querySelectorAll('.message-selection-selected').forEach((el) => el.classList.remove('message-selection-selected'));
    closeBulkDeleteDialog();
  }

  function exitSelection() {
    if (!selection) return;
    selection = null;
    touchGesture = null;
    removeSelectionUi();
  }

  function toggleMessage(el) {
    if (!selection || !isSelectableMessage(el) || selection.busy) return;
    const id = messageId(el);
    if (!id) return;
    if (selection.ids.has(id)) {
      selection.ids.delete(id);
      selection.mineById.delete(id);
    } else {
      selection.ids.add(id);
      selection.mineById.set(id, el.classList.contains('mine'));
    }
    syncMessageVisual(el);
    updateBars();
    navigator.vibrate?.(7);
  }

  function russianMessages(count) {
    const n10 = count % 10;
    const n100 = count % 100;
    if (n10 === 1 && n100 !== 11) return 'сообщение';
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return 'сообщения';
    return 'сообщений';
  }

  function openBulkDeleteDialog() {
    if (!selection || selection.busy || selection.ids.size === 0) return;
    const group=groupOf(selection.roomId);if(group&&!groupCanDelete(selection))return;
    closeBulkDeleteDialog();
    const ids = [...selection.ids];
    const allMine = ids.every((id) => selection.mineById.get(id) === true);
    const count = ids.length;
    const overlay = document.createElement('div');
    overlay.className = 'message-delete-overlay message-selection-delete-overlay';
    overlay.innerHTML = `<div class="message-delete-dialog" role="dialog" aria-modal="true" aria-labelledby="messageSelectionDeleteTitle"><div class="message-delete-title" id="messageSelectionDeleteTitle">Удалить ${count} ${russianMessages(count)}?</div><div class="message-delete-text">${group?'Выбранные сообщения будут удалены у всех участников группы.':allMine ? 'Выберите, где удалить выбранные сообщения.' : 'Среди выбранных есть чужие сообщения, поэтому удалить их можно только у себя.'}</div><div class="message-delete-actions">${group?'':'<button type="button" data-selection-delete-scope="self">Удалить у меня</button>'}${group||allMine ? '<button type="button" class="danger" data-selection-delete-scope="all">Удалить у всех</button>' : ''}<button type="button" class="cancel" data-selection-delete-cancel>Отмена</button></div></div>`;
    document.body.appendChild(overlay);
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay && !selection?.busy) closeBulkDeleteDialog();
    });
    overlay.querySelector('[data-selection-delete-cancel]')?.addEventListener('click', () => {
      if (!selection?.busy) closeBulkDeleteDialog();
    });
    overlay.querySelectorAll('[data-selection-delete-scope]').forEach((button) => {
      button.addEventListener('click', () => {
        const scope = button.dataset.selectionDeleteScope === 'all' ? 'all' : 'self';
        void performBulkDelete(scope, overlay);
      });
    });
  }

  async function deleteOne(roomId, deviceId, id, scope) {
    const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/messages/${id}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId, scope })
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok) throw new Error(data?.error || 'delete failed');
    return data;
  }

  async function performBulkDelete(scope, overlay) {
    if (!selection || selection.busy) return;
    const current = selection;
    const roomId = current.roomId;
    const group=groupOf(roomId),deviceId=group?'':currentDeviceId(roomId);
    if(group?scope!=='all'||!groupCanDelete(current):!deviceId)return;
    const ids = [...current.ids];
    if (!ids.length) return;
    if (!group && scope === 'all' && !ids.every((id) => current.mineById.get(id) === true)) return;

    current.busy = true;
    overlay?.querySelectorAll('button').forEach((button) => { button.disabled = true; });
    updateBars();
    const failed = [];

    for (const id of ids) {
      try {
        if(group){if(selection!==current||currentRoomId()!==roomId)break;await window.FPGroups230.deleteSelected(group,id);}else await deleteOne(roomId, deviceId, id, scope);
        if (selection === current) {
          current.ids.delete(id);
          current.mineById.delete(id);
        }
      } catch {
        failed.push(id);
      }
    }

    if (selection !== current) return;
    current.busy = false;
    closeBulkDeleteDialog();

    if (!failed.length) {
      exitSelection();
      return;
    }

    updateAllVisuals();
    alert(`Не удалось удалить ${failed.length} ${russianMessages(failed.length)}. Проверьте соединение и попробуйте ещё раз.`);
  }

  function handleSelectionTouchStart(event) {
    if (!selection || event.touches?.length !== 1) return;
    try {
      const manager = window.FPGesture135;
      if (manager && manager.currentLayer(event, event.target) !== 'selection') return;
    } catch { return; }
    const messages = feed();
    if (!messages?.contains(event.target)) return;
    const touch = event.touches[0];
    // Build 192: the central edge recognizer owns Back; retain ordinary selection taps/scroll.
    if(window.FPBack192&&touch.clientX<=EDGE_BACK_PX){touchGesture=null;return;}
    const message = event.target?.closest?.(MESSAGE_LOCAL);
    touchGesture = {
      message: isSelectableMessage(message) ? message : null,
      startX: touch.clientX,
      startY: touch.clientY,
      lastX: touch.clientX,
      lastY: touch.clientY,
      moved: false,
      edgeBack: touch.clientX <= EDGE_BACK_PX
    };
    event.stopImmediatePropagation();
  }

  function handleSelectionTouchMove(event) {
    if (!selection || !touchGesture || event.touches?.length !== 1) return;
    const touch = event.touches[0];
    touchGesture.lastX = touch.clientX;
    touchGesture.lastY = touch.clientY;
    const dx = touch.clientX - touchGesture.startX;
    const dy = touch.clientY - touchGesture.startY;
    if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) touchGesture.moved = true;
    if (touchGesture.edgeBack && dx > 10 && Math.abs(dx) > Math.abs(dy) && event.cancelable) event.preventDefault();
    event.stopImmediatePropagation();
  }

  function handleSelectionTouchEnd(event) {
    if (!selection || !touchGesture) return;
    const gesture = touchGesture;
    touchGesture = null;
    const dx = gesture.lastX - gesture.startX;
    const dy = gesture.lastY - gesture.startY;

    if (gesture.edgeBack && dx >= EDGE_BACK_TRIGGER_PX && Math.abs(dx) > Math.abs(dy) * 1.1) {
      if (event.cancelable) event.preventDefault();
      event.stopImmediatePropagation();
      suppressClickUntil = Date.now() + 500;
      exitSelection();
      return;
    }

    if (!gesture.moved && gesture.message) {
      if (event.cancelable) event.preventDefault();
      event.stopImmediatePropagation();
      suppressClickUntil = Date.now() + 500;
      toggleMessage(gesture.message);
      return;
    }

    event.stopImmediatePropagation();
  }

  document.addEventListener('touchstart', handleSelectionTouchStart, { capture: true, passive: true });
  document.addEventListener('touchmove', handleSelectionTouchMove, { capture: true, passive: false });
  document.addEventListener('touchend', handleSelectionTouchEnd, { capture: true, passive: false });
  document.addEventListener('touchcancel', (event) => {
    if (!selection || !touchGesture) return;
    touchGesture = null;
    event.stopImmediatePropagation();
  }, { capture: true, passive: true });

  document.addEventListener('contextmenu', (event) => {
    if (!selection) return;
    const message = event.target?.closest?.(MESSAGE_LOCAL);
    if (!isSelectableMessage(message)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  document.addEventListener('click', (event) => {
    if (!selection) return;
    const message = event.target?.closest?.(MESSAGE_LOCAL);
    if (!isSelectableMessage(message)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (Date.now() < suppressClickUntil) return;
    toggleMessage(message);
  }, true);

  document.addEventListener('keydown', (event) => {
    if (!selection || event.key !== 'Escape') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    exitSelection();
  }, true);

  if (window.FPDOM173?.on) {
    window.FPDOM173.on('context', 'mounted', ({ node }) => decorateContext(node));
    window.FPDOM173.on('message', 'mounted', ({ node }) => {
      if (selection && isSelectableMessage(node)) ensureCheck(node);
    });
    window.FPDOM173.on('message', 'unmounted', ({ node }) => {
      if (node.dataset.fpEvicted174) return; // Window eviction keeps the selection's ids.
      if (!selection || !isSelectableMessage(node)) return;
      const id = messageId(node);
      if (!id || !selection.ids.has(id)) return;
      queueMicrotask(() => {
        if (!selection || messageElement(id)) return;
        selection.ids.delete(id);
        selection.mineById.delete(id);
        updateBars();
      });
    });
    window.FPDOM173.on('chat', 'unmounted', () => {
      if (!selection) return;
      queueMicrotask(() => {
        if (selection && (currentRoomId() !== selection.roomId || !document.querySelector(VIEW))) exitSelection();
      });
    });
  } else {
    const observer = new MutationObserver((records) => {
      let selectionChanged = false;

      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue;
          if (node.matches(ROOT)) decorateContext(node);
          node.querySelectorAll?.(ROOT).forEach(decorateContext);
          const root = node.closest?.(ROOT);
          if (root) decorateContext(root);

          if (selection) {
            if (isSelectableMessage(node)) ensureCheck(node);
            node.querySelectorAll?.(MESSAGE_LOCAL).forEach((el) => { if (isSelectableMessage(el)) ensureCheck(el); });
          }
        }

        if (!selection) continue;
        for (const node of record.removedNodes) {
          if (!(node instanceof Element)) continue;
          const candidates = [];
          if (node.matches?.(MESSAGE_LOCAL)) candidates.push(node);
          node.querySelectorAll?.(MESSAGE_LOCAL).forEach((el) => candidates.push(el));
          for (const el of candidates) {
            const id = messageId(el);
            if (el.dataset.fpEvicted174 || !id || !selection.ids.has(id) || messageElement(id)) continue;
            selection.ids.delete(id);
            selection.mineById.delete(id);
            selectionChanged = true;
          }
        }
      }

      if (!selection) return;
      if (currentRoomId() !== selection.roomId || !document.querySelector(VIEW)) {
        exitSelection();
        return;
      }
      if (selectionChanged) updateBars();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  // Deletion is a canonical event, even when the selected message is offscreen.
  window.addEventListener('fpchat:message-store172-changed', (event) => {
    if (!selection || event.detail?.roomId !== selection.roomId) return;
    const id = numericId(event.detail.messageId);
    if (!id || !selection.ids.has(id) || !window.FPMessageStore172?.get(selection.roomId, id)?.deleted) return;
    selection.ids.delete(id);
    selection.mineById.delete(id);
    updateBars();
  });

  window.FPMessageSelection230=Object.freeze({start:startSelection,closeGroup(id){if(selection?.roomId==='group230:'+id)exitSelection();},refreshGroup(id){if(selection?.roomId!=='group230:'+id)return;for(const mid of selection.ids)if(!window.FPGroups230?.hasSelectedMessage(id,mid)){selection.ids.delete(mid);selection.mineById.delete(mid);}updateAllVisuals();}});
  document.querySelectorAll(ROOT).forEach(decorateContext);
})();
