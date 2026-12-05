'use strict';
// Input errors, usage errors, and the demo, run through the real command line.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { run } = require('./helpers');
const { parse } = require('../src/pyjson');

test('check of a missing file gives exit 2', () => {
  const r = run(['check', 'golden/inputs/none.json']);
  assert.equal(r.code, 2);
  assert.equal(r.out, '');
});

test('check of an empty file gives exit 2', () => assert.equal(run(['check', 'golden/inputs/empty_file.json']).code, 2));
test('check of bad JSON gives exit 2', () => assert.equal(run(['check', 'golden/inputs/bad_json.json']).code, 2));
test('check of a directory gives exit 2', () => assert.equal(run(['check', 'samples']).code, 2));

test('check of a file that is not UTF-8 gives exit 2', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mnt-')), 'bad.json');
  fs.writeFileSync(f, Buffer.from([0x7b, 0xff, 0x7d]));
  assert.equal(run(['check', f]).code, 2);
});

test('check without a file gives exit 2', () => assert.equal(run(['check']).code, 2));
test('check with an extra argument gives exit 2', () => assert.equal(run(['check', 'a.json', 'b.json']).code, 2));
test('an unknown command gives exit 2', () => assert.equal(run(['render']).code, 2));
test('no command gives exit 2', () => assert.equal(run([]).code, 2));
test('an unknown option gives exit 2', () => assert.equal(run(['presets', '--fast']).code, 2));

test('load needs --mass-g', () => assert.equal(run(['load', 'CUP-22']).code, 2));
test('load with a text mass gives exit 2', () => assert.equal(run(['load', 'CUP-22', '--mass-g', 'heavy']).code, 2));
test('load with a missing option value gives exit 2', () => assert.equal(run(['load', 'CUP-22', '--mass-g']).code, 2));
test('load with an unknown preset gives exit 2', () => assert.equal(run(['load', 'X-1', '--mass-g', '5']).code, 2));
test('load with zero mass gives exit 2', () => assert.equal(run(['load', 'CUP-22', '--mass-g', '0']).code, 2));

test('load accepts the = form and a prefix of the option, like argparse', () => {
  const a = run(['load', 'CUP-22', '--mass-g=400']);
  const b = run(['load', 'CUP-22', '--mass', '400']);
  assert.equal(a.code, 0);
  assert.equal(a.out, b.out);
});

test('help gives exit 0', () => {
  const r = run(['--help']);
  assert.equal(r.code, 0);
  assert.match(r.out, /usage/);
});

test('check prints the warning after the summary and exits 0', () => {
  const r = run(['check', 'samples/invalid/MNT016.json']);
  assert.equal(r.code, 0);
  assert.match(r.out.split('\n').at(-2), /^MNT016:/);
});

test('check exits 1 when a rule fails', () => assert.equal(run(['check', 'samples/invalid/MNT012.json']).code, 1));

test('the demo exits 0 and prints the summary line', () => {
  const r = run(['demo']);
  assert.equal(r.code, 0);
  assert.match(r.out, /Demo result: 8 of 8 sample files gave the expected result\./);
  assert.match(r.out, /^Wheelchair mount generator\. Not a medical device\. Not load tested\./);
});

test('the JSON parser keeps key order and rejects bad text like Python', () => {
  assert.deepEqual([...parse('{"b": 1, "a": 2, "1": 3}').keys()], ['b', 'a', '1']);
  for (const bad of ['', '{', '[1,]', "{'a': 1}", '{"a": 01}', '﻿{}', '{"a": 1} x']) {
    assert.throws(() => parse(bad), undefined, JSON.stringify(bad));
  }
  assert.equal(parse('{"a": 1, "a": 2}').get('a').repr, '2');
});
