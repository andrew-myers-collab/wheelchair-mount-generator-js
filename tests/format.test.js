'use strict';
// Number formatting must match Python, including ties that round to even.
const test = require('node:test');
const assert = require('node:assert/strict');
const { fixed, g, floatRepr, parseFloatArg } = require('../src/pyfmt');
const { readJson } = require('./helpers');

const cases = readJson('golden/expected/format.json');

test('fixed matches Python for 0, 1 and 2 digits', () => {
  for (const c of cases) {
    assert.equal(fixed(c.x, 0), c.f0, `f0 ${c.x}`);
    assert.equal(fixed(c.x, 1), c.f1, `f1 ${c.x}`);
    assert.equal(fixed(c.x, 2), c.f2, `f2 ${c.x}`);
  }
});

test('g matches Python :g', () => {
  for (const c of cases) assert.equal(g(c.x), c.g, `g ${c.x}`);
});

test('floatRepr matches Python repr', () => {
  for (const c of cases) assert.equal(floatRepr(c.x), c.repr, `repr ${c.x}`);
});

test('fixed rounds exact ties to even, unlike toFixed', () => {
  assert.equal(fixed(24.25, 1), '24.2');
  assert.equal(fixed(64.5, 0), '64');
  assert.equal(fixed(0.125, 2), '0.12');
  assert.equal(fixed(0.15, 1), '0.1');
});

test('special values print like Python', () => {
  assert.equal(fixed(Infinity, 2), 'inf');
  assert.equal(fixed(-Infinity, 2), '-inf');
  assert.equal(g(NaN), 'nan');
});

test('parseFloatArg accepts what Python float() accepts and nothing else', () => {
  assert.equal(parseFloatArg(' 1_000.5 '), 1000.5);
  assert.equal(parseFloatArg('1e3'), 1000);
  assert.equal(parseFloatArg('-Infinity'), -Infinity);
  assert.ok(Number.isNaN(parseFloatArg('NaN')));
  for (const bad of ['', 'abc', '1__0', '0x10', '1,5', '--5', '5.5.5']) assert.equal(parseFloatArg(bad), null, bad);
});
