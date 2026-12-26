/* Build 200.6: единая система аватарок — инициалы, отрисовка, кэш и живая инвалидация.
   Единственный клиентский владелец presentation-данных аватарок. Сервер остаётся
   единственным владельцем фотографии и прав доступа (profile_cards206). */
(() => {
  'use strict';
  if (window.__fpAvatars206Installed) return;
  window.__fpAvatars206Installed = true;

  // TTL — только дополнительный механизм актуализации, не основной.
  const TTL_MS = 5 * 60 * 1000;
  const MAX_ENTRIES = 500;

  const cache = new Map();   // username -> {photo, bio, ts}
  const seq = new Map();     // username -> число версий (защита от устаревших ответов)
  const inflight = new Map();// username -> Promise
  const watchers = new Set();// fn(username, entry|null)

  const norm = (value) => String(value || '').trim().toLowerCase();
  const isPhoto = (src) => typeof src === 'string' && /^data:image\/jpeg;base64,/.test(src);

  // Единственная реализация инициалов во всём приложении.
  function initials(value) {
    const words = String(value || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return 'FP';
    const text = words.length > 1
      ? words.slice(0, 2).map((word) => Array.from(word)[0] || '').join('')
      : Array.from(words[0]).slice(0, 2).join('');
    return text.toUpperCase() || 'FP';
  }

  // Единая отрисовка: градиентный фон по хешу имени, инициалы или фотография.
  function paint(node, name, src = '') {
    if (!node) return;
    node.classList.add('p-face206');
    let hue = 0;
    for (const c of String(name || '')) hue = (hue * 31 + c.codePointAt(0)) % 360;
    node.style.setProperty('--face-hue', String(hue));
    node.textContent = initials(name);
    if (isPhoto(src)) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = src;
      node.replaceChildren(img);
    }
  }

  function viewerId() {
    try {
      if (typeof getOrCreateDeviceId === 'function') return String(getOrCreateDeviceId() || '').trim();
    } catch {}
    try {
      return String(localStorage.getItem('fpchat:device-id') || '').trim();
    } catch {}
    return '';
  }

  function fetchCard(username) {
    const account = window.FPAccount200;
    if (!account || typeof account.api !== 'function') return Promise.resolve(null);
    // Доступ к фотографии проверяет сервер; клиент кэширует только разрешённое.
    return account.api('card', { username, viewer: viewerId() }).catch(() => null);
  }

  function evictIfNeeded() {
    while (cache.size > MAX_ENTRIES) {
      let oldest = null;
      for (const [key, entry] of cache) if (!oldest || entry.ts < oldest[1].ts) oldest = [key, entry];
      if (!oldest) break;
      cache.delete(oldest[0]);
    }
  }

  function notify(username) {
    if (!watchers.size) return;
    const entry = cache.get(username) || null;
    for (const fn of [...watchers]) {
      try { fn(username, entry); } catch {}
    }
  }

  // Синхронный доступ к кэшу (для отрисовки без ожидания сети).
  function peek(username) {
    const key = norm(username);
    const entry = key ? cache.get(key) : null;
    if (!entry) return null;
    if (Date.now() - entry.ts >= TTL_MS) return null;
    return entry;
  }

  // Единственная точка получения карточки: дедупликация одновременных запросов,
  // защита от устаревших асинхронных ответов через per-username seq.
  function getCard(username) {
    const key = norm(username);
    if (!key) return Promise.resolve(null);
    const fresh = peek(key);
    if (fresh) return Promise.resolve(fresh);
    const running = inflight.get(key);
    if (running) return running;
    const mySeq = seq.get(key) || 0;
    const promise = fetchCard(key).then((card) => {
      if ((seq.get(key) || 0) !== mySeq) return null; // устаревший ответ
      inflight.delete(key);
      if (card) {
        cache.set(key, { photo: isPhoto(card.photo) ? card.photo : '', bio: typeof card.bio === 'string' ? card.bio : '', ts: Date.now() });
        evictIfNeeded();
        notify(key);
      } else {
        cache.delete(key);
      }
      return card || null;
    }).catch(() => {
      if ((seq.get(key) || 0) === mySeq) inflight.delete(key);
      return null;
    });
    inflight.set(key, promise);
    return promise;
  }

  // Инвалидация: серверное событие об изменении карточки или restriction.
  function invalidate(username) {
    const key = norm(username);
    if (!key) return;
    seq.set(key, (seq.get(key) || 0) + 1);
    cache.delete(key);
    inflight.delete(key);
    notify(key);
  }

  // Приём WebSocket-события profile:card (только метаданные, без фотографии).
  function ingest(payload) {
    const username = norm(payload?.username);
    if (!username) return false;
    invalidate(username);
    return true;
  }

  // Полная очистка при выходе/переключении аккаунта.
  function clear() {
    cache.clear();
    inflight.clear();
    seq.clear();
  }

  // Восстановление соединения / возврат из фона: устаревшие записи кэша
  // помечаются на повторную загрузку при следующем отображении.
  function resync() {
    const now = Date.now();
    for (const [key, entry] of [...cache]) {
      if (now - entry.ts >= TTL_MS) {
        cache.delete(key);
        seq.set(key, (seq.get(key) || 0) + 1);
      }
    }
  }

  // Подписка открытых экранов на изменения конкретной карточки.
  function watch(fn) {
    if (typeof fn !== 'function') return () => {};
    watchers.add(fn);
    return () => watchers.delete(fn);
  }

  // Отрисовать node с инициалами и лениво дополнить фотографией, если она доступна.
  function decorate(node, name, username) {
    if (!node) return;
    const key = norm(username);
    const entry = key ? cache.get(key) : null;
    paint(node, name, entry && entry.ts && Date.now() - entry.ts < TTL_MS ? entry.photo : '');
    if (!key) return;
    void getCard(key).then((card) => {
      if (card && isPhoto(card.photo) && node.isConnected) paint(node, name, card.photo);
    });
  }

  window.FPChatAvatars206 = Object.freeze({
    TTL_MS, MAX_ENTRIES,
    initials, paint, peek, getCard, invalidate, ingest, clear, resync, watch, decorate
  });

  // Возврат из фонового режима и восстановление сети — дополнительные точки актуализации.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) resync();
  });
  window.addEventListener('online', resync);
})();
