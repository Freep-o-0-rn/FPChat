'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = process.env.FPCHAT_TEST_ROOT || path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');

const app = read('public/app.js');
const gallery = read('public/media-gallery134.js');
const context = read('public/message-context.js');
const contextFix = read('public/message-context-fix.js');

function functionSource(source, name) {
  const wrapped = '\n' + source;
  const patterns = [
    new RegExp('\\n\\s*(?:async\\s+)?function\\s+' + name + '\\s*\\('),
    new RegExp('\\n\\s*const\\s+' + name + '\\s*=\\s*(?:async\\s*)?\\(')
  ];
  let match = null;
  for (const pattern of patterns) {
    match = pattern.exec(wrapped);
    if (match) break;
  }
  assert(match, 'function missing: ' + name);
  const start = Math.max(0, match.index - 1);
  const rest = source.slice(start + 1);
  const next = /\n\s{2}(?:(?:async\s+)?function\s+[A-Za-z0-9_]+\s*\(|const\s+[A-Za-z0-9_]+\s*=\s*(?:async\s*)?\()/g;
  next.lastIndex = 1;
  const found = next.exec(rest);
  return found ? rest.slice(0, found.index) : rest;
}

function appLineFunction(name) {
  const marker = 'function ' + name + '(';
  const index = app.indexOf(marker);
  assert(index >= 0, 'app viewer function missing: ' + name);
  const start = app.lastIndexOf('\n', index) + 1;
  const next = app.indexOf('\nfunction ', index + 1);
  return next >= 0 ? app.slice(start, next) : app.slice(start);
}

function fingerprint(text) {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    hash ^= BigInt(code & 0xff);
    hash = BigInt.asUintN(64, hash * prime);
    if (code > 0xff) {
      hash ^= BigInt((code >> 8) & 0xff);
      hash = BigInt.asUintN(64, hash * prime);
    }
  }
  return hash.toString(16).padStart(16, '0');
}

const managerStart = app.indexOf('class FPMediaManager177Class {');
const managerEnd = app.indexOf('\nconst FPMediaManager177 =', managerStart);
assert(managerStart >= 0 && managerEnd > managerStart, 'MediaManager177 class missing');
const manager = app.slice(managerStart, managerEnd);

assert(manager.includes('#activeViewer = null;'), 'viewer identity slot missing');
assert(manager.includes('openViewer(viewer, openWorker)'), 'viewer open delegation missing');
assert(manager.includes('closeViewer(viewer, closeWorker)'), 'viewer close delegation missing');
assert(manager.includes('currentViewer()'), 'viewer current identity query missing');
assert(manager.includes('isViewerActive(viewer)'), 'viewer active identity query missing');
const viewerStart = manager.indexOf('  openViewer(viewer, openWorker) {');
const viewerEnd = manager.indexOf('\n  extractLinks(', viewerStart);
assert(viewerStart >= 0 && viewerEnd > viewerStart, 'viewer delegation boundary missing');
const viewerBoundary = manager.slice(viewerStart, viewerEnd);
for (const forbidden of [
  'readEncryptedMedia174', 'fetch(', 'XMLHttpRequest', 'createObjectURL',
  'revokeObjectURL', 'navigator.share', '.download', 'File(', 'Blob('
]) {
  assert(!viewerBoundary.includes(forbidden), 'viewer delegation took media I/O/save ownership: ' + forbidden);
}

assert(gallery.includes('manager?.openViewer'), 'gallery open must delegate to MediaManager');
assert(gallery.includes('manager.openViewer(nextViewer, openViewerWorker177)'), 'gallery open worker boundary missing');
assert(gallery.includes('manager?.closeViewer'), 'gallery close must delegate to MediaManager');
assert(gallery.includes('manager.closeViewer(viewer, closeGalleryWorker177)'), 'gallery close worker boundary missing');
assert(context.includes('manager.closeViewer(viewer, closeViewerBackToContextWorker177)'), 'context viewer close bypass is not delegated');
assert(!functionSource(context, 'closeViewerBackToContext').includes('mediaViewerState = null;'),
  'context close command still mutates viewer state independently');

// Build 185 adds photo binding/navigation. Build 186 adds explicit passive
// observations to mountSlot/loadAsset, covered by regression186-loading-browser
// and the unchanged photo-zoom suite. Transport/cache order and cleanup are
// unchanged; Build 192.5 gates the legacy open entry for photos/videos until the shared gallery is ready.
// 191–192.5 added the library and retained mounted slots. Library I/O is
// a separate method after the viewer's cleanup boundary.
assert(viewerBoundary.includes('this.#releaseViewerCleanup(target)'));
assert(functionSource(gallery,'mountSlot').includes('container.dataset.publicId===publicId&&container.firstChild'));
assert(functionSource(gallery,'navigateGallery').includes('await extend191(v,direction);if(!live191(v)'));
assert(functionSource(gallery,'navigateGallery').includes('currentOverlay() !== overlay'));
// Step 6 intentionally delegates saving to the common file owner. Keep
// unrelated frozen viewer/gesture checks, and assert the new ownership.
const files=read('public/files211.js'),groups=read('public/groups230.js');
assert(functionSource(context,'saveSelectedPhoto').includes('window.FPFiles211.saveMedia'));
assert(contextFix.includes('window.FPFiles211.saveMedia'));
assert(functionSource(gallery,'download191').includes('window.FPFiles211.saveMedia'));
assert(groups.includes('window.FPFiles211.saveMedia'));
assert(files.includes('function downloadBlob(blob,name)')&&files.includes('async function saveMedia(blob,name)'));
const FROZEN = Object.freeze({
  gallery: {
    mountSlot: '88ef54a53a706b79',
    loadAsset: '5d4db0f6e8f07849',
    dropAsset: '73c987110d973502',
    pruneAssetCache: 'd22f05b91e20c181',
    navigateGallery: '3b9d41d94d5547ec'
  },
  context: {
    createSaveProgress: '5a64c79657dc190d'
  },
  contextFix: {},
  legacyApp: {
    openMediaViewer: 'c1232c8f66836201',
    renderMediaViewer: 'e89130e650994f54',
    loadViewerMedia: '028898e354367a01'
  }
});

for (const [name, expected] of Object.entries(FROZEN.gallery)) {
  assert.equal(fingerprint(functionSource(gallery, name)), expected, 'gallery viewing behavior changed: ' + name);
}
for (const [name, expected] of Object.entries(FROZEN.context)) {
  assert.equal(fingerprint(functionSource(context, name)), expected, 'media save behavior changed: ' + name);
}
for (const [name, expected] of Object.entries(FROZEN.contextFix)) {
  assert.equal(fingerprint(functionSource(contextFix, name)), expected, 'video save behavior changed: ' + name);
}
for (const [name, expected] of Object.entries(FROZEN.legacyApp)) {
  assert.equal(fingerprint(appLineFunction(name)), expected, 'legacy app viewer implementation changed: ' + name);
}

console.log('PASS MediaManager177 owns only media-viewer open/close identity delegation');
console.log('PASS viewer I/O/save guards preserved; photo binding/navigation and passive 186 observations pinned');
console.log('PASS message-context independent close entry delegates to the viewer owner');
console.log('PASS photo/video saving delegates to the common file owner');
