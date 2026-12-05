'use strict';
// Compare the port with output files made by the Python original on the same inputs.
const test = require('node:test');
const assert = require('node:assert/strict');
const m = require('../src/mount');
const { run, readText, readJson } = require('./helpers');

const manifest = readJson('golden/manifest.json');

for (const c of manifest) {
  test(`golden ${c.name}`, () => {
    const r = run(c.args);
    assert.equal(r.code, c.exit);
    if (c.stdout) assert.equal(r.out, readText(`golden/${c.stdout}`));
    if (c.file) assert.equal(readText(c.file), readText(`golden/${c.file_expected}`));
  });
}

test('golden manifest has the clean, defect and edge groups', () => {
  assert.ok(manifest.length >= 50);
  const names = manifest.map((c) => c.name);
  for (const n of ['check_ok_cup', 'check_mnt011_m6', 'check_edge_bore_tie', 'presets', 'check_missing_file']) {
    assert.ok(names.includes(n), n);
  }
});

// Round to 9 decimals: the cosine of the C library and of V8 can differ in the last bit.
const r9 = (x) => Math.round(x * 1e9) / 1e9;
const flat = (o) => JSON.parse(JSON.stringify(o), (k, v) => (typeof v === 'number' ? r9(v) : v));

const geometry = readJson('golden/expected/geometry.json');
const settingsOf = (name) => (geometry[name].settings ? geometry[name].settings : m.PRESETS[name]);

for (const name of Object.keys(geometry)) {
  test(`golden geometry ${name}`, () => {
    const p = m.normalize(m.docFrom(settingsOf(name)));
    const want = geometry[name];
    assert.deepEqual(flat(m.derive(p)), flat(want.derive));
    assert.deepEqual(flat(m.expectedBbox(p, 'a')), flat(want.bbox_a));
    assert.deepEqual(flat(m.expectedBbox(p, 'b')), flat(want.bbox_b));
    assert.equal(r9(m.halfDepth(p)), r9(want.half_depth));
    assert.equal(r9(m.loadMoment(p, 400)), r9(want.moment_400g));
  });
}
