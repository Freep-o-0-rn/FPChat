/* Build 170: guarded room-open owner.
   Owns room entry generations while preserving the existing render/scroll/message
   implementation. Direct invite joins are brought into the same room context. */
(() => {
  if (window.__fpRoomOpen170Installed) return;

  const contexts = window.FPRoomContext170;
  if (!contexts
      || typeof contexts.beginTransition !== 'function'
      || typeof openChat !== 'function'
      || typeof openChatWithJoinData !== 'function') {
    return;
  }

  window.__fpRoomOpen170Installed = true;

  const legacyOpenChatWithJoinData = openChatWithJoinData;
  const legacyLeaveActiveChat = typeof leaveActiveChat === 'function' ? leaveActiveChat : null;
  const legacySetView = typeof setView === 'function' ? setView : null;

  function normalizeRoomId(value) {
    return String(value || '').trim();
  }

  function dispatch(stage, context, extra = {}) {
    window.FPRuntime169?.loading?.roomEvent(stage, context);
    try {
      window.dispatchEvent(new CustomEvent('fpchat:room-open170', {
        detail: {
          stage,
          roomId: context?.roomId || null,
          generation: context?.generation || null,
          ...extra
        }
      }));
    } catch {}
  }

  function isLatest(context) {
    return contexts.isLatestTransition(context);
  }

  function cancelIfLatest(context, reason) {
    window.FPRuntime169?.loading?.finish(window.FPRuntime169?.loading?.roomToken(context),'cancelled');
    if (isLatest(context)) contexts.cancelTransition(context, reason);
  }

  function cancelPendingNavigation(reason = 'navigation') {
    const pending = contexts.pending();
    if (!pending) return false;
    const cancelled = contexts.cancelTransition(pending, reason);
    if (cancelled) dispatch('cancelled', pending, { reason });
    return cancelled;
  }

  // All validated room data, including invite/join flows that bypass openChat(),
  // now has a current room context. The existing renderer is still the worker.
  openChatWithJoinData = async function openChatWithJoinData170(roomId, secret, deviceId, data, key = null, committedContext = null) {
    const normalizedRoomId = normalizeRoomId(roomId);
    let activeContext = committedContext;

    if (committedContext && (!contexts.isCurrent(committedContext) || committedContext.roomId !== normalizedRoomId)) return;
    if (!activeContext) {
      scrollCoordinator.positionState?.flush(true);
      const pending = contexts.pending();
      if (pending && pending.roomId === normalizedRoomId && contexts.isLatestTransition(pending)) {
        activeContext = contexts.commitTransition(pending, key || state.key);
      } else {
        activeContext = contexts.beginRoom(normalizedRoomId, key || state.key);
      }
      if (activeContext) dispatch('committed-direct', activeContext);
    }

    if (!activeContext) return;

    try {
      const result = await legacyOpenChatWithJoinData(roomId, secret, deviceId, data, key);
      if (!contexts.isCurrent(activeContext)) {
        dispatch('stale-after-render', activeContext);
        return result;
      }
      // Every entry path (ordinary join and invite) completes here. Emit once,
      // after the renderer, so event-driven pins/actions/voice also see invites.
      dispatch('ready', activeContext, { source: committedContext ? 'transition' : 'direct' });
      return result;
    } catch (error) {
      if (contexts.isCurrent(activeContext)) {
        contexts.endRoom(activeContext, 'open-failed');
        dispatch('failed', activeContext, { source: 'direct' });
      }
      throw error;
    }
  };

  if (legacyLeaveActiveChat && !legacyLeaveActiveChat.__fp170) {
    const wrappedLeaveActiveChat = function leaveActiveChat170() {
      cancelPendingNavigation('leave-active-chat');
      const context = contexts.current();
      const result = legacyLeaveActiveChat.apply(this, arguments);
      if (context && contexts.isCurrent(context)) {
        contexts.endRoom(context, 'left-room-view');
        dispatch('left', context);
      }
      return result;
    };
    wrappedLeaveActiveChat.__fp170 = true;
    leaveActiveChat = wrappedLeaveActiveChat;
  }

  // A pending join can exist while state.roomId is still empty (opening from the
  // chat list). Any explicit navigation must invalidate that pending result.
  if (legacySetView && !legacySetView.__fp170) {
    const wrappedSetView = function setView170(view) {
      cancelPendingNavigation(`set-view:${String(view || '')}`);
      return legacySetView.apply(this, arguments);
    };
    wrappedSetView.__fp170 = true;
    setView = wrappedSetView;
  }

  openChat = async function openChat170(roomId, options = {}) {
    if(typeof pendingGroupReload230!=='undefined')pendingGroupReload230=null;
    if(typeof navigationEpoch207!=='undefined')++navigationEpoch207;
    if(!options?.notification)window.clearConversationPush230?.();
    closeMobileMenu();

    const normalizedRoomId = normalizeRoomId(roomId);
    const persisted = STORAGE.get(STORAGE.roomState(roomId));
    if (!persisted?.secret || !persisted?.deviceId) {
      alert('Нет доступа к этому чату. Восстановите доступ по recovery-коду или invite-ссылке.');
      removeBrokenChat(roomId);
      return 'unavailable218';
    }

    const context = contexts.beginTransition(normalizedRoomId);
    dispatch('started', context);

    const secret = String(persisted.secret || '');
    const deviceId = String(persisted.deviceId || '');
    let key;
    let response;
    const diagnostic186=window.FPRuntime169?.loading,trace186=diagnostic186?.roomToken(context);
    let phase186='key';

    try {
      diagnostic186?.step(trace186,'key-start');
      key = await getRoomKey(normalizedRoomId,secret);
      diagnostic186?.step(trace186,'key-ready');
      if (!isLatest(context)) {
        dispatch('stale-after-key', context);
        return 'cancelled218';
      }

      phase186='join';diagnostic186?.step(trace186,'join-start');
      response = await fetch(`/api/rooms/${roomId}/join`, {
        method: 'POST',
        signal: context.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: state.nick, deviceId })
      });
      diagnostic186?.step(trace186,'join-headers');
      if(!response.ok)diagnostic186?.fail(trace186,'join',null,response.status);

      if (!isLatest(context)) {
        dispatch('stale-after-join', context);
        return 'cancelled218';
      }
    } catch (error) {
      diagnostic186?.fail(trace186,phase186,error);
      if (!isLatest(context)) {
        dispatch('stale-after-error', context);
        return 'cancelled218';
      }
      cancelIfLatest(context, 'connection-error');
      if(options?.notification)return 'history-retry218';
      alert('Не удалось подключиться к чату. Проверьте соединение.');
      setView('chats');
      return;
    }

    if ([500, 502, 503].includes(response.status)) {
      cancelIfLatest(context, `http-${response.status}`);
      if(options?.notification)return 'history-retry218';
      alert('Не удалось подключиться к чату. Проверьте соединение.');
      setView('chats');
      return;
    }

    if (response.status === 404) {
      cancelIfLatest(context, 'room-not-found');
      removeBrokenChat(roomId);
      return 'unavailable218';
    }

    if (response.status === 403) {
      cancelIfLatest(context, 'room-forbidden');
      alert('Нет доступа к этому чату. Восстановите доступ по recovery-коду или invite-ссылке.');
      removeBrokenChat(roomId);
      return 'unavailable218';
    }

    if (!response.ok) {
      cancelIfLatest(context, `http-${response.status}`);
      if(options?.notification)return 'history-retry218';
      setView('chats');
      return;
    }

    const data = await response.json().catch(() => null);
    diagnostic186?.step(trace186,'join-ready');
    if (!isLatest(context)) {
      dispatch('stale-after-json', context);
      return 'cancelled218';
    }

    if (!data || !Array.isArray(data.messages)) {
      diagnostic186?.fail(trace186,'join');
      cancelIfLatest(context, 'invalid-join-payload');
      if(options?.notification)return 'history-retry218';
      alert('Не удалось загрузить чат.');
      setView('chats');
      return;
    }

    if(options?.notification===true){
      const id=Number(options.messageId);
      data.notificationTarget193={messageId:Number.isSafeInteger(id)&&id>0?id:null};
    }

    // Flush the outgoing room before its context/DOM is replaced.
    scrollCoordinator.positionState?.flush(true);
    const activeContext = contexts.commitTransition(context, key);
    if (!activeContext) {
      dispatch('stale-before-commit', context);
      return;
    }

    dispatch('committed', activeContext);

    try {
      await openChatWithJoinData(roomId, secret, deviceId, data, key, activeContext);
    } catch (error) {
      if (contexts.isCurrent(activeContext)) {
        contexts.endRoom(activeContext, 'open-failed');
        dispatch('failed', activeContext);
      }
      throw error;
    }

    if (!contexts.isCurrent(activeContext)) {
      dispatch('stale-after-render', activeContext);
      return 'cancelled218';
    }
    if(data.notificationHistoryRetry218)return 'history-retry218';

  };

  // Build 170 can be loaded after the initial app boot. Adopt an already
  // rendered room so operation guards do not wait for the next navigation.
  try {
    const existingRoomId = normalizeRoomId(state?.roomId);
    if (existingRoomId && !contexts.current()) {
      const adopted = contexts.beginRoom(existingRoomId, state?.key || null);
      if (adopted) {
        dispatch('adopted', adopted);
        queueMicrotask(() => {
          if (contexts.isCurrent(adopted)) dispatch('ready', adopted, { source: 'adopted' });
        });
      }
    }
  } catch {}

  try {
    window.FPRuntime?.registerOwner?.('room-open170', {
      role: 'open-chat',
      mode: 'active-owner',
      replaces: 'legacy openChat entry'
    });
  } catch {}
})();
