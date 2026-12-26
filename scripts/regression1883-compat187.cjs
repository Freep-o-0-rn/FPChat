const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = process.env.FPCHAT_TEST_ROOT || path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');

function fnv1a(text) {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

// Keep unchanged 187 owners frozen. Accepted departures: gesture arbitration
// in 190–192, scheduled text/media in 193, interactive list and location hooks
// in appendMessage and message-context in 189–194. Bound hook counts below.
const baseline = Object.freeze({
  'public/gesture-manager135.js': 'b8e4c028',
  'public/layer-manager173.js': '4924241b',
  'public/network171.js': '0ec10078',
  'public/message-store172.js': 'fafcbc55', // 201.1: exact-ciphertext/key proof for cached plaintext, room cleanup
  'public/connection170.js': '6dd51ca3',
  'public/dom-lifecycle173.js': '82120fa6',
  'public/room-context170.js': 'dc664849',
  'public/work174.js': '37b1ab50',
  'public/send-manager177.js': 'b69a873e',
  'public/text-send170.js': '2aec87c9',
  'public/media-send170.js': '0eed1ad7'
});

for (const [file, expected] of Object.entries(baseline)) {
  assert.equal(fnv1a(read(file)), expected, `${file} changed from the reviewed compatibility baseline`);
}

const app = read('public/app.js');
const appendStart = app.indexOf('function appendMessage(box,m,txt,mine,autoScroll=true){');
const appendEnd = app.indexOf('\nfunction canonicalizeIncomingMessageForMount178', appendStart);
assert(appendStart >= 0 && appendEnd > appendStart, 'appendMessage source not found');
const append = app.slice(appendStart, appendEnd);
const normalizedAppend = append
  .replace("    if(e.target?.closest?.('.fp-reaction-pill188'))return;\n", '')
  .replace('  window.FPReactionRenderer188?.mount?.(w,state.roomId,m);\n', '');
assert.equal(
  fnv1a(normalizedAppend),
  '2a047d69',
  'appendMessage changed beyond the reviewed 194 hooks'
);
assert.equal((append.match(/FPReactionRenderer188\?\.mount/g) || []).length, 1, 'appendMessage must contain exactly one reaction render hook');
assert.equal((append.match(/fp-reaction-pill188/g) || []).length, 1, 'appendMessage must contain exactly one reaction swipe guard');

const context = read('public/message-context.js');
const contextHook = `    window.FPReactionInteractionManager188?.decorateContext?.(nextState, {
      menu,
      clone,
      menuBefore,
      sourceRect,
      closeContext
    });
`;
const normalizedContext = context
  .replace("    if (event.target?.closest?.('.fp-reaction-pill188')) return;\n", '')
  .replace("    if (event.target?.closest?.('.fp-reaction-pill188')) return;\n", '')
  .replace(contextHook, '');
assert.equal(
  fnv1a(normalizedContext),
  'a240e05f',
  'message-context changed beyond the reviewed 194 hooks'
);
assert.equal((context.match(/fp-reaction-pill188/g) || []).length, 2, 'message-context must contain exactly two reaction target guards');
assert.equal((context.match(/FPReactionInteractionManager188\?\.decorateContext/g) || []).length, 1, 'message-context must contain exactly one reaction decorator hook');

const contextFix = read('public/message-context-fix.js');
const contextFixReactionGuard = " || e.target.closest('.fp-reaction-quick188,.fp-reaction-picker188')";
assert.equal(
  fnv1a(contextFix.replace(contextFixReactionGuard, '')),
  'cc2862bc',
  'Build 188 changed stable Build 187 message-context-fix beyond the additive reaction click guard'
);
assert.equal((contextFix.match(/fp-reaction-quick188/g) || []).length, 1, 'message-context-fix must contain exactly one reaction quick/picker click guard');
assert.equal((contextFix.match(/fp-reaction-picker188/g) || []).length, 1, 'message-context-fix must contain exactly one reaction quick/picker click guard');

const usernameSearch = read('public/username-search143.js');
const profileApi = `  window.FPUsernameSearch143 = Object.freeze({
    openProfile(user) {
      if (!user || !validSyntax(String(user.username || '').toLowerCase())) return false;
      openProfile(user);
      return true;
    },
    closeProfile
  });

`;
// 200.6 allows one additional length. Check both limits, then compare
// everything else to the original Build 187 baseline.
const {USERNAME_MIN,USERNAME_MAX}=require(path.join(root,'src','username-rules.js'));
assert.deepEqual([USERNAME_MIN,USERNAME_MAX],[4,32]);
assert(usernameSearch.includes('/^[a-z0-9_]{4,32}$/'));
assert(usernameSearch.includes('4–32 символа'));
assert(read('public/username-profile140.js').includes('const USERNAME_MIN = 4;'));
// Isolate the two 200.6 profile hooks and the POST fallback for long room lists.
const originalSearch=usernameSearch.replace(profileApi,'')
  .replace("    window.FPProfiles206?.publicSheet({sheet,avatar,handle,user,info});\n","")
  .replace("  window.FPProfiles206?.linked();\n","")
  .replace(".slice(0, 1024);",".slice(0, 100);")
  .replace("    const response = rooms.length>100\n      ? await fetch('/api/chat-requests/status',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,targetUsername:user.username,listedRooms:rooms})})\n      : await fetch(`/api/chat-requests/status?${params.toString()}`, { cache: 'no-store' });","    const response = await fetch(`/api/chat-requests/status?${params.toString()}`, { cache: 'no-store' });")
  .replace('/^[a-z0-9_]{4,32}$/','/^[a-z0-9_]{5,32}$/')
  .replace('4–32 символа','5–32 символа');
// Build 200.6: базовая линия обновлена — единые инициалы, фотография в
// результатах поиска и снятие подписки кэша при закрытии профиля.
assert.equal(fnv1a(originalSearch),'140f3389',
  'Unexpected change outside the public profile opener and 200.6 username bounds');
assert.equal((usernameSearch.match(/window\.FPUsernameSearch143 = Object\.freeze/g) || []).length, 1, 'username-search must expose exactly one additive profile opener');

console.log('Build 188.3 compatibility guard for 187–194: PASS');
