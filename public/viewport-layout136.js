/* Build 139: OS-aware mobile viewport polish.
   Extends the stable Build 99 viewport fix without replacing chat scroll,
   unread/lazy-history, gestures or message rendering.

   Goals:
   - identify iOS / Android automatically;
   - detect when the software keyboard actually occupies the visual viewport;
   - on iOS, do not add the home-indicator safe-area a second time while the
     keyboard/input assistant already owns the bottom of the screen;
   - keep the iOS document surface equal to the chat-list panel while the list
     pane is active, including the very first cold PWA render;
   - keep the normal safe-area untouched when the keyboard is closed.
*/
(() => {
  if (window.__fpViewport136Installed) return;
  window.__fpViewport136Installed = true;

  const STYLE_ID = 'fpchat-viewport-layout136-style';
  const root = document.documentElement;
  const appRoot = document.getElementById('appRoot');
  const mobileQuery = window.matchMedia('(max-width: 900px)');
  const vv = window.visualViewport;

  const ua = String(navigator.userAgent || '');
  const platform = String(navigator.platform || '');
  const isIOS = /iPad|iPhone|iPod/i.test(ua)
    || (platform === 'MacIntel' && Number(navigator.maxTouchPoints || 0) > 1);
  const isAndroid = /Android/i.test(ua);

  root.classList.toggle('fp-os-ios', isIOS);
  root.classList.toggle('fp-os-android', isAndroid);
  root.classList.toggle('fp-os-other', !isIOS && !isAndroid);
  root.dataset.fpOs = isIOS ? 'ios' : isAndroid ? 'android' : 'other';

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    @media (max-width: 900px) {
      /* Build 139: iOS may expose the document background above the list on a
         cold PWA launch. Make the actual document surface use the list panel
         color instead of trying to cover the safe-area with an overlay. */
      html.fp-os-ios.fp-list-surface,
      html.fp-os-ios.fp-list-surface body {
        background: var(--panel) !important;
      }

      /* iOS already reserves its keyboard/input-assistant region. Keeping the
         home-indicator safe area here as well creates an extra dark strip. */
      html.fp-os-ios.fp-keyboard-open #appRoot.fpchat-mobile-chat-viewport :is(.chat-view,.fp-g230-shell[data-group-chat230]) .composer {
        padding-bottom: 8px !important;
      }

      html.fp-os-ios.fp-keyboard-open #appRoot.fpchat-mobile-chat-viewport :is(.chat-view,.fp-g230-shell[data-group-chat230]) .new-messages-pill {
        bottom: calc(72px + var(--fp-media212-dock-space, 0px)) !important;
      }

      /* Avoid a transition from visually stretching the composer while the
         keyboard itself animates. Textarea height animation stays untouched. */
      html.fp-keyboard-opening #appRoot.fpchat-mobile-chat-viewport :is(.chat-view,.fp-g230-shell[data-group-chat230]) .composer,
      html.fp-keyboard-closing #appRoot.fpchat-mobile-chat-viewport :is(.chat-view,.fp-g230-shell[data-group-chat230]) .composer {
        transition: none !important;
      }
    }
  `;
  document.head.appendChild(style);

  let baselineHeight = 0;
  let keyboardOpen = false;
  let rafId = 0;
  let settleTimers = [];
  let transitionTimer = 0;

  function syncListSurface() {
    const useListSurface = Boolean(
      isIOS
      && mobileQuery.matches
      && appRoot
      && appRoot.dataset.pane === 'list'
      && !appRoot.classList.contains('mobile-chat')
    );
    root.classList.toggle('fp-list-surface', useListSurface);
  }

  const currentHeight = () => {
    const visual = Number(vv?.height);
    if (Number.isFinite(visual) && visual > 0) return visual;
    return Math.max(0, Number(window.innerHeight) || Number(document.documentElement.clientHeight) || 0);
  };

  const composerIsFocused = () => {
    const active = document.activeElement;
    return Boolean(active?.closest?.('.composer, .fp-expression221-search') && active.matches?.('textarea,input,[contenteditable="true"]'));
  };

  const chatIsOpen = () => Boolean(
    mobileQuery.matches
    && (document.querySelector('.chat-view')&&document.getElementById('messages')||document.querySelector('.fp-g230-shell[data-group-chat230]'))
  );

  function setTransitionClass(opening) {
    clearTimeout(transitionTimer);
    root.classList.remove('fp-keyboard-opening', 'fp-keyboard-closing');
    root.classList.add(opening ? 'fp-keyboard-opening' : 'fp-keyboard-closing');
    transitionTimer = setTimeout(() => {
      root.classList.remove('fp-keyboard-opening', 'fp-keyboard-closing');
    }, 420);
  }

  function applyKeyboardState(next) {
    if (keyboardOpen === next) return;
    keyboardOpen = next;
    root.classList.toggle('fp-keyboard-open', next);
    root.dataset.fpKeyboard = next ? 'open' : 'closed';
    setTransitionClass(next);
  }

  function syncNow() {
    rafId = 0;
    syncListSurface();
    const height = currentHeight();
    // When the browser's layout and visual viewport agree, a real resize
    // establishes a new baseline even if the device width did not change.
    const layoutFits = Math.abs(Number(window.innerHeight) - height) <= 1;

    if (!mobileQuery.matches || !chatIsOpen()) {
      applyKeyboardState(false);
      if (height > 0) baselineHeight = layoutFits ? height : Math.max(baselineHeight, height);
      return;
    }

    const focused = composerIsFocused();

    // Do not learn keyboard-only visual shrink as the normal height. A
    // genuine layout resize, however, must replace the previous baseline.
    if (!focused && height > 0) {
      baselineHeight = layoutFits ? height : Math.max(baselineHeight, height);
      applyKeyboardState(false);
      return;
    }

    if (!baselineHeight && height > 0) baselineHeight = height;

    const obscured = Math.max(0, baselineHeight - height);
    const threshold = Math.max(110, baselineHeight * 0.16);
    applyKeyboardState(Boolean(focused && obscured >= threshold));
  }

  function requestSync() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(syncNow);
  }

  function clearSettleTimers() {
    for (const timer of settleTimers) clearTimeout(timer);
    settleTimers = [];
  }

  function settle() {
    clearSettleTimers();
    for (const delay of [0, 30, 70, 120, 200, 320, 480, 700]) {
      settleTimers.push(setTimeout(requestSync, delay));
    }
  }

  // Apply the list surface immediately. index.html already starts with
  // data-pane="list", so no chat round-trip is needed to normalize iOS.
  syncListSurface();

  if (appRoot) {
    const paneObserver = new MutationObserver(() => {
      syncListSurface();
      requestSync();
    });
    paneObserver.observe(appRoot, {
      attributes: true,
      attributeFilter: ['data-pane', 'class'],
    });
  }

  mobileQuery.addEventListener?.('change', () => {
    syncListSurface();
    settle();
  });

  // Capture an initial keyboard-closed height before any composer focus.
  baselineHeight = currentHeight();
  root.dataset.fpKeyboard = 'closed';

  vv?.addEventListener('resize', requestSync, { passive: true });
  vv?.addEventListener('scroll', requestSync, { passive: true });
  window.addEventListener('resize', settle, { passive: true });
  window.addEventListener('orientationchange', () => {
    baselineHeight = 0;
    settle();
  }, { passive: true });

  document.addEventListener('focusin', (event) => {
    if (!event.target?.closest?.('.composer, .fp-expression221-search')) return;
    settle();
  }, true);

  document.addEventListener('focusout', (event) => {
    if (!event.target?.closest?.('.composer, .fp-expression221-search')) return;
    // iOS reports the restored viewport over several frames after blur.
    applyKeyboardState(false);
    settle();
  }, true);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    baselineHeight = 0;
    syncListSurface();
    settle();
  });

  if (window.FPDOM173?.on) {
    window.FPDOM173.on('chat', 'mounted', settle);
    window.FPDOM173.on('chat', 'unmounted', settle);
    window.FPDOM173.on('composer', 'mounted', settle);
    window.FPDOM173.on('composer', 'unmounted', settle);
  } else {
    // Compatibility fallback only if Build 173 DOM lifecycle failed to load.
    const observer = new MutationObserver(requestSync);
    observer.observe(document.getElementById('contentPane') || document.body, {
      childList: true,
      subtree: true,
    });
  }

  window.FPViewport136 = Object.freeze({
    snapshot() {
      return {
        os: root.dataset.fpOs || 'other',
        keyboard: keyboardOpen ? 'open' : 'closed',
        listSurface: root.classList.contains('fp-list-surface'),
        baselineHeight: Math.round(baselineHeight || 0),
        visibleHeight: Math.round(currentHeight() || 0),
        composerFocused: composerIsFocused(),
      };
    },
    sync: settle,
  });

  const registerRuntime = () => {
    try {
      window.FPRuntime?.registerOwner?.('viewport-keyboard173', {
        role: 'keyboard-state-owner',
        mode: 'active-owner',
        publicOwner: 'FPViewport136'
      });
    } catch {}
  };
  registerRuntime();
  window.addEventListener?.('fpchat:boot-ready', registerRuntime, { once: true, passive: true });

  settle();
})();
