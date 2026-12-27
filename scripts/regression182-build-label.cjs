'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');

const version = JSON.parse(read('public/version.json'));
const buildUi = read('public/build165-ui.js');
const settingsUi = read('public/settings-ui131.js');
const updater = read('update.bat');

const build = String(version.build);
assert.match(build, /^\d+(?:\.\d+)*$/, 'release build must have a valid cache-bust id');
const index = read('public/index.html');
const app = read('public/app.js');
assert(index.includes(`/pwa-install195.js?v=${build}`), 'offline boot cache id is stale');
assert(index.includes('version: () => bootVersion'), 'boot release metadata is unavailable');
assert(index.includes('build: buildId'), 'network build is not captured');
assert(settingsUi.includes('window.FPBoot152?.version()'), 'settings does not read loaded build');
assert(!/const BUILD\s*=|fetch\('\/version.json'/.test(settingsUi), 'settings has a second build source');
assert(!/BUILD_LABEL|patchBuildLabels/.test(buildUi), 'legacy bridge can overwrite version');
assert(app.includes('const loaded=window.FPBoot152?.version()'), 'legacy settings does not read loaded build');
assert(updater.includes(`set "EXPECTED_BUILD=${build}"`), 'updater build gate is stale');

console.log('PASS displayed build labels match version.json');
console.log('PASS updater gate matches displayed/source build');
